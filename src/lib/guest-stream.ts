import 'server-only'
import type { PrismaClient } from '@/generated/prisma/client'
import { prepareGuestTurn } from '@/lib/guest-generation'
import { finishGuestRequest } from '@/lib/guest-reservations'
import { getTextProvider } from '@/lib/providers'
import { consumeProviderEventStream } from '@/lib/providers/sse'
import { getProviderErrorCode } from '@/lib/providers/errors'
import { supportsTextStreaming } from '@/lib/model-capabilities'
import { isAllowedChatModel, requiresTrainingConsent } from '@/lib/flagship-models'
import { estimateProviderTokenCost } from '@/lib/provider-cost'
import { buildRuntimeDateContext } from '@/lib/date-context'
import { classifyChatRequest, formatLiveSourcesPrompt, retrieveLiveWebContext } from '@/lib/live-search-router'
import type { ProviderUsage, TextProviderKey } from '@/lib/providers/types'

const MAX_CONTEXT_TOKENS = 4096

/** Fetch recent guest messages for context, bounded by token budget. */
async function fetchGuestContext(db: PrismaClient, sessionId: string, tokenBudget: number) {
  const recent = await db.guestRequest.findMany({
    where: { sessionId, prompt: { not: null }, responseText: { not: null }, success: true },
    orderBy: { createdAt: 'desc' },
    take: 20,
    select: { prompt: true, responseText: true, inputTokens: true, outputTokens: true },
  })
  const messages: Array<{ role: 'user' | 'assistant'; content: string; tokens: number }> = []
  let used = 0
  for (const turn of recent.reverse()) {
    const promptTokens = turn.inputTokens ?? Buffer.byteLength(turn.prompt!, 'utf8') + 8
    const responseTokens = turn.outputTokens ?? Buffer.byteLength(turn.responseText!, 'utf8') + 8
    const turnTokens = promptTokens + responseTokens
    if (used + turnTokens > tokenBudget) break
    messages.push({ role: 'user', content: turn.prompt!, tokens: promptTokens })
    messages.push({ role: 'assistant', content: turn.responseText!, tokens: responseTokens })
    used += turnTokens
  }
  return { messages, contextTokens: used }
}

/** No client history, prices, roles or token counters enter this provider request. */
export async function streamGuestTurn(db: PrismaClient, identity: { token: string; identity: string; secret: string }, body: unknown, signal?: AbortSignal) {
  const reserved = await prepareGuestTurn(db, identity, body)
  const abort = new AbortController()
  const combined = signal ? AbortSignal.any([signal, abort.signal, AbortSignal.timeout(240_000)]) : AbortSignal.any([abort.signal, AbortSignal.timeout(240_000)])
  let response: Response
  let promptTokens = reserved.inputTokens
  try {
    if (!isAllowedChatModel(reserved.providerKey, reserved.providerModelId) || requiresTrainingConsent(reserved.providerKey, reserved.providerModelId) || !supportsTextStreaming(reserved.capabilities)) throw new Error('GUEST_MODEL_UNAVAILABLE')
    const adapter = await getTextProvider(reserved.providerKey)
    // Fetch bounded context for this session from server-side history only.
    const { messages: contextMessages, contextTokens } = await fetchGuestContext(db, reserved.sessionId, MAX_CONTEXT_TOKENS)
    promptTokens = reserved.inputTokens + contextTokens
    const dateSystem = { role: 'system' as const, content: buildRuntimeDateContext() }
    const behaviorSystem = {
      role: 'system' as const,
      content: [
        '[Assistant Behavior]',
        '- For casual greetings (e.g., "hi", "hii", "hello", "namaste", "kaise ho", "kya haal hai"), reply naturally and concisely in the user’s language; never treat greetings as acronyms or research topics.',
        '- Give direct, clear answers without unnecessary disclaimers or raw chain-of-thought leakage.',
      ].join('\n'),
    }
    const routeKind = classifyChatRequest(reserved.prompt)
    const systemPrefix: Array<{ role: 'system'; content: string }> = [dateSystem, behaviorSystem]
    if (routeKind === 'live_search') {
      try {
        const live = await retrieveLiveWebContext(reserved.prompt, combined)
        if (live.sources.length > 0) {
          systemPrefix.push({ role: 'system', content: formatLiveSourcesPrompt(live.sources, live.retrievedAt) })
        }
      } catch {
        // Proceed with verified date context and honest uncertainty if live search times out
      }
    }
    // Ensure context + current prompt fit within the model's context window
    if (promptTokens > reserved.maxOutputTokens + 500) {
      // Context too large; reserve full capacity for current turn
      response = await adapter.streamText(reserved.providerModelId, [...systemPrefix, { role: 'user', content: reserved.prompt }], combined, reserved.maxOutputTokens)
    } else {
      const allMessages = [...systemPrefix, ...contextMessages, { role: 'user' as const, content: reserved.prompt }]
      response = await adapter.streamText(reserved.providerModelId, allMessages, combined, reserved.maxOutputTokens)
    }
    if (!response.ok) {
      // Parse only a normalized code; never relay an upstream response body.
      await getProviderErrorCode(response, reserved.providerKey as TextProviderKey)
      throw new Error('GUEST_PROVIDER_UNAVAILABLE')
    }
  } catch {
    abort.abort()
    // Retain the entire cost reservation even if startup failed: billing is uncertain.
    await finishGuestRequest(db, reserved.id, reserved.sessionId, null, { responseText: '', success: false, errorCode: 'GUEST_PROVIDER_UNAVAILABLE', inputTokens: reserved.inputTokens, outputTokens: 0, tokenCountsEstimated: true })
    throw new Error(combined.aborted && signal?.aborted ? 'GUEST_CANCELED' : 'GUEST_PROVIDER_UNAVAILABLE')
  }
  const encoder = new TextEncoder()
  let closed = false
  const stream = new ReadableStream({
    async start(controller) {
      let bytes = 0, textReceived = false, responseText = ''
      let usage: ProviderUsage | undefined
      function send(event: unknown) { if (!closed) controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`)) }
      try {
        const result = await consumeProviderEventStream(reserved.providerKey as TextProviderKey, response, (event) => {
          if (combined.aborted) throw new Error('GUEST_CANCELED')
          if (event.type === 'completed') usage = event.usage
          if (event.type !== 'delta') return
          bytes += encoder.encode(event.text).byteLength
          // Independent memory/transport limit, in addition to the upstream token cap.
          if (bytes > reserved.maxOutputTokens * 16) { abort.abort(); throw new Error('GUEST_OUTPUT_LIMIT') }
          textReceived ||= Boolean(event.text.trim())
          responseText += event.text
          send({ type: 'delta', text: event.text })
        })
        usage = result.usage ?? usage
        if (combined.aborted) throw new Error('GUEST_CANCELED')
        if (!textReceived) throw new Error('GUEST_EMPTY_RESPONSE')
        if (usage && (usage.inputTokens > promptTokens + 512 || usage.outputTokens > reserved.maxOutputTokens)) throw new Error('GUEST_PROVIDER_LIMIT_EXCEEDED')
        const actualCost = usage?.providerCostUsd ?? (usage ? estimateProviderTokenCost(usage.inputTokens, usage.outputTokens, reserved.inputPricePerMTok, reserved.outputPricePerMTok) : null)
        const settled = await finishGuestRequest(db, reserved.id, reserved.sessionId, actualCost, { responseText, success: true, inputTokens: usage?.inputTokens ?? reserved.inputTokens, outputTokens: usage?.outputTokens ?? reserved.maxOutputTokens, tokenCountsEstimated: !usage })
        if (settled.count !== 1) throw new Error('GUEST_SETTLEMENT_UNAVAILABLE')
        send({ type: 'done', usage: usage ? { inputTokens: usage.inputTokens, outputTokens: usage.outputTokens, estimated: false } : { estimated: true } })
      } catch (error) {
        abort.abort()
        // If completion or usage is uncertain, keep the full reserved amount. If
        // a provider reported an overrun, account for it even on failed output.
        const reported = usage?.providerCostUsd ?? (usage ? estimateProviderTokenCost(usage.inputTokens, usage.outputTokens, reserved.inputPricePerMTok, reserved.outputPricePerMTok) : null)
        const code = signal?.aborted || closed ? 'GUEST_CANCELED' : error instanceof Error && ['GUEST_OUTPUT_LIMIT', 'GUEST_EMPTY_RESPONSE', 'GUEST_PROVIDER_LIMIT_EXCEEDED', 'GUEST_SETTLEMENT_UNAVAILABLE'].includes(error.message) ? error.message : 'GUEST_RESPONSE_INCOMPLETE'
        try { await finishGuestRequest(db, reserved.id, reserved.sessionId, reported, { responseText, success: false, errorCode: code, inputTokens: usage?.inputTokens ?? reserved.inputTokens, outputTokens: usage?.outputTokens ?? reserved.maxOutputTokens, tokenCountsEstimated: !usage }) }
        catch { /* A failed settlement stays reserved and continues blocking spend/concurrency. */ }
        send({ type: 'error', error: code, partial: textReceived })
      } finally {
        abort.abort()
        if (!closed) { closed = true; controller.close() }
      }
    },
    cancel() { closed = true; abort.abort() },
  })
  return new Response(stream, { headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-store', 'x-accel-buffering': 'no' } })
}
