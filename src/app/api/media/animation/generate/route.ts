import { LOCAL_MOTION_SIZES } from '@/lib/local-motion-options'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/current-user'
import { hasPlatformAccess, isOwnerAccount, hasAnimationEntitlement, isAnimationModelEntitled } from '@/lib/access-control'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { consumeRateLimit, isRateLimitAllowed } from '@/lib/rate-limit'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { getPrisma } from '@/lib/prisma'
import { isImageProviderConfigured } from '@/lib/image-providers'
import { animationProviders } from '@/lib/media-providers/animation-generation'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const generateSchema = z.object({
  prompt: z.string().trim().min(1).max(4000),
  modelId: z.string().optional(),
  duration: z.number().int().min(3).max(60).optional(),
  fps: z.enum(['24', '30', '60']).optional(),
  resolution: z.enum(['720p', '1080p', '4k']).optional(),
  style: z.enum(['photorealistic', 'anime', '3d', '2d', 'motion-graphics', 'cinematic']).optional(),
  aspectRatio: z.enum(['16:9', '9:16', '1:1', '4:3', '21:9']).optional(),
  localSize: z.enum(LOCAL_MOTION_SIZES).optional(),
  seed: z.number().int().min(0).max(2147483647).optional(),
  n: z.number().int().min(1).max(4).optional(),
}).strict()

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status })
}

function eventData(controller: ReadableStreamDefaultController<Uint8Array>, payload: unknown) {
  controller.enqueue(new TextEncoder().encode(`data: ${JSON.stringify(payload)}\n\n`))
}

export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user) return jsonError('Authentication required.', 401)
  if (!hasPlatformAccess(user)) return jsonError('An active subscription or trial is required.', 402)
  if (!isTrustedSameOrigin(request)) return jsonError('Request origin rejected.', 403)

  const rateStatus = isRateLimitAllowed(await consumeRateLimit('animation-generate', user.id, 10, 3600))
  if (rateStatus === 'limited') return jsonError('Animation generation limit reached. Try again later.', 429)
  if (rateStatus === 'unavailable') return jsonError('Rate limiting is temporarily unavailable.', 503)

  const body = await readBoundedJsonRequest(request, 8000)
  if (!body.ok) return jsonError('Invalid request body.', 400)

  const parsed = generateSchema.safeParse(body.value)
  if (!parsed.success) return jsonError('Provide a valid prompt.', 400)

  const db = getPrisma()
  let model = parsed.data.modelId ? await db.aIModel.findFirst({
    where: {
      id: parsed.data.modelId,
      capabilities: { path: ['animationGeneration'], equals: true },
      status: 'OPERATIONAL',
      provider: { status: 'OPERATIONAL' }
    },
    include: { provider: { select: { key: true, name: true, costCurrency: true } } },
  }) : null

  if (parsed.data.modelId && !model) return jsonError('The selected animation model is unavailable. Choose another model.', 409)

  if (!model) {
    model = await db.aIModel.findFirst({
      where: {
        status: 'OPERATIONAL',
        provider: { status: 'OPERATIONAL' },
        capabilities: { path: ['animationGeneration'], equals: true },
      },
      orderBy: { id: 'asc' },
      include: { provider: { select: { key: true, name: true, costCurrency: true } } },
    })
  }

  if (!model || !(await isImageProviderConfigured(model.provider.key))) {
    return jsonError('No operational animation model available. Configure an animation provider in admin settings.', 503)
  }

  if (!isOwnerAccount(user)) {
    const entitlements = user.subscriptions[0]?.plan.featureEntitlements
    if (!hasAnimationEntitlement(entitlements) || !isAnimationModelEntitled(entitlements, `${model.provider.key}:${model.providerModelId}`)) {
      return jsonError('Your plan does not include this animation model.', 403)
    }
  }

  const providerKey = model.provider.key
  const provider = animationProviders.find(p => p.key === providerKey)

  if (!provider) {
    return jsonError(`Animation provider ${providerKey} not implemented.`, 501)
  }

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        eventData(controller, { type: 'phase', message: 'Initializing animation generation...', progress: 0 })

        eventData(controller, { type: 'phase', message: 'Generating animation...', progress: 0.3 })

        const result = await provider.generateAnimation({
          prompt: parsed.data.prompt,
          modelId: model.providerModelId,
          duration: parsed.data.duration,
          fps: parsed.data.fps ? Number(parsed.data.fps) as 24 | 30 | 60 : undefined,
          resolution: parsed.data.resolution,
          style: parsed.data.style,
          aspectRatio: parsed.data.aspectRatio,
          seed: parsed.data.seed,
          localSize: parsed.data.localSize,
          n: parsed.data.n,
        }, request.signal)

        if (!result.urls.length) throw new Error('Provider returned no animation. Try again or select another model.')

        eventData(controller, { type: 'phase', message: 'Finalizing...', progress: 0.9 })

        eventData(controller, {
          type: 'complete',
          urls: result.urls,
          revisedPrompt: result.revisedPrompt,
          metadata: result.metadata,
          model: model.displayName,
          provider: model.provider.name,
        })
      } catch (error) {
        eventData(controller, { type: 'error', message: error instanceof Error ? error.message : 'Animation generation failed.' })
      } finally {
        controller.close()
      }
    },
  })

  return new Response(stream, {
    headers: {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache, no-transform',
      connection: 'keep-alive',
      'x-accel-buffering': 'no',
    },
  })
}