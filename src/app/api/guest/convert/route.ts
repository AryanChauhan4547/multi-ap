import { cookies } from 'next/headers'
import { getCurrentUser } from '@/lib/current-user'
import { getPrisma } from '@/lib/prisma'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { getClientAddress, consumeRateLimit } from '@/lib/rate-limit'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { convertGuestHistory } from '@/lib/guest-conversion'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } })
export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user) return json({ error: 'Sign in to a verified account before importing guest history.' }, 401)
  if (!isTrustedSameOrigin(request)) return json({ error: 'Request origin rejected.' }, 403)
  const identity = getClientAddress(request.headers), secret = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET
  if (!identity || !secret || secret.length < 32) return json({ error: 'Guest conversion is unavailable.' }, 503)
  const token = (await cookies()).get(process.env.NODE_ENV === 'production' && !process.env.NEXTAUTH_URL?.startsWith('http://') ? '__Host-omniai-guest' : 'omniai-guest')?.value
  if (!token) return json({ error: 'The original guest session cookie is required.' }, 401)
  try {
    const rl = (await consumeRateLimit('guest-conversion', user.id, 20, 3600)) as { status: string } | boolean
    if ((typeof rl === 'boolean' ? !rl : rl.status !== 'ok')) {
      return json({ error: (typeof rl === 'boolean' ? !rl : rl.status === 'limited') ? 'Guest import limit reached.' : 'Guest conversion is unavailable.' }, (typeof rl === 'boolean' ? !rl : rl.status === 'limited') ? 429 : 503)
    }
    const body = await readBoundedJsonRequest(request, 128)
    if (!body.ok || typeof body.value !== 'object' || body.value === null || Array.isArray(body.value) || Object.keys(body.value).length) return json({ error: 'Send an empty import request. Session and account are selected by the server.' }, body.ok ? 400 : body.reason === 'too_large' ? 413 : 400)
    return json(await convertGuestHistory(getPrisma(), { token, identity, secret, userId: user.id }))
  } catch (error) {
    const code = error instanceof Error ? error.message : ''
    if (code === 'GUEST_SESSION_INVALID') return json({ error: 'The guest session expired, was blocked, or belongs to another account.' }, 401)
    if (code === 'GUEST_ACCOUNT_UNAVAILABLE') return json({ error: 'An active verified account is required.' }, 401)
    if (code === 'GUEST_GENERATION_ACTIVE') return json({ error: 'Wait for guest generation to finish before importing.' }, 409)
    if (code === 'GUEST_NOTHING_TO_IMPORT') return json({ error: 'No eligible temporary messages are available to import.' }, 409)
    return json({ error: 'Guest history could not be imported.' }, 503)
  }
}
