import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { getPrisma } from '@/lib/prisma'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { getClientAddress, consumeRateLimit } from '@/lib/rate-limit'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { guestImageGenerationInputSchema } from '@/lib/guest-image-generation-input'
import { findGuestSession, readGuestPolicy } from '@/lib/guest-sessions'
import { prepareGuestImageTurn } from '@/lib/guest-image-generation'
import { getImageProvider, isImageProviderConfigured } from '@/lib/image-providers'
import { finishGuestRequest } from '@/lib/guest-reservations'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
const json = (error: string, status: number) => NextResponse.json({ error }, { status, headers: { 'cache-control': 'no-store' } })

export async function POST(request: Request) {
  if (!isTrustedSameOrigin(request)) return json('Request origin rejected.', 403)
  const identity = getClientAddress(request.headers)
  const secret = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET
  if (!identity || !secret || secret.length < 32) return json('Guest access is unavailable.', 503)
  const token = (await cookies()).get(process.env.NODE_ENV === 'production' && !process.env.NEXTAUTH_URL?.startsWith('http://') ? '__Host-omniai-guest' : 'omniai-guest')?.value
  if (!token) return json('Start a guest session before generating images.', 401)

  const db = getPrisma()
  const session = await findGuestSession(db, token, identity, secret)
  if (!session) return json('Guest session expired or unavailable.', 401)

  try {
    const rl = (await consumeRateLimit('guest-image', identity, 5, 3600)) as { status: string } | boolean
    if ((typeof rl === 'boolean' ? !rl : rl.status !== 'ok')) {
      return json((typeof rl === 'boolean' ? !rl : rl.status === 'limited') ? 'Guest image rate limit reached.' : 'Guest image generation is unavailable.', (typeof rl === 'boolean' ? !rl : rl.status === 'limited') ? 429 : 503)
    }
    const body = await readBoundedJsonRequest(request, 16_000)
    if (!body.ok) return json('Invalid image generation request.', body.reason === 'too_large' ? 413 : 400)

    const policy = await readGuestPolicy(db)
    const reserved = await prepareGuestImageTurn(db, { token, identity, secret }, body.value)

    if (!policy.imageModelIds.includes(reserved.modelId) || policy.imageRequestsPerSession <= 0) {
      return json('Image generation is not enabled for guests.', 403)
    }

    if (!(await isImageProviderConfigured(reserved.providerKey))) {
      throw new Error('GUEST_PROVIDER_UNAVAILABLE')
    }

    const adapter = await getImageProvider(reserved.providerKey)
    const result = await adapter.generateImage({
      prompt: reserved.prompt,
      modelId: reserved.providerModelId,
    })

    await finishGuestRequest(db, reserved.id, reserved.sessionId, '0.02', {
      responseText: JSON.stringify(result.urls),
      success: true,
      inputTokens: reserved.inputTokens,
      outputTokens: 0,
      tokenCountsEstimated: true,
    })

    return NextResponse.json({ images: result.urls })
  } catch (error) {
    return json(error instanceof Error ? error.message : 'Guest image generation is unavailable.', 503)
  }
}
