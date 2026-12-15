import { randomUUID } from 'node:crypto'
import { NextResponse } from 'next/server'
import { Composio } from '@composio/core'
import { GenerationAccountError } from '@/lib/generation-account'
import { Prisma } from '@/generated/prisma/client'
import { z } from 'zod'
import { hasPlatformAccess, isChatModelEntitled } from '@/lib/access-control'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { getPrisma } from '@/lib/prisma'
import { estimateFailedRequestUsage, resolveChatUsage } from '@/lib/chat-accounting'
import { getTextProvider, isTextProviderConfigured } from '@/lib/providers'
import {
  isFailoverEligibleError,
  isModelInCooldown,
  markModelFailure,
  markModelSuccess,
} from '@/lib/providers/failover-tracker'
import { rankAutoCandidates } from '@/lib/auto-router'
import { supportsChatImages } from '@/lib/chat-attachments'
import { supportsTextStreaming, resolveEffectiveOutputTokens } from '@/lib/model-capabilities'
import { estimateProviderTokenCost } from '@/lib/provider-cost'
import { consumeProviderEventStream } from '@/lib/providers/sse'
import { isAllowedChatModel, requiresTrainingConsent } from '@/lib/flagship-models'
import { appendBoundedOutput } from '@/lib/providers/output-limit'
import { TEXT_PROVIDER_KEYS, type TextProviderKey } from '@/lib/providers/types'
import { consumeRateLimit, isRateLimitAllowed } from '@/lib/rate-limit'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { attachmentSchema, normalizeChatAttachments } from '@/lib/validate-chat-attachments'
import { attachmentPrompt, MAX_ATTACHMENTS, MAX_MESSAGE_CHARS, MAX_COMPOSED_PROMPT_CHARS, MAX_CHAT_REQUEST_BYTES } from '@/lib/chat-attachments'
import { providerErrorMessage } from '@/lib/provider-error-message'
import { DEFAULT_REPLY_TOKENS, MAX_REPLY_TOKENS, PAUSED_ERROR } from '@/lib/chat-settings'
import { watchGenerationPause } from '@/lib/pause-generation'
import { classifyChatRequest, formatLiveSourcesPrompt, LIVE_SEARCH_TIMEOUT_MS, retrieveLiveWebContext } from '@/lib/live-search-router'
import { maybeExtractAndSaveMemory, retrieveRelevantMemories } from '@/lib/ai-memory'
import { buildRuntimeDateContext } from '@/lib/date-context'
import {
  ConversationNotFoundError,
  ConversationBusyError,
  DuplicateRequestError,
  EntitlementError,
  QuotaExceededError,
  reserveChatRequest,
} from '@/lib/usage-quota'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const MAX_REQUEST_BYTES = MAX_CHAT_REQUEST_BYTES
const zodInput = z.object({
  agentId: z.string().max(64).optional(),
  projectId: z.string().min(1).max(64).optional(),
  requestId: z.string().uuid(),
  modelId: z.string().min(1).max(128),
  conversationId: z.string().min(1).max(64).optional(),
  continuationMessageId: z.string().min(1).max(64).optional(),
  message: z.string().max(MAX_MESSAGE_CHARS),
  attachments: z.array(attachmentSchema).max(MAX_ATTACHMENTS).default([]),
  maxOutputTokens: z.number().int().min(1).max(MAX_REPLY_TOKENS).default(DEFAULT_REPLY_TOKENS),
  effortLevel: z.enum(['minimal', 'light', 'medium', 'high', 'maximum']).optional(),
  speedPreference: z.enum(['fast', 'balanced', 'quality']).optional(),
  autoMode: z.boolean().default(false),
  searchMode: z.enum(['auto', 'live', 'off']).default('live'),
  forceRefreshSearch: z.boolean().optional(),
  timezone: z.string().max(64).optional(),
  allowProviderDataUse: z.boolean().optional(),
})
const encoder = new TextEncoder()
const APIFY_CHAT_INTENT = /\b(?:apify|my actors|list actors|show actors|actor list)\b/i
const APIFY_CHAT_TIMEOUT_MS = 6_000
const CHAT_MEMORY_TIMEOUT_MS = 500

async function retrieveChatMemoryWithinDeadline(
  db: ReturnType<typeof getPrisma>,
  userId: string,
  message: string,
): Promise<Awaited<ReturnType<typeof retrieveRelevantMemories>>> {
  let timeout: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      retrieveRelevantMemories(db, userId, message, null, 5),
      new Promise<Awaited<ReturnType<typeof retrieveRelevantMemories>>>((resolve) => {
        timeout = setTimeout(() => resolve([]), CHAT_MEMORY_TIMEOUT_MS)
      }),
    ])
  } catch {
    return []
  } finally {
    if (timeout) clearTimeout(timeout)
  }
}

async function getApifyChatContextWithinDeadline(userId: string, message: string, signal: AbortSignal): Promise<string | null> {
  let timeout: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      getApifyChatContext(userId, message, signal),
      new Promise<string>((resolve) => {
        timeout = setTimeout(() => resolve('[Apify lookup timed out. Continuing chat without Apify data.]'), APIFY_CHAT_TIMEOUT_MS)
      }),
    ])
  } finally {
    if (timeout) clearTimeout(timeout)
  }
}

async function getApifyChatContext(userId: string, message: string, signal: AbortSignal): Promise<string | null> {
  if (!APIFY_CHAT_INTENT.test(message)) return null
  if (signal.aborted) return '[Apify tool call cancelled.]'
  try {
    if (isRateLimitAllowed(await consumeRateLimit('composio-apify-chat', userId, 10, 3600)) !== 'ok') {
      return '[Apify chat tool rate limit reached. Try again later.]'
    }
    const apiKey = process.env.COMPOSIO_API_KEY?.trim()
    if (!apiKey) return '[Apify chat tool unavailable: Composio is not configured on this server.]'

    const composio = new Composio({ apiKey })
    const session = await composio.sessions.create(`omniai-${userId}`, {
      toolkits: ['apify'],
      manageConnections: true,
    })
    const status = await session.toolkits({ toolkits: ['apify'] })
    if (!status.items.some((item) => item.slug === 'apify' && item.connection?.isActive)) {
      return '[Apify chat tool unavailable: connect Apify in Workspace Settings first.]'
    }

    // The model can request only this fixed, read-only call; it cannot choose
    // arbitrary endpoints, methods, or parameters.
    const result = await session.proxyExecute({
      toolkit: 'apify',
      endpoint: '/actors',
      method: 'GET',
      parameters: [{ in: 'query', name: 'limit', value: 50 }],
    })
    if (result.resultType !== 'completed' || result.status < 200 || result.status >= 300) {
      return '[Apify chat tool failed: the connected account did not return its actor list.]'
    }

    const payload = result.data && typeof result.data === 'object' ? result.data as Record<string, unknown> : {}
    const envelope = payload.data && typeof payload.data === 'object' ? payload.data as Record<string, unknown> : payload
    const rows = Array.isArray(envelope.items) ? envelope.items : []
    const actors = rows.slice(0, 50).flatMap((entry) => {
      if (!entry || typeof entry !== 'object') return []
      const actor = entry as Record<string, unknown>
      const id = actor.id ?? actor.actorId
      const name = actor.name ?? actor.title
      if (typeof id !== 'string' && typeof name !== 'string') return []
      return [`${typeof name === 'string' ? name.slice(0, 160) : 'Actor'}${typeof id === 'string' ? ` (${id.slice(0, 120)})` : ''}`]
    })
    return `[Apify connected account actor list — ${actors.length} results]\n${actors.join('\n') || 'No actors were returned.'}`
  } catch {
    return '[Apify chat tool failed: Composio could not reach the connected account.]'
  }
}

function eventData(controller: ReadableStreamDefaultController<Uint8Array>, payload: unknown) {
  controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`))
}

function jsonError(message: string, status: number, details?: Record<string, unknown>) {
  return NextResponse.json({ error: message, ...details }, { status })
}

export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user) return jsonError('Authentication required.', 401)
  if (!hasPlatformAccess(user)) return jsonError('An active subscription or trial is required.', 402)
  if (!isTrustedSameOrigin(request)) return jsonError('Request origin rejected.', 403)

  const rl = await consumeRateLimit('chat-user', user.id, 60, 3600)
  const rlStatus = typeof rl === 'boolean' ? (rl ? 'ok' : 'limited') : rl.status
  if (rlStatus === 'limited') {
    return jsonError('Chat request limit reached. Try again later.', 429)
  }
  if (rlStatus === 'unavailable') {
    return jsonError('Rate limiting is temporarily unavailable.', 503)
  }

  const body = await readBoundedJsonRequest(request, MAX_REQUEST_BYTES)
  if (!body.ok) return jsonError(body.reason === 'too_large' ? 'Request is too large.' : 'Invalid request body.', body.reason === 'too_large' ? 413 : 400)

  const parsed = zodInput.safeParse(body.value)
  if (!parsed.success) return jsonError('Provide a valid model/request ID, a message up to 1,000,000 characters, valid attachments, and a reply budget from 1 to 65,536 tokens.', 400)
  if (!parsed.data.message.trim() && !parsed.data.attachments.length && !parsed.data.continuationMessageId) return jsonError('Write a message or attach a file.', 400)
  if (parsed.data.agentId) {
    const agent = await getPrisma().expert.findFirst({where:{id:parsed.data.agentId,userId:user.id},select:{systemPrompt:true}})
    if (!agent) return jsonError('Agent not found.',404)
    parsed.data.message = `[Assistant instructions]\n${agent.systemPrompt}\n[User message]\n${parsed.data.message}`
  }
  if (parsed.data.projectId) {
    const project = await getPrisma().project.findFirst({
      where: { id: parsed.data.projectId, userId: user.id },
      select: { id: true },
    })
    if (!project) return jsonError('Project not found.', 404)
  }
  let attachments
  try {
    attachments = await normalizeChatAttachments(parsed.data.attachments)
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : 'Invalid attachment.', 400)
  }
  if (attachmentPrompt(parsed.data.message, attachments).length > MAX_COMPOSED_PROMPT_CHARS) return jsonError('Message and attached text exceed the combined context limit. Split the files across messages.', 400)
  const modelId = parsed.data.modelId
  const selectedModel = await getPrisma().aIModel.findFirst({
    where: { id: modelId, status: 'OPERATIONAL', provider: { key: { in: [...TEXT_PROVIDER_KEYS] }, status: 'OPERATIONAL' } },
    select: { id: true, providerModelId: true, capabilities: true, provider: { select: { key: true } } },
  })
  if (!selectedModel || !isAllowedChatModel(selectedModel.provider.key, selectedModel.providerModelId)) return jsonError('The selected model is unavailable.', 404)
  if (requiresTrainingConsent(selectedModel.provider.key, selectedModel.providerModelId) && parsed.data.allowProviderDataUse !== true) return jsonError('This free Kilo route may use prompts, files and conversation history for training. Explicit consent is required.', 403)
  if (!supportsTextStreaming(selectedModel.capabilities)) return jsonError('The selected model does not support text chat.', 400)
  if (!(await isTextProviderConfigured(selectedModel.provider.key))) return jsonError('The selected provider is not configured on this server.', 503)

  const effortLevel = parsed.data.effortLevel ?? 'light'
  const speedPreference = parsed.data.speedPreference ?? 'balanced'
  const effectiveMaxOutputTokens = resolveEffectiveOutputTokens(
    parsed.data.maxOutputTokens,
    effortLevel,
    speedPreference,
    MAX_REPLY_TOKENS,
  )
  const modelKey = `${selectedModel.provider.key}:${selectedModel.providerModelId}`
  let reserved
  try {
    reserved = await reserveChatRequest(getPrisma(), {
      requestId: parsed.data.requestId,
      user,
      modelId: selectedModel.id,
      modelKey,
      prompt: parsed.data.message,
      attachments,
      continuationMessageId: parsed.data.continuationMessageId,
      maxOutputTokens: effectiveMaxOutputTokens,
      allowProviderDataUse: parsed.data.allowProviderDataUse,
      conversationId: parsed.data.conversationId,
    })
  } catch (error) {
    if (error instanceof QuotaExceededError) return jsonError(error.message, 402)
    if (error instanceof EntitlementError) return jsonError(error.message, 403)
    if (error instanceof GenerationAccountError) return jsonError(error.message, 403)
    if (error instanceof DuplicateRequestError) return jsonError(error.message, 409)
    if (error instanceof ConversationNotFoundError) return jsonError(error.message, 404)
    if (error instanceof ConversationBusyError) return jsonError(error.message, 409)
    return jsonError('Could not prepare this request.', 503)
  }

  const owner = reserved.owner
  const db = getPrisma()
  if (!parsed.data.conversationId && parsed.data.projectId) {
    await db.conversation.updateMany({
      where: { id: reserved.conversationId, userId: user.id, projectId: null },
      data: { projectId: parsed.data.projectId },
    })
  }
  const abortController = new AbortController()
  const combinedSignal = AbortSignal.any([request.signal, abortController.signal])

  const routeKind = classifyChatRequest(parsed.data.message, parsed.data.effortLevel, parsed.data.searchMode)
  const shouldSearch = routeKind === 'live_search'
  const shouldFetchMemory = true

  // Memory writes are optional and must not delay first-token time.
  void maybeExtractAndSaveMemory(db, user.id, parsed.data.message).catch(() => false)

  const [webResult, memoryResult, apifyResult] = await Promise.allSettled([
    shouldSearch
      ? retrieveLiveWebContext(parsed.data.message, combinedSignal, parsed.data.forceRefreshSearch === true)
      : Promise.resolve({ sources: [], cached: false, retrievedAt: new Date().toISOString() }),
    shouldFetchMemory ? retrieveChatMemoryWithinDeadline(db, user.id, parsed.data.message) : Promise.resolve([]),
    getApifyChatContextWithinDeadline(user.id, parsed.data.message, combinedSignal),
  ])
  const apifyContext = apifyResult.status === 'fulfilled'
    ? apifyResult.value
    : '[Apify chat tool failed. Continuing without Apify data.]'

  const effortSystemDirective: Record<'minimal' | 'light' | 'medium' | 'high' | 'maximum', string> = {
    minimal: '[Effort: Low] Be ultra-concise and direct. Deliver the core answer in the fewest words necessary without extra elaboration.',
    light: '[Effort: Mid] Provide a clear, balanced, practical answer with essential context only.',
    medium: '[Effort: High] Provide a thorough, well-structured explanation covering key details, reasoning, and relevant examples.',
    high: '[Effort: Very High] Perform deep, rigorous multi-angle analysis, verify edge cases, and explain trade-offs clearly.',
    maximum: '[Effort: Max] Deliver exhaustive, expert-level depth: explore edge cases, alternatives, step-by-step verification, and complete technical detail.',
  }
  const speedSystemDirective: Record<'fast' | 'balanced' | 'quality', string> = {
    fast: '[Speed: Fast] Minimize latency and token count. Answer directly with crisp bullet points or tight code first, and skip verbose preamble.',
    balanced: '[Speed: Balanced] Deliver clear, structured answers balancing concise latency with thorough verification.',
    quality: '[Speed: Quality] Prioritize exhaustive correctness, edge-case checks, deep reasoning verification, and complete examples.',
  }
  const systemContextMessages: Array<{ role: 'system'; content: string }> = [
    { role: 'system', content: buildRuntimeDateContext(parsed.data.timezone) },
    { role: 'system', content: effortSystemDirective[effortLevel] },
    { role: 'system', content: speedSystemDirective[speedPreference] },
    {
      role: 'system',
      content: [
        '[Assistant Behavior]',
        '- For casual greetings (e.g., "hi", "hii", "hello", "namaste", "kaise ho", "kya haal hai"), reply naturally and concisely in the user’s language; never treat greetings as acronyms or research topics.',
        '- Visual rendering capabilities are ACTIVE in this UI: you CAN render diagrams using ```mermaid fenced blocks (flowchart, sequenceDiagram, classDiagram, erDiagram, stateDiagram-v2, gantt, timeline, mindmap), interactive charts using ```chart JSON blocks ({"type":"bar"|"line"|"pie","title":"...","data":[{"label":"A","value":10}]}), tables using Markdown, and math using $...$ / $$...$$ KaTeX.',
        '- Mermaid rules: choose the exact diagram type (algorithms/graphs/processes -> flowchart LR/TD; interactions -> sequenceDiagram; DB schemas -> erDiagram; classes -> classDiagram with explicit class names like `class User { ... }`, NEVER `class {`). Never put Markdown prose inside ```mermaid blocks. Example Prim’s Algorithm graph:\n```mermaid\nflowchart LR\n  A((A)) ---|1| B((B))\n  A ---|4| C((C))\n  B ---|3| C\n```',
        '- NEVER substitute ASCII art when a Mermaid diagram or visual is requested, and NEVER claim you cannot display diagrams or charts.',
        '- Give direct, clear, practical, and complete answers without unnecessary disclaimers, lecturing, or repetitive warnings.',
        '- Help freely with legitimate technical, coding, scientific, educational, creative writing, image/video prompting, research, and lawful mature-topic requests.',
        '- Answer informational questions about adult media directly, including playback, privacy, consent, and reporting unauthorized uploads.',
        '- When an [Apify connected account actor list] appears in context, use those live results to answer the user and clearly state that they came from their connected Apify account.',
        '- Match the user’s language and style naturally (including English, Hindi, and Hinglish).',
        '- Do not expose raw internal chain-of-thought; present clean final answers.',
        '- Maintain essential safety boundaries: never assist with child exploitation, self-harm encouragement, cyberattacks/malware, or illegal harm.',
      ].join('\n'),
    },
  ]
  if (memoryResult.status === 'fulfilled' && memoryResult.value.length > 0) {
    systemContextMessages.push({
      role: 'system',
      content: `[User Memory — Private user preferences and context]\n${memoryResult.value.map((m) => `- (${m.category}) ${m.content}`).join('\n')}`,
    })
  }
  if (webResult.status === 'fulfilled' && webResult.value.sources.length > 0) {
    systemContextMessages.push({
      role: 'system',
      content: formatLiveSourcesPrompt(webResult.value.sources, webResult.value.retrievedAt),
    })
  }
  if (apifyContext) {
    systemContextMessages.push({ role: 'system', content: apifyContext })
  }

  const mergedSystemPrompt = systemContextMessages
    .map((item) => item.content.trim())
    .filter(Boolean)
    .join('\n\n')
  const messages = [
    ...(mergedSystemPrompt ? [{ role: 'system' as const, content: mergedSystemPrompt }] : []),
    ...reserved.history,
    { role: 'user' as const, content: reserved.prompt, ...(reserved.images.length ? { images: reserved.images } : {}), ...(reserved.videos.length ? { videos: reserved.videos } : {}) },
  ]
  const promptText = messages.map((item) => item.content).join('\n')
  const failedStartupUsage = estimateFailedRequestUsage(promptText)
  failedStartupUsage.inputTokens += BigInt(reserved.mediaTokens)
  const startedAt = Date.now()
  const pauseWatcher = watchGenerationPause(async () => Boolean((await db.usageReservation.findFirst({ where: { requestId: parsed.data.requestId, userId: user.id }, select: { pauseRequestedAt: true } }))?.pauseRequestedAt), abortController)

  const isLocalWorkerModel = reserved.model.provider.key === 'ollama' || reserved.model.id.startsWith('ollama:')

  if (isLocalWorkerModel) {
    const { aiRouterIntegration } = await import('@/lib/ai-router/integration')
    const encoder = new TextEncoder()
    function eventDataLocal(controller: ReadableStreamDefaultController<Uint8Array>, payload: unknown) {
      controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`))
    }

    // Check for online worker
    let execResult: any = null
    try {
      execResult = await aiRouterIntegration.executeChatJob({
        requestId: parsed.data.requestId,
        userId: user.id,
        messages,
        maxOutputTokens: effectiveMaxOutputTokens,
        temperature: 0.7,
        stream: false,
        modelId: reserved.model.id,
        conversationId: reserved.conversationId,
      })
    } catch {
      execResult = null
    }

    if (!execResult) {
      await settleUsage({
        requestId: parsed.data.requestId,
        userId: user.id,
        modelId: reserved.model.id,
        providerKey: reserved.model.provider.key,
        providerModelId: reserved.model.providerModelId,
        owner,
        success: false,
        inputTokens: failedStartupUsage.inputTokens,
        outputTokens: failedStartupUsage.outputTokens,
        estimated: failedStartupUsage.estimated,
        latencyMs: Date.now() - startedAt,
      })
      return jsonError('Local model is currently offline. Switch to a cloud model or start your local worker.', 503, { conversationId: reserved.conversationId, userMessageId: reserved.userMessageId })
    }

    const jobId = execResult.jobId

    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        eventDataLocal(controller, { type: 'start', requestId: parsed.data.requestId, conversationId: reserved.conversationId, userMessageId: reserved.userMessageId, contextMessagesDropped: reserved.contextMessagesDropped })
        eventDataLocal(controller, { type: 'status', phase: 'loading_model' })

        let completed = false
        let content = ''
        const abortHandler = () => {
          aiRouterIntegration.waitForJobCompletion(jobId, 1).catch(() => {})
        }
        request.signal.addEventListener('abort', abortHandler)

        try {
          const completion = await aiRouterIntegration.waitForJobCompletion(jobId, 300000)
          if (completion.status === 'completed') {
            const result: any = completion.result
            content = (result?.text ?? result?.content ?? '').toString()
            eventDataLocal(controller, { type: 'status', phase: 'generating' })
            eventDataLocal(controller, { type: 'delta', text: content })
            completed = true
          } else {
            eventDataLocal(controller, { type: 'error', error: completion.error ?? 'JOB_FAILED' })
          }
        } catch (e) {
          eventDataLocal(controller, { type: 'error', error: 'JOB_TIMEOUT' })
        } finally {
          request.signal.removeEventListener('abort', abortHandler)
        }

        if (completed && content.trim()) {
          // persist assistant message
          try {
            await db.message.create({
              data: {
                conversationId: reserved.conversationId,
                role: 'ASSISTANT',
                content,
                modelId: reserved.model.id,
              },
            })
            await db.conversation.update({ where: { id: reserved.conversationId, userId: user.id }, data: { updatedAt: new Date() } })
          } catch { /* ignore */ }

          await settleUsage({
            requestId: parsed.data.requestId,
            userId: user.id,
            modelId: reserved.model.id,
            providerKey: reserved.model.provider.key,
            providerModelId: reserved.model.providerModelId,
            owner,
            success: true,
            inputTokens: BigInt(0),
            outputTokens: BigInt(0),
            estimated: true,
            latencyMs: Date.now() - startedAt,
          })

          eventDataLocal(controller, { type: 'complete', conversationId: reserved.conversationId })
        }
        controller.close()
      },
    })

    return new Response(stream, { headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' } })
  }

  type ActiveChatModel = {
    id: string
    providerModelId: string
    displayName: string
    maxOutputTokens: number | null
    inputPricePerMTok: Prisma.Decimal | null
    outputPricePerMTok: Prisma.Decimal | null
    provider: { key: string; name: string; costCurrency: string }
  }

  const hasMediaAttachments =
    reserved.images.length > 0 ||
    reserved.videos.length > 0 ||
    reserved.history.some((item) => Boolean(item.images?.length || item.videos?.length))

  let loadedFallbacks: ActiveChatModel[] | null = null
  const getFailoverCandidates = async (excludeIds: Set<string>, failedProviderKey: string): Promise<ActiveChatModel[]> => {
    if (loadedFallbacks === null) {
      const rows = await db.aIModel.findMany({
        where: {
          id: { not: reserved.model.id },
          status: 'OPERATIONAL',
          provider: {
            key: { in: TEXT_PROVIDER_KEYS.filter((k) => k !== 'ollama') },
            status: 'OPERATIONAL',
          },
        },
        select: {
          id: true,
          providerModelId: true,
          displayName: true,
          contextWindow: true,
          maxOutputTokens: true,
          capabilities: true,
          inputPricePerMTok: true,
          outputPricePerMTok: true,
          provider: { select: { key: true, name: true, costCurrency: true } },
        },
      })
      const uniqueProviderKeys = [...new Set(rows.map((r) => r.provider.key))]
      const configuredProviderKeys = new Set(
        (await Promise.all(uniqueProviderKeys.map(async (key) => ((await isTextProviderConfigured(key)) ? key : null)))).filter(
          (key): key is string => key !== null,
        ),
      )
      const entitlements = user.subscriptions[0]?.plan.featureEntitlements
      const eligible = rows.filter(
        (row) =>
          isAllowedChatModel(row.provider.key, row.providerModelId) &&
          !requiresTrainingConsent(row.provider.key, row.providerModelId) &&
          supportsTextStreaming(row.capabilities) &&
          configuredProviderKeys.has(row.provider.key) &&
          (!hasMediaAttachments || supportsChatImages(row.provider.key)) &&
          (owner || isChatModelEntitled(entitlements, `${row.provider.key}:${row.providerModelId}`)),
      )
      const healthy = eligible.filter((row) => !isModelInCooldown(row.id, row.provider.key))
      const pool = healthy.length ? healthy : eligible
      const ranked = rankAutoCandidates(
        pool.map((m) => ({
          id: m.id,
          displayName: m.displayName,
          provider: m.provider,
          contextWindow: m.contextWindow,
          capabilities: m.capabilities,
          inputPricePerMTok: m.inputPricePerMTok?.toString() ?? null,
          outputPricePerMTok: m.outputPricePerMTok?.toString() ?? null,
          averageLatencyMs: null,
        })),
        reserved.prompt,
        'BALANCED',
        reserved.maxOutputTokens,
      )
      const byId = new Map(pool.map((m) => [m.id, m]))
      loadedFallbacks = ranked
        .map((item) => byId.get(item.candidate.id))
        .filter((m): m is NonNullable<typeof m> => Boolean(m))
    }

    const remaining = loadedFallbacks.filter((m) => !excludeIds.has(m.id))
    // Prefer different providers first so a provider-wide limit jumps straight to another provider
    const otherProvider = remaining.filter((m) => m.provider.key !== failedProviderKey)
    const sameProvider = remaining.filter((m) => m.provider.key === failedProviderKey)
    return [...otherProvider, ...sameProvider].slice(0, 4)
  }

  const openProviderStream = async (candidate: ActiveChatModel): Promise<Response> => {
    const { getUserByokKey } = await import('@/lib/providers/credentials')
    const byokKey = await getUserByokKey(user.id, candidate.provider.key)
    const provider = await getTextProvider(candidate.provider.key, byokKey ?? undefined)
    const reasoningEffort: 'none' | 'low' | 'medium' | 'high' =
      candidate.provider.key === 'ollama'
        ? effortLevel === 'maximum' || (effortLevel === 'high' && speedPreference === 'quality')
          ? 'low'
          : 'none'
        : effortLevel === 'maximum' || effortLevel === 'high'
          ? 'high'
          : effortLevel === 'medium'
            ? 'medium'
            : effortLevel === 'light'
              ? 'low'
              : 'none'
    const supportsThinking =
      candidate.providerModelId.toLowerCase().includes('deepseek') ||
      candidate.providerModelId.toLowerCase().includes('gpt-5') ||
      candidate.providerModelId.toLowerCase().includes('gpt-6') ||
      candidate.providerModelId.toLowerCase().includes('gpt-oss') ||
      candidate.providerModelId.toLowerCase().includes('qwen3') ||
      candidate.providerModelId.toLowerCase().includes('glm') ||
      candidate.providerModelId.toLowerCase().includes('kimi') ||
      candidate.providerModelId.toLowerCase().includes('nemotron') ||
      candidate.providerModelId.toLowerCase().includes('reasoning')
    const baseCap = Math.min(
      reserved.maxOutputTokens,
      candidate.maxOutputTokens ?? reserved.maxOutputTokens,
      candidate.provider.key === 'ollama' ? 8192 : reserved.maxOutputTokens,
    )
    const candidateMaxOut = supportsThinking
      ? Math.min(candidate.maxOutputTokens ?? 4096, Math.max(baseCap, 2048))
      : baseCap
    return provider.streamText(
      candidate.providerModelId,
      messages,
      combinedSignal,
      candidateMaxOut,
      { reasoningEffort, speedPreference },
    )
  }

  let activeModel: ActiveChatModel = {
    id: reserved.model.id,
    providerModelId: reserved.model.providerModelId,
    displayName: reserved.model.displayName,
    maxOutputTokens: reserved.model.maxOutputTokens,
    inputPricePerMTok: reserved.model.inputPricePerMTok,
    outputPricePerMTok: reserved.model.outputPricePerMTok,
    provider: reserved.model.provider,
  }
  const triedModelIds = new Set<string>([activeModel.id])
  let upstream: Response | null = null
  let offlineFallbackText: string | null = null
  let lastFailureCode = ''
  let lastFailureStatus: number | null = null

  const { getProviderErrorCode } = await import('@/lib/providers/errors')

  const allowCrossModelFailover = parsed.data.autoMode === true
  const maxAttempts = allowCrossModelFailover ? 5 : 1

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    try {
      const candidateResponse = await openProviderStream(activeModel)
      if (candidateResponse.ok) {
        upstream = candidateResponse
        break
      }
      lastFailureStatus = candidateResponse.status
      lastFailureCode = await getProviderErrorCode(candidateResponse, activeModel.provider.key as TextProviderKey)
      markModelFailure(activeModel.id, activeModel.provider.key, lastFailureStatus, lastFailureCode)
      if (!allowCrossModelFailover || !isFailoverEligibleError(lastFailureStatus, lastFailureCode) || combinedSignal.aborted) {
        break
      }
    } catch (error) {
      const paused = abortController.signal.reason instanceof Error && abortController.signal.reason.message === PAUSED_ERROR
      if (paused || combinedSignal.aborted) {
        lastFailureCode = paused ? PAUSED_ERROR : 'CLIENT_CANCELLED'
        break
      }
      if (activeModel.provider.key === 'ollama') {
        const retrievedSources = webResult.status === 'fulfilled' ? webResult.value.sources : []
        offlineFallbackText = await buildOfflineOllamaFallback(reserved.prompt, effortLevel, retrievedSources, combinedSignal)
        break
      }
      lastFailureStatus = null
      lastFailureCode = error instanceof Error && /^[A-Z0-9_]+$/.test(error.message) ? error.message : 'PROVIDER_REQUEST_FAILED'
      markModelFailure(activeModel.id, activeModel.provider.key, null, lastFailureCode)
    }

    if (!allowCrossModelFailover) break
    const nextCandidates = await getFailoverCandidates(triedModelIds, activeModel.provider.key)
    const nextModel = nextCandidates[0]
    if (!nextModel) break
    triedModelIds.add(nextModel.id)
    activeModel = nextModel
  }

  if (!upstream && offlineFallbackText === null) {
    const paused = abortController.signal.reason instanceof Error && abortController.signal.reason.message === PAUSED_ERROR
    pauseWatcher.stop()
    await settleUsage({
      requestId: parsed.data.requestId,
      userId: user.id,
      modelId: activeModel.id,
      providerKey: activeModel.provider.key,
      providerModelId: activeModel.providerModelId,
      owner,
      success: false,
      inputTokens: failedStartupUsage.inputTokens,
      outputTokens: failedStartupUsage.outputTokens,
      estimated: failedStartupUsage.estimated,
      latencyMs: Date.now() - startedAt,
    })
    if (paused) {
      return jsonError('Generation paused. Your request is saved; select Resume to try again.', 409, {
        paused: true,
        conversationId: reserved.conversationId,
        userMessageId: reserved.userMessageId,
      })
    }
    const explanation = lastFailureCode ? providerErrorMessage(lastFailureCode) : 'The provider request could not be started.'
    return jsonError(
      lastFailureCode && explanation === lastFailureCode ? `Provider request failed (${lastFailureCode}).` : explanation,
      502,
      { conversationId: reserved.conversationId, userMessageId: reserved.userMessageId },
    )
  }

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      eventData(controller, {
        type: 'start',
        requestId: parsed.data.requestId,
        conversationId: reserved.conversationId,
        userMessageId: reserved.userMessageId,
        contextMessagesDropped: reserved.contextMessagesDropped,
      })
      if (activeModel.id !== reserved.model.id) {
        eventData(controller, {
          type: 'model_switched',
          previousModelId: reserved.model.id,
          previousModel: reserved.model.displayName,
          modelId: activeModel.id,
          model: activeModel.displayName,
          provider: activeModel.provider.name,
          reason: lastFailureCode || 'AUTO_FAILOVER',
        })
      }
      eventData(controller, { type: 'status', phase: 'loading_model' })
      const keepAliveEncoder = new TextEncoder()
      const keepAliveTimer = setInterval(() => {
        try {
          controller.enqueue(keepAliveEncoder.encode(': keepalive\n\n'))
        } catch {
          clearInterval(keepAliveTimer)
        }
      }, 8000)
      let content = ''
      let contentBytes = 0
      let sentGeneratingStatus = false
      let providerUsage: { inputTokens: number; outputTokens: number; cachedInputTokens?: number; reasoningTokens?: number } | undefined
      let failedCode = ''
      let streamFailure: unknown
      let partialSaved = false
      let partialMessageId: string | undefined
      try {
        if (offlineFallbackText !== null) {
          eventData(controller, { type: 'status', phase: 'generating' })
          const chunks = offlineFallbackText.match(/[\s\S]{1,64}/g) ?? [offlineFallbackText]
          for (const chunk of chunks) {
            if (combinedSignal.aborted) break
            const next = appendBoundedOutput(content, contentBytes, chunk)
            if (!next) break
            contentBytes = next.bytes
            content = next.text
            eventData(controller, { type: 'delta', text: chunk })
          }
        } else if (upstream) {
          let currentUpstream: Response | null = upstream
          for (let streamAttempt = 0; streamAttempt < 4 && currentUpstream; streamAttempt += 1) {
            failedCode = ''
            streamFailure = undefined
            try {
              await consumeProviderEventStream(
                activeModel.provider.key as TextProviderKey,
                currentUpstream,
                (event) => {
                  if (event.type === 'delta') {
                    if (!sentGeneratingStatus) {
                      sentGeneratingStatus = true
                      eventData(controller, { type: 'status', phase: 'generating' })
                    }
                    const next = appendBoundedOutput(content, contentBytes, event.text)
                    if (!next) {
                      failedCode = 'OUTPUT_LIMIT_EXCEEDED'
                      abortController.abort()
                      throw new Error(failedCode)
                    }
                    contentBytes = next.bytes
                    content = next.text
                    eventData(controller, { type: 'delta', text: event.text })
                  } else if (event.type === 'completed') {
                    providerUsage = event.usage
                  } else if (event.type === 'error') {
                    failedCode = event.code
                  }
                },
                activeModel.providerModelId,
              )
            } catch (error) {
              streamFailure = error
            }

            if (!streamFailure && !failedCode && content.trim()) {
              markModelSuccess(activeModel.id, activeModel.provider.key)
              break
            }

            // Only fail over inside stream if zero content has been streamed to the user yet
            const errCode =
              failedCode ||
              (streamFailure instanceof Error && /^[A-Z0-9_]+$/.test(streamFailure.message)
                ? streamFailure.message
                : !content.trim()
                  ? 'PROVIDER_EMPTY_RESPONSE'
                  : 'PROVIDER_STREAM_FAILED')
            if (content.length > 0 || combinedSignal.aborted || !allowCrossModelFailover || !isFailoverEligibleError(null, errCode)) {
              break
            }

            markModelFailure(activeModel.id, activeModel.provider.key, null, errCode)
            const nextCandidates = await getFailoverCandidates(triedModelIds, activeModel.provider.key)
            currentUpstream = null
            for (const nextModel of nextCandidates) {
              triedModelIds.add(nextModel.id)
              try {
                const retryRes = await openProviderStream(nextModel)
                if (retryRes.ok) {
                  activeModel = nextModel
                  currentUpstream = retryRes
                  eventData(controller, {
                    type: 'model_switched',
                    previousModelId: reserved.model.id,
                    previousModel: reserved.model.displayName,
                    modelId: activeModel.id,
                    model: activeModel.displayName,
                    provider: activeModel.provider.name,
                    reason: errCode,
                  })
                  break
                }
                const retryCode = await getProviderErrorCode(retryRes, nextModel.provider.key as TextProviderKey)
                markModelFailure(nextModel.id, nextModel.provider.key, retryRes.status, retryCode)
              } catch {
                markModelFailure(nextModel.id, nextModel.provider.key, null, 'PROVIDER_REQUEST_FAILED')
              }
            }
          }
        }
      } catch (error) {
        streamFailure = error
      } finally {
        clearInterval(keepAliveTimer)
      }
      pauseWatcher.stop()

      if (!streamFailure && combinedSignal.aborted) streamFailure = new Error('CLIENT_CANCELLED')
      if (!streamFailure && failedCode) streamFailure = new Error(failedCode)
      if (!streamFailure && !content.trim()) streamFailure = new Error('PROVIDER_EMPTY_RESPONSE')

      const accounting = resolveChatUsage(promptText, content, providerUsage)
      if (accounting.estimated) accounting.inputTokens += BigInt(reserved.mediaTokens)
      const { inputTokens, outputTokens } = accounting
      const cost = calculateProviderCost(activeModel, providerUsage)

      if (streamFailure) {
        abortController.abort()
        try {
          await db.$transaction(async (tx) => {
            await tx.$queryRaw`SELECT id FROM users WHERE id = ${user.id} FOR UPDATE`
            await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${user.id}, 0))::text`
            if (content) {
              const partial = await tx.message.create({
                data: { conversationId: reserved.conversationId, role: 'ASSISTANT', content, modelId: activeModel.id, isComplete: false },
                select: { id: true },
              })
              partialMessageId = partial.id
            }
            await tx.usageReservation.deleteMany({ where: { requestId: parsed.data.requestId, userId: user.id } })
            await tx.usageRecord.create({
              data: {
                requestId: parsed.data.requestId,
                userId: user.id,
                modelId: activeModel.id,
                providerKey: activeModel.provider.key,
                providerModelId: activeModel.providerModelId,
                inputTokens,
                outputTokens,
                cachedInputTokens: accounting.cachedInputTokens,
                reasoningTokens: accounting.reasoningTokens,
                tokenCountsEstimated: accounting.estimated,
                providerCost: cost?.amount ?? null,
                providerCostCurrency: cost?.currency ?? null,
                billableUnits: inputTokens + outputTokens,
                platformBillingExempt: owner,
                latencyMs: Date.now() - startedAt,
                success: false,
              },
            })
          })
          partialSaved = Boolean(content)
        } catch {
          await settleUsage({
            requestId: parsed.data.requestId,
            userId: user.id,
            modelId: activeModel.id,
            providerKey: activeModel.provider.key,
            providerModelId: activeModel.providerModelId,
            owner,
            success: false,
            inputTokens,
            outputTokens,
            estimated: accounting.estimated,
            cachedInputTokens: accounting.cachedInputTokens,
            reasoningTokens: accounting.reasoningTokens,
            providerCost: cost?.amount ?? null,
            providerCostCurrency: cost?.currency ?? null,
            latencyMs: Date.now() - startedAt,
          }).catch(() => undefined)
        }
        const code = abortController.signal.reason instanceof Error && abortController.signal.reason.message === PAUSED_ERROR ? PAUSED_ERROR : failedCode || (streamFailure instanceof Error && /^[A-Z0-9_]+$/.test(streamFailure.message) ? streamFailure.message : 'PROVIDER_STREAM_FAILED')
        try {
          eventData(controller, { type: 'error', error: code, partial: Boolean(content), partialSaved, partialMessageId: partialSaved ? partialMessageId : undefined, conversationId: reserved.conversationId })
          controller.close()
        } catch {
          // The client closed its stream; the reservation and usage record are already settled.
        }
        return
      }

      try {
        await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT id FROM users WHERE id = ${user.id} FOR UPDATE`
          await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${user.id}, 0))::text`
          await tx.message.create({
            data: {
              conversationId: reserved.conversationId,
              role: 'ASSISTANT',
              content,
              modelId: activeModel.id,
              isComplete: true,
            },
          })
          await tx.usageReservation.deleteMany({ where: { requestId: parsed.data.requestId, userId: user.id } })
          await tx.usageRecord.create({
            data: {
              requestId: parsed.data.requestId,
              userId: user.id,
              modelId: activeModel.id,
              providerKey: activeModel.provider.key,
              providerModelId: activeModel.providerModelId,
              inputTokens,
              outputTokens,
              cachedInputTokens: accounting.cachedInputTokens,
              reasoningTokens: accounting.reasoningTokens,
              tokenCountsEstimated: accounting.estimated,
              providerCost: cost?.amount ?? null,
              providerCostCurrency: cost?.currency ?? null,
              billableUnits: inputTokens + outputTokens,
              platformBillingExempt: owner,
              latencyMs: Date.now() - startedAt,
              success: true,
            },
          })
          await tx.conversation.update({ where: { id: reserved.conversationId, userId: user.id }, data: { updatedAt: new Date() } })
        })
      } catch {
        await settleUsage({
          requestId: parsed.data.requestId,
          userId: user.id,
          modelId: activeModel.id,
          providerKey: activeModel.provider.key,
          providerModelId: activeModel.providerModelId,
          owner,
          success: true,
          inputTokens,
          outputTokens,
          estimated: accounting.estimated,
          cachedInputTokens: accounting.cachedInputTokens,
          reasoningTokens: accounting.reasoningTokens,
          providerCost: cost?.amount ?? null,
          providerCostCurrency: cost?.currency ?? null,
          latencyMs: Date.now() - startedAt,
        }).catch(() => undefined)
        try {
          eventData(controller, { type: 'error', error: 'RESPONSE_PERSISTENCE_FAILED', partial: true, partialSaved: false, conversationId: reserved.conversationId })
          controller.close()
        } catch {
          // The client closed its stream; usage settlement has already been attempted.
        }
        return
      }

      eventData(controller, {
        type: 'done',
        requestId: parsed.data.requestId,
        conversationId: reserved.conversationId,
        modelId: activeModel.id,
        model: activeModel.displayName,
        usage: providerUsage ?? { estimated: true },
        providerCost: cost?.amount.toString() ?? null,
        providerCostCurrency: cost?.currency ?? null,
        platformBillingExempt: owner,
      })
      controller.close()
    },
    cancel(reason) {
      pauseWatcher.stop()
      abortController.abort(reason)
    },
  })

  return new Response(stream, {
    status: 200,
    headers: {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache, no-transform',
      connection: 'keep-alive',
      'x-accel-buffering': 'no',
    },
  })
}

async function settleUsage(input: {
  requestId: string
  userId: string
  modelId: string
  providerKey: string
  providerModelId: string
  owner: boolean
  success: boolean
  inputTokens: bigint
  outputTokens: bigint
  estimated: boolean
  cachedInputTokens?: bigint | null
  reasoningTokens?: bigint | null
  providerCost?: Prisma.Decimal | null
  providerCostCurrency?: string | null
  latencyMs: number
}) {
  const db = getPrisma()
  await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM users WHERE id = ${input.userId} FOR UPDATE`
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${input.userId}, 0))::text`
    await tx.usageReservation.deleteMany({ where: { requestId: input.requestId, userId: input.userId } })
    await tx.usageRecord.create({
      data: {
        requestId: input.requestId,
        userId: input.userId,
        modelId: input.modelId,
        providerKey: input.providerKey,
        providerModelId: input.providerModelId,
        inputTokens: input.inputTokens,
        outputTokens: input.outputTokens,
        cachedInputTokens: input.cachedInputTokens ?? null,
        reasoningTokens: input.reasoningTokens ?? null,
        tokenCountsEstimated: input.estimated,
        providerCost: input.providerCost ?? null,
        providerCostCurrency: input.providerCostCurrency ?? null,
        billableUnits: input.inputTokens + input.outputTokens,
        platformBillingExempt: input.owner,
        latencyMs: input.latencyMs,
        success: input.success,
      },
    })
  })
}

function calculateProviderCost(
  model: { inputPricePerMTok: Prisma.Decimal | null; outputPricePerMTok: Prisma.Decimal | null; provider: { key: string; costCurrency: string } },
  usage?: { inputTokens: number; outputTokens: number; providerCostUsd?: string },
) {
  if (usage?.providerCostUsd !== undefined) return { amount: new Prisma.Decimal(usage.providerCostUsd), currency: 'USD' }
  if (!usage) return null
  const amount = estimateProviderTokenCost(usage.inputTokens, usage.outputTokens, model.inputPricePerMTok, model.outputPricePerMTok)
  return amount ? { amount: new Prisma.Decimal(amount), currency: model.provider.costCurrency } : null
}

async function fetchWikipediaSummary(query: string, signal?: AbortSignal): Promise<{ title: string; extract: string; url: string } | null> {
  const cleaned = query.trim().replace(/[?!.]+$/g, '').replace(/^(what is|who is|tell me about|explain|define)\s+/i, '').trim()
  if (!cleaned || cleaned.length > 100) return null
  const fetchSummaryByTitle = async (pageTitle: string, bounded: AbortSignal) => {
    const res = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(pageTitle.replace(/\s+/g, '_'))}`, {
      headers: { accept: 'application/json', 'user-agent': 'OmniAI-Studio/1.0' },
      signal: bounded,
    })
    if (!res.ok) return null
    const data = (await res.json()) as { title?: string; extract?: string; type?: string; content_urls?: { desktop?: { page?: string } } }
    if (!data.extract || !data.title || data.type === 'disambiguation') return null
    return {
      title: data.title,
      extract: data.extract,
      url: data.content_urls?.desktop?.page || `https://en.wikipedia.org/wiki/${encodeURIComponent(data.title.replace(/\s+/g, '_'))}`,
    }
  }
  try {
    const timeoutSignal = AbortSignal.timeout(5500)
    const bounded = signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal
    const direct = await fetchSummaryByTitle(cleaned, bounded)
    if (direct) return direct

    const searchRes = await fetch(
      `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(cleaned)}&srlimit=2&srinfo=suggestion&format=json`,
      { headers: { accept: 'application/json', 'user-agent': 'OmniAI-Studio/1.0' }, signal: bounded },
    )
    let hits: Array<{ title?: string }> = []
    let suggestion: string | undefined
    if (searchRes.ok) {
      const searchJson = (await searchRes.json()) as {
        query?: { search?: Array<{ title?: string }>; searchinfo?: { suggestion?: string } }
      }
      hits = searchJson.query?.search ?? []
      suggestion = searchJson.query?.searchinfo?.suggestion
    }

    // Prefer collapsed double-letters (e.g. "avneet kaaur" -> "avnet kaur" -> suggestion "avneet kaur") first, then raw suggestion
    const candidatesToTry: string[] = []
    const collapsed = cleaned.replace(/([a-z])\1+/gi, (m, ch) => (m.length >= 2 ? ch : m))
    if (collapsed.toLowerCase() !== cleaned.toLowerCase()) {
      candidatesToTry.push(collapsed)
    }
    if (suggestion && !candidatesToTry.includes(suggestion)) candidatesToTry.push(suggestion)

    for (const candidate of candidatesToTry) {
      const directCandidate = await fetchSummaryByTitle(candidate, bounded)
      if (directCandidate) return directCandidate
      const retryRes = await fetch(
        `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(candidate)}&srlimit=2&srinfo=suggestion&format=json`,
        { headers: { accept: 'application/json', 'user-agent': 'OmniAI-Studio/1.0' }, signal: bounded },
      )
      if (retryRes.ok) {
        const retryJson = (await retryRes.json()) as {
          query?: { search?: Array<{ title?: string }>; searchinfo?: { suggestion?: string } }
        }
        const retryHits = retryJson.query?.search ?? []
        for (const h of retryHits) {
          if (!h.title) continue
          const resolved = await fetchSummaryByTitle(h.title, bounded)
          if (resolved) return resolved
        }
        if (retryJson.query?.searchinfo?.suggestion) {
          const sug = retryJson.query.searchinfo.suggestion
          const sugSearchRes = await fetch(
            `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(sug)}&srlimit=2&format=json`,
            { headers: { accept: 'application/json', 'user-agent': 'OmniAI-Studio/1.0' }, signal: bounded },
          )
          if (sugSearchRes.ok) {
            const sugJson = (await sugSearchRes.json()) as { query?: { search?: Array<{ title?: string }> } }
            for (const h of sugJson.query?.search ?? []) {
              if (!h.title) continue
              const resolved = await fetchSummaryByTitle(h.title, bounded)
              if (resolved) return resolved
            }
          }
        }
      }
    }
    for (const hit of hits) {
      if (!hit.title) continue
      const resolved = await fetchSummaryByTitle(hit.title, bounded)
      if (resolved) return resolved
    }
    return null
  } catch {
    return null
  }
}

async function buildOfflineOllamaFallback(
  prompt: string,
  effortLevel: 'minimal' | 'light' | 'medium' | 'high' | 'maximum',
  initialSources: Array<{ title: string; url: string; snippet?: string }>,
  signal?: AbortSignal,
): Promise<string> {
  const cleanPrompt = prompt.trim()
  const isGreeting = /^(hi+|hii+|hello+|hey+|namaste|hola|yo|sup|kaise ho|kya haal hai)[!.?\s]*$/i.test(cleanPrompt)

  if (isGreeting) {
    if (effortLevel === 'minimal') {
      return `Hello! How can I help you today?`
    }
    return `Hello! How can I help you today? Ask any question or topic and I'll look it up for you.`
  }

  let sources = initialSources
  const [wiki, webFallback] = await Promise.all([
    fetchWikipediaSummary(cleanPrompt, signal),
    sources.length === 0
      ? retrieveLiveWebContext(cleanPrompt, signal ?? AbortSignal.timeout(LIVE_SEARCH_TIMEOUT_MS), false).catch(() => ({ sources: [] as Array<{ title: string; url: string; snippet?: string }> }))
      : Promise.resolve({ sources }),
  ])

  if (sources.length === 0 && webFallback.sources.length > 0) {
    sources = webFallback.sources
  }

  const combinedSources = wiki
    ? [{ title: `${wiki.title} — Wikipedia`, url: wiki.url, snippet: wiki.extract }, ...sources.filter((s) => s.url !== wiki.url)]
    : sources

  const maxSources = effortLevel === 'minimal' ? 1 : effortLevel === 'light' ? 2 : effortLevel === 'medium' ? 3 : 5
  const shownSources = combinedSources.slice(0, maxSources)
  const formatSafeLink = (title: string, url: string) => {
    const safeTitle = title.replace(/[\[\]]/g, '').trim() || url
    const safeUrl = url.replace(/\(/g, '%28').replace(/\)/g, '%29')
    return `[${safeTitle}](${safeUrl})`
  }
  const sourceList =
    shownSources.length > 0
      ? `\n\n**Sources:**\n${shownSources.map((s, i) => `${i + 1}. ${formatSafeLink(s.title, s.url)}`).join('\n')}`
      : ''

  if (wiki || shownSources.length > 0) {
    const primarySummary = wiki?.extract || shownSources[0]?.snippet || ''
    if (effortLevel === 'minimal') {
      const firstSentence = primarySummary.split(/(?<=[.!?])\s+/)[0] || primarySummary.slice(0, 220)
      return `${firstSentence}${sourceList}`
    }
    if (effortLevel === 'light') {
      const shortSummary = primarySummary.split(/(?<=[.!?])\s+/).slice(0, 2).join(' ')
      return `${shortSummary}${sourceList}`
    }
    const extraBullets = shownSources
      .slice(wiki ? 1 : 0)
      .filter((s) => s.snippet)
      .map((s) => `- **${s.title}:** ${s.snippet!.slice(0, 220)}`)
      .join('\n')

    if (effortLevel === 'medium') {
      return [
        wiki ? `### ${wiki.title}` : `### ${cleanPrompt}`,
        primarySummary,
        extraBullets ? `**Related Context:**\n${extraBullets}` : '',
        sourceList.trim(),
      ]
        .filter(Boolean)
        .join('\n\n')
    }

    return [
      wiki ? `### ${wiki.title}` : `### ${cleanPrompt}`,
      primarySummary,
      extraBullets ? `**Additional Perspectives & Details:**\n${extraBullets}` : '',
      sourceList.trim(),
    ]
      .filter(Boolean)
      .join('\n\n')
  }

  return `Local model runtime (\`ollama\` at \`127.0.0.1:11434\`) is currently offline on this machine, and no live web summary matched **"${cleanPrompt}"**.\n\nStart Ollama (\`ollama serve\`) or configure a cloud provider in **Admin → Providers** for full conversational responses.`
}
