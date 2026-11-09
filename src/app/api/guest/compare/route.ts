import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { getPrisma } from '@/lib/prisma'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { getClientAddress, consumeRateLimit } from '@/lib/rate-limit'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { getTextProvider } from '@/lib/providers'
import { consumeProviderEventStream } from '@/lib/providers/sse'
import { getProviderErrorCode } from '@/lib/providers/errors'
import { isAllowedChatModel, requiresTrainingConsent } from '@/lib/flagship-models'
import { supportsTextStreaming } from '@/lib/model-capabilities'
import { estimateProviderTokenCost } from '@/lib/provider-cost'
import type { ProviderUsage, TextProviderKey } from '@/lib/providers/types'
import { guestComparisonInputSchema } from '@/lib/guest-comparison-input'
import { prepareGuestComparison } from '@/lib/guest-comparison'
import { finishGuestRequest } from '@/lib/guest-reservations'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
const json = (error: string, status: number) => NextResponse.json({ error }, { status, headers: { 'cache-control': 'no-store' } })

export async function POST(request: Request) {
  if (!isTrustedSameOrigin(request)) return json('Request origin rejected.', 403)
  const identity = getClientAddress(request.headers)
  const secret = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET
  if (!identity || !secret || secret.length < 32) return json('Guest access is unavailable.', 503)
  const token = (await cookies()).get(process.env.NODE_ENV === 'production' ? '__Host-omniai-guest' : 'omniai-guest')?.value
  if (!token) return json('Start a guest session before comparing models.', 401)
  try {
    if (!(await consumeRateLimit('guest-compare', identity, 5, 3600))) return json('Guest comparison rate limit reached.', 429)
    const body = await readBoundedJsonRequest(request, 48_000)
    if (!body.ok) return json('Invalid guest comparison request.', body.reason === 'too_large' ? 413 : 400)
    const parsed = guestComparisonInputSchema.safeParse(body.value)
    if (!parsed.success) return json('Provide models, a prompt, and a valid request ID.', 400)
    const { modelIds, prompt, requestId } = parsed.data
    const reservations = await Promise.all(modelIds.map((modelId) =>
      prepareGuestComparison(getPrisma(), { token, identity, secret }, { modelId, requestId, inputTokens: Buffer.byteLength(prompt, 'utf8') + 8, prompt })
    ))
    const encoder = new TextEncoder()
    let closed = false
    const stream = new ReadableStream({
      async start(controller) {
        const send = (event: unknown) => { if (!closed) controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`)) }
        let resultsCompleted = 0
        try {
          send({ type: 'start', total: reservations.length })
          await Promise.all(reservations.map(async (reserved) => {
            try {
              if (!isAllowedChatModel(reserved.providerKey, reserved.providerModelId) || requiresTrainingConsent(reserved.providerKey, reserved.providerModelId) || !supportsTextStreaming(reserved.capabilities)) {
                await finishGuestRequest(getPrisma(), reserved.id, reserved.sessionId, null, { responseText: '', success: false, errorCode: 'GUEST_MODEL_UNAVAILABLE', inputTokens: reserved.inputTokens, outputTokens: 0, tokenCountsEstimated: true })
                send({ type: 'error', modelId: reserved.modelId, error: 'GUEST_MODEL_UNAVAILABLE' })
                resultsCompleted++
                if (resultsCompleted === reservations.length) send({ type: 'done' })
                return
              }
              const adapter = await getTextProvider(reserved.providerKey)
              const combined = AbortSignal.any([request.signal, AbortSignal.timeout(240_000)])
              const response = await adapter.streamText(reserved.providerModelId, [{ role: 'user', content: reserved.prompt }], combined, reserved.maxOutputTokens)
              if (!response.ok) {
                await getProviderErrorCode(response, reserved.providerKey as TextProviderKey)
                throw new Error('GUEST_PROVIDER_UNAVAILABLE')
              }
              let responseText = '', bytes = 0, textReceived = false
              let usage: ProviderUsage | undefined
              const consumed = await consumeProviderEventStream(reserved.providerKey as TextProviderKey, response, (event) => {
                if (event.type === 'delta') {
                  bytes += encoder.encode(event.text).byteLength
                  if (bytes > reserved.maxOutputTokens * 16) throw new Error('GUEST_OUTPUT_LIMIT')
                  textReceived = true
                  responseText += event.text
                  send({ type: 'delta', modelId: reserved.modelId, text: event.text })
                } else if (event.type === 'completed') usage = event.usage
              })
              usage = consumed.usage ?? usage
              if (!textReceived) throw new Error('GUEST_EMPTY_RESPONSE')
              const actualCost = usage?.providerCostUsd ?? (usage ? estimateProviderTokenCost(usage.inputTokens, usage.outputTokens, reserved.inputPricePerMTok, reserved.outputPricePerMTok) : null)
              const settled = await finishGuestRequest(getPrisma(), reserved.id, reserved.sessionId, actualCost, { responseText, success: true, inputTokens: usage?.inputTokens ?? reserved.inputTokens, outputTokens: usage?.outputTokens ?? reserved.maxOutputTokens, tokenCountsEstimated: !usage })
              if (settled.count !== 1) throw new Error('GUEST_SETTLEMENT_UNAVAILABLE')
              send({ type: 'result', modelId: reserved.modelId, text: responseText, status: 'SUCCESS', usage: usage ? { inputTokens: usage.inputTokens, outputTokens: usage.outputTokens, estimated: false } : { estimated: true } })
            } catch (error) {
              const code = error instanceof Error ? error.message : 'GUEST_COMPARISON_FAILED'
              send({ type: 'error', modelId: reserved.modelId, error: code })
            } finally {
              resultsCompleted++
              if (resultsCompleted === reservations.length) send({ type: 'done' })
            }
          }))
        } catch {
          if (!closed) { closed = true; controller.close() }
          return
        }
        if (!closed) { closed = true; controller.close() }
      },
      cancel() { closed = true },
    })
    return new Response(stream, { headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-store', 'x-accel-buffering': 'no' } })
  } catch (error) {
    const code = error instanceof Error ? error.message : ''
    if (code === 'GUEST_SESSION_INVALID') return json('Guest session expired or unavailable.', 401)
    if (code === 'GUEST_MODEL_DENIED') return json('One or more models are not enabled for guests.', 403)
    if (['GUEST_REQUEST_LIMIT', 'GUEST_NETWORK_LIMIT', 'GUEST_CONCURRENCY_LIMIT', 'GUEST_SPEND_LIMIT'].includes(code)) return json('Guest usage allowance reached. Try later or sign in.', 429)
    if (code === 'GUEST_PROVIDER_UNAVAILABLE') return json('The guest model could not serve this request. Your usage reservation is retained.', 502)
    return json('Guest comparison is unavailable.', 503)
  }
}
