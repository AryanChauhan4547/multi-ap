import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { getPrisma } from '@/lib/prisma'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { getClientAddress, consumeRateLimit } from '@/lib/rate-limit'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { guestImageGenerationInputSchema } from '@/lib/guest-image-generation-input'
import { findGuestSession, readGuestPolicy } from '@/lib/guest-sessions'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
const json = (error: string, status: number) => NextResponse.json({ error }, { status, headers: { 'cache-control': 'no-store' } })

export async function POST(request: Request) {
  if (!isTrustedSameOrigin(request)) return json('Request origin rejected.', 403)
  const identity = getClientAddress(request.headers)
  const secret = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET
  if (!identity || !secret || secret.length < 32) return json('Guest access is unavailable.', 503)
  const token = (await cookies()).get(process.env.NODE_ENV === 'production' ? '__Host-omniai-guest' : 'omniai-guest')?.value
  if (!token) return json('Start a guest session before generating images.', 401)
  try {
    if (!(await consumeRateLimit('guest-image', identity, 5, 3600))) return json('Guest image rate limit reached.', 429)
    const body = await readBoundedJsonRequest(request, 16_000)
    if (!body.ok) return json('Invalid image generation request.', body.reason === 'too_large' ? 413 : 400)
    const parsed = guestImageGenerationInputSchema.safeParse(body.value)
    if (!parsed.success) return json('Provide a prompt, model ID, and request ID.', 400)
    const db = getPrisma()
    if (!await findGuestSession(db, token, identity, secret)) return json('Guest session expired or unavailable.', 401)
    const policy = await readGuestPolicy(db)
    if (!policy.imageModelIds.includes(parsed.data.modelId) || policy.imageRequestsPerSession <= 0) {
      return json('Image generation is not enabled for guests.', 403)
    }
    // Guest image generation is securely stubbed as unavailable on open-weight text-only gateways without billing keys.
    return json('Guest image generation is currently unconfigured or requires an authenticated account.', 503)
  } catch {
    return json('Guest image generation is unavailable.', 503)
  }
}
