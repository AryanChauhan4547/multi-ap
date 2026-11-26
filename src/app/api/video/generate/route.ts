import { LOCAL_MOTION_SIZES } from '@/lib/local-motion-options'
import { randomUUID } from 'node:crypto'
import { isPlatformBillingExempt } from '@/lib/access-control'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/current-user'
import { hasPlatformAccess, isOwnerAccount, hasFeatureEntitlement, isModelEntitled } from '@/lib/access-control'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { getPrisma } from '@/lib/prisma'
import { consumeRateLimit } from '@/lib/rate-limit'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { getImageProvider, isImageProviderConfigured, IMAGE_PROVIDER_KEYS, type ImageProviderKey, type VideoGenerationResult } from '@/lib/image-providers'


export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const generateSchema = z.object({
  prompt: z.string().trim().min(1).max(8000),
  modelId: z.string().min(1).max(128).optional(),
  size: z.enum(['256x256', '512x512', '1024x1024', '1792x1024', '1024x1792']).optional(),
  quality: z.enum(['standard', 'hd']).optional(),
  style: z.enum(['vivid', 'natural']).optional(),
  n: z.number().int().min(1).max(4).optional(),
  localSize: z.enum(LOCAL_MOTION_SIZES).optional(),
  seed: z.number().int().min(0).max(2147483647).optional(),
  // Video-specific parameters
  duration: z.number().int().min(1).max(60).optional(),
  fps: z.number().int().min(1).max(30).optional(),
  format: z.enum(['mp4', 'webm', 'mov']).optional(),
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

  const rateLimitResult = await consumeRateLimit('video-generate', user.id, 10, 3600)
  if (rateLimitResult.status === 'limited') return jsonError('Video generation limit reached. Try again later.', 429)
  if (rateLimitResult.status === 'unavailable') return jsonError('Rate limiting is temporarily unavailable.', 503)

  const body = await readBoundedJsonRequest(request, 16_000)
  if (!body.ok) return jsonError('Invalid request body.', 400)

  const parsed = generateSchema.safeParse(body.value)
  if (!parsed.success) return jsonError('Provide a valid prompt.', 400)

  const db = getPrisma()
  let model = parsed.data.modelId ? await db.aIModel.findFirst({
    where: {
      id: parsed.data.modelId, capabilities: { path: ['videoGeneration'], equals: true },
      status: 'OPERATIONAL',
      provider: { key: { in: [...IMAGE_PROVIDER_KEYS] }, status: 'OPERATIONAL' }
    },
    include: { provider: { select: { key: true, name: true, costCurrency: true } } },
  }) : null

  if (parsed.data.modelId && !model) return jsonError('The selected video model is unavailable. Choose another model.', 409)

  if (!model) {
    model = await db.aIModel.findFirst({
      where: {
        status: 'OPERATIONAL',
        provider: { key: { in: [...IMAGE_PROVIDER_KEYS] }, status: 'OPERATIONAL' },
        capabilities: {
          path: ['videoGeneration'],
          equals: true,
        },
      },
      orderBy: { id: 'asc' },
      include: { provider: { select: { key: true, name: true, costCurrency: true } } },
    })
  }

  if (!model || !(await isImageProviderConfigured(model.provider.key))) {
    return jsonError('No operational video model available. Configure a video provider in admin settings.', 503)
  }

  if (!isOwnerAccount(user)) {
    const entitlements = user.subscriptions[0]?.plan.featureEntitlements
    if (!hasFeatureEntitlement(entitlements, 'video') || !isModelEntitled(entitlements, `${model.provider.key}:${model.providerModelId}`)) {
      return jsonError('Your plan does not include this video model.', 403)
    }
  }

  const providerKey = model.provider.key

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let dispatchedAt: number | undefined
      let success = false
      try {
        eventData(controller, { type: 'phase', message: 'Initializing video generation...', progress: 0 })

        const provider = await getImageProvider(providerKey as ImageProviderKey)

        // Check if provider supports video generation
        if (!provider?.generateVideo) {
          throw new Error('Selected provider does not support video generation')
        }

        eventData(controller, { type: 'phase', message: 'Generating video...', progress: 0.3 })

        dispatchedAt = Date.now()
        const result: VideoGenerationResult = await provider.generateVideo({
          prompt: parsed.data.prompt,
          modelId: model.providerModelId,
          size: parsed.data.size,
          quality: parsed.data.quality,
          style: parsed.data.style,
          n: parsed.data.n,
          seed: parsed.data.seed,
          duration: parsed.data.duration,
          fps: parsed.data.fps,
          format: parsed.data.format,
        }, request.signal)

        if (!result.urls.length) throw new Error('Provider returned no media. Try again or select another model.')
        success = true

        eventData(controller, { type: 'phase', message: 'Finalizing...', progress: 0.9 })

        eventData(controller, {
          type: 'complete',
          videos: result.urls.map((url, idx) => ({
            url,
            revisedPrompt: result.revisedPrompts?.[idx],
            metadata: result.metadata,
          })),
          model: model.displayName,
          provider: model.provider.name,
        })
      } catch (error) {
        eventData(controller, { type: 'error', message: error instanceof Error ? error.message : 'Video generation failed.' })
      } finally {
        if (dispatchedAt !== undefined) {
          await getPrisma().usageRecord.create({
            data: {
              requestId: `video:${randomUUID()}`,
              userId: user.id,
              modelId: model.id,
              providerKey,
              providerModelId: model.providerModelId,
              platformBillingExempt: isPlatformBillingExempt(user),
              latencyMs: Date.now() - dispatchedAt,
              success,
            },
            select: { id: true },
          }).catch(() => console.error('Could not record video generation usage'))
        }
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