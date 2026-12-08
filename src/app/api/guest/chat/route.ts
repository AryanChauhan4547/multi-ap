import { cookies } from 'next/headers'
import { getPrisma } from '@/lib/prisma'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { getClientAddress, consumeRateLimit } from '@/lib/rate-limit'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { guestGenerationInputSchema } from '@/lib/guest-generation-input'
import { streamGuestTurn } from '@/lib/guest-stream'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
const json = (error: string, status: number) => Response.json({ error }, { status, headers: { 'cache-control': 'no-store' } })

export async function POST(request: Request) {
  if (!isTrustedSameOrigin(request)) return json('Request origin rejected.', 403)
  const identity = getClientAddress(request.headers)
  const secret = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET
  if (!identity || !secret || secret.length < 32) return json('Guest access is unavailable.', 503)
  const token = (await cookies()).get(process.env.NODE_ENV === 'production' && !process.env.NEXTAUTH_URL?.startsWith('http://') ? '__Host-omniai-guest' : 'omniai-guest')?.value
  if (!token) return json('Start a guest session before sending a message.', 401)
  try {
    const rl = await consumeRateLimit('guest-chat', identity, 10, 60)
    const rateStatus = typeof rl === 'boolean' ? (rl ? 'ok' : 'limited') : rl.status
    if (rateStatus === 'limited') return json('Guest request rate limit reached.', 429)
    if (rateStatus === 'unavailable') return json('Rate limiting is temporarily unavailable.', 503)
    const body = await readBoundedJsonRequest(request, 48_000)
    if (!body.ok) return json('Invalid guest message.', body.reason === 'too_large' ? 413 : 400)
    const parsed = guestGenerationInputSchema.safeParse(body.value)
    if (!parsed.success) return json('Provide a bounded message, model, and request ID.', 400)
    return await streamGuestTurn(getPrisma(), { token, identity, secret }, parsed.data, request.signal)
  } catch (error) {
    const code = error instanceof Error ? error.message : ''
    if (code === 'GUEST_SESSION_INVALID') return json('Guest session expired or unavailable.', 401)
    if (code === 'GUEST_INPUT_LIMIT') return json('Message exceeds the guest input allowance.', 400)
    if (code === 'GUEST_MODEL_DENIED') return json('This model is not enabled for guests.', 403)
    if (['GUEST_REQUEST_LIMIT', 'GUEST_NETWORK_LIMIT', 'GUEST_CONCURRENCY_LIMIT', 'GUEST_SPEND_LIMIT'].includes(code)) return json('Guest usage allowance reached. Try later or sign in.', 429)
    if (code === 'GUEST_PROVIDER_UNAVAILABLE') return json('The guest model could not serve this request. Your usage reservation is retained.', 502)
    // Duplicate IDs cannot invoke a provider again. Do not reveal the existing session.
    if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002') return json('This request ID has already been used.', 409)
    return json('Guest generation is unavailable.', 503)
  }
}
