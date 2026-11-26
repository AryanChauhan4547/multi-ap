import { randomUUID } from 'node:crypto'
import { NextResponse } from 'next/server'
import { GenerationAccountError } from '@/lib/generation-account'
import { Prisma } from '@/generated/prisma/client'
import { z } from 'zod'
import { hasPlatformAccess } from '@/lib/access-control'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { getPrisma } from '@/lib/prisma'
import { estimateFailedRequestUsage, resolveChatUsage } from '@/lib/chat-accounting'
import { getTextProvider, isTextProviderConfigured } from '@/lib/providers'
import { supportsTextStreaming } from '@/lib/model-capabilities'
import { estimateProviderTokenCost } from '@/lib/provider-cost'
import { consumeProviderEventStream } from '@/lib/providers/sse'
import { isAllowedChatModel, requiresTrainingConsent } from '@/lib/flagship-models'
import { appendBoundedOutput } from '@/lib/providers/output-limit'
import { TEXT_PROVIDER_KEYS, type TextProviderKey } from '@/lib/providers/types'
import { consumeRateLimit } from '@/lib/rate-limit'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { attachmentSchema, normalizeChatAttachments } from '@/lib/validate-chat-attachments'
import { attachmentPrompt, MAX_ATTACHMENTS, MAX_MESSAGE_CHARS, MAX_COMPOSED_PROMPT_CHARS, MAX_CHAT_REQUEST_BYTES } from '@/lib/chat-attachments'
import { providerErrorMessage } from '@/lib/provider-error-message'
import { DEFAULT_REPLY_TOKENS, MAX_REPLY_TOKENS, PAUSED_ERROR } from '@/lib/chat-settings'
import { watchGenerationPause } from '@/lib/pause-generation'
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
  requestId: z.string().uuid(),
  modelId: z.string().min(1).max(128),
  conversationId: z.string().min(1).max(64).optional(),
  continuationMessageId: z.string().min(1).max(64).optional(),
  message: z.string().max(MAX_MESSAGE_CHARS),
  attachments: z.array(attachmentSchema).max(MAX_ATTACHMENTS).default([]),
  maxOutputTokens: z.number().int().min(1).max(MAX_REPLY_TOKENS).default(DEFAULT_REPLY_TOKENS),
  allowProviderDataUse: z.boolean().optional(),
})
const encoder = new TextEncoder()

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

  if (!(await consumeRateLimit('chat-user', user.id, 60, 3600))) {
    return jsonError('Chat request limit reached. Try again later.', 429)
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
      maxOutputTokens: parsed.data.maxOutputTokens,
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
  const messages = [
    ...reserved.history,
    { role: 'user' as const, content: reserved.prompt, ...(reserved.images.length ? { images: reserved.images } : {}), ...(reserved.videos.length ? { videos: reserved.videos } : {}) },
  ]
  const promptText = messages.map((item) => item.content).join('\n')
  const failedStartupUsage = estimateFailedRequestUsage(promptText)
  failedStartupUsage.inputTokens += BigInt(reserved.mediaTokens)
  const startedAt = Date.now()
  const db = getPrisma()
  const abortController = new AbortController()
  const combinedSignal = AbortSignal.any([request.signal, abortController.signal])
  const pauseWatcher = watchGenerationPause(async () => Boolean((await db.usageReservation.findFirst({ where: { requestId: parsed.data.requestId, userId: user.id }, select: { pauseRequestedAt: true } }))?.pauseRequestedAt), abortController)

  let upstream: Response
  try {
    const provider = await getTextProvider(reserved.model.provider.key)
    upstream = await provider.streamText(
      reserved.model.providerModelId,
      messages,
      combinedSignal,
      reserved.maxOutputTokens,
    )
    if (!upstream.ok) {
      pauseWatcher.stop()
      const { getProviderErrorCode } = await import('@/lib/providers/errors')
      const code = await getProviderErrorCode(upstream, reserved.model.provider.key as TextProviderKey)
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
      const explanation = providerErrorMessage(code)
      return jsonError(explanation === code ? `Provider request failed (${code}).` : explanation, 502, { conversationId: reserved.conversationId, userMessageId: reserved.userMessageId })
    }
  } catch {
    pauseWatcher.stop()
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
    const paused = abortController.signal.reason instanceof Error && abortController.signal.reason.message === PAUSED_ERROR
    return jsonError(paused ? 'Generation paused. Your request is saved; select Resume to try again.' : 'The provider request could not be started.', paused ? 409 : 502, { paused, conversationId: reserved.conversationId, userMessageId: reserved.userMessageId })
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
      let content = ''
      let contentBytes = 0
      let providerUsage: { inputTokens: number; outputTokens: number; cachedInputTokens?: number; reasoningTokens?: number } | undefined
      let failedCode = ''
      let streamFailure: unknown
      let partialSaved = false
      let partialMessageId: string | undefined
      try {
        const consumed = await consumeProviderEventStream(reserved.model.provider.key as TextProviderKey, upstream, (event) => {
          if (event.type === 'delta') {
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
        }, reserved.model.providerModelId)
      } catch (error) {
        streamFailure = error
      }
      pauseWatcher.stop()

      if (!streamFailure && combinedSignal.aborted) streamFailure = new Error('CLIENT_CANCELLED')
      if (!streamFailure && failedCode) streamFailure = new Error(failedCode)
      if (!streamFailure && !content.trim()) streamFailure = new Error('PROVIDER_EMPTY_RESPONSE')

      const accounting = resolveChatUsage(promptText, content, providerUsage)
      if (accounting.estimated) accounting.inputTokens += BigInt(reserved.mediaTokens)
      const { inputTokens, outputTokens } = accounting
      const cost = calculateProviderCost(reserved.model, providerUsage)

      if (streamFailure) {
        abortController.abort()
        try {
          await db.$transaction(async (tx) => {
            await tx.$queryRaw`SELECT id FROM users WHERE id = ${user.id} FOR UPDATE`
            await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${user.id}, 0))::text`
            if (content) {
              const partial = await tx.message.create({
                data: { conversationId: reserved.conversationId, role: 'ASSISTANT', content, modelId: reserved.model.id, isComplete: false },
                select: { id: true },
              })
              partialMessageId = partial.id
            }
            await tx.usageReservation.deleteMany({ where: { requestId: parsed.data.requestId, userId: user.id } })
            await tx.usageRecord.create({
              data: {
                requestId: parsed.data.requestId,
                userId: user.id,
                modelId: reserved.model.id,
                providerKey: reserved.model.provider.key,
                providerModelId: reserved.model.providerModelId,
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
            modelId: reserved.model.id,
            providerKey: reserved.model.provider.key,
            providerModelId: reserved.model.providerModelId,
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
              modelId: reserved.model.id,
              isComplete: true,
            },
          })
          await tx.usageReservation.deleteMany({ where: { requestId: parsed.data.requestId, userId: user.id } })
          await tx.usageRecord.create({
            data: {
              requestId: parsed.data.requestId,
              userId: user.id,
              modelId: reserved.model.id,
              providerKey: reserved.model.provider.key,
              providerModelId: reserved.model.providerModelId,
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
          modelId: reserved.model.id,
          providerKey: reserved.model.provider.key,
          providerModelId: reserved.model.providerModelId,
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

