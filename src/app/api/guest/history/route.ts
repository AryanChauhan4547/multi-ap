import { cookies } from 'next/headers'
import { getPrisma } from '@/lib/prisma'
import { isTrustedSameOriginRead } from '@/lib/http-security'
import { getClientAddress, consumeRateLimit } from '@/lib/rate-limit'
import { readGuestHistory } from '@/lib/guest-history'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } })
export async function GET(request: Request) {
  if (!isTrustedSameOriginRead(request)) return json({ error: 'Request origin rejected.' }, 403)
  const identity = getClientAddress(request.headers), secret = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET
  if (!identity || !secret || secret.length < 32) return json({ error: 'Guest access is unavailable.' }, 503)
  const token = (await cookies()).get(process.env.NODE_ENV === 'production' ? '__Host-omniai-guest' : 'omniai-guest')?.value
  if (!token) return json({ error: 'Start a guest session to view temporary history.' }, 401)
  try {
    if (!await consumeRateLimit('guest-history', identity, 60, 60)) return json({ error: 'Guest history request limit reached.' }, 429)
    return json(await readGuestHistory(getPrisma(), { token, identity, secret }))
  } catch (error) {
    return json({ error: error instanceof Error && error.message === 'GUEST_SESSION_INVALID' ? 'Guest session expired or unavailable.' : 'Guest history is unavailable.' }, error instanceof Error && error.message === 'GUEST_SESSION_INVALID' ? 401 : 503)
  }
}
