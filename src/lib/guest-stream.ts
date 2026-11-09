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
import type { ProviderUsage, TextProviderKey } from '@/lib/providers/types'

/** No client history, prices, roles or token counters enter this provider request. */
export async function streamGuestTurn(db: PrismaClient, identity: { token: string; identity: string; secret: string }, body: unknown, signal?: AbortSignal) {
  const reserved = await prepareGuestTurn(db, identity, body)
  const abort = new AbortController()
  const combined = signal ? AbortSignal.any([signal, abort.signal, AbortSignal.timeout(240_000)]) : AbortSignal.any([abort.signal, AbortSignal.timeout(240_000)])
  let response: Response
  try {
    if (!isAllowedChatModel(reserved.providerKey, reserved.providerModelId) || requiresTrainingConsent(reserved.providerKey, reserved.providerModelId) || !supportsTextStreaming(reserved.capabilities)) throw new Error('GUEST_MODEL_UNAVAILABLE')
    const adapter = await getTextProvider(reserved.providerKey)
    response = await adapter.streamText(reserved.providerModelId, [{ role: 'user', content: reserved.prompt }], combined, reserved.maxOutputTokens)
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
        if (usage && (usage.inputTokens > reserved.inputTokens || usage.outputTokens > reserved.maxOutputTokens)) throw new Error('GUEST_PROVIDER_LIMIT_EXCEEDED')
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
