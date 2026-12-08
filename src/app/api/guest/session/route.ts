import { NextResponse } from 'next/server'
import { getPrisma } from '@/lib/prisma'
import { createLimitedGuestSession, findGuestSession } from '@/lib/guest-sessions'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { getClientAddress, consumeRateLimit } from '@/lib/rate-limit'
import { cookies } from 'next/headers'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'cache-control': 'no-store' } })

export async function POST(request: Request) {
  if (!isTrustedSameOrigin(request)) return json({ error: 'Request origin rejected.' }, 403)
  const identity = getClientAddress(request.headers)
  const secret = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET
  if (!identity || !secret || secret.length < 32) return json({ error: 'Guest access is unavailable.' }, 503)
  try {
    const rl = (await consumeRateLimit('guest-session-issuance', identity, 20, 3600)) as { status: string } | boolean
    if ((typeof rl === 'boolean' ? !rl : rl.status !== 'ok')) {
      return json({ error: (typeof rl === 'boolean' ? !rl : rl.status === 'limited') ? 'Guest session request limit reached.' : 'Guest access is unavailable.' }, (typeof rl === 'boolean' ? !rl : rl.status === 'limited') ? 429 : 503)
    }
    const secure = process.env.NODE_ENV === 'production' && !process.env.NEXTAUTH_URL?.startsWith('http://')
    const name = secure ? '__Host-omniai-guest' : 'omniai-guest'
    const token = (await cookies()).get(name)?.value
    const db = getPrisma()
    if (token && await findGuestSession(db, token, identity, secret)) return json({ sessionActive: true, generationAvailable: true })
    const session = await createLimitedGuestSession(db, identity, secret)
    const response = json({ sessionActive: true, generationAvailable: true })
    response.cookies.set(name, session.token, { httpOnly: true, secure, sameSite: 'strict', path: '/', expires: session.expiresAt })
    return response
  } catch (error) {
    if (error instanceof Error && error.message === 'GUEST_SESSION_LIMIT') return json({ error: 'Guest session limit reached.' }, 429)
    return json({ error: 'Guest access is unavailable.' }, 503)
  }
}
