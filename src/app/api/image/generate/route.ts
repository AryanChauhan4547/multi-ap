import { randomUUID } from 'node:crypto'
import { isPlatformBillingExempt } from '@/lib/access-control'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/current-user'
import { hasPlatformAccess, isOwnerAccount, hasFeatureEntitlement, isModelEntitled } from '@/lib/access-control'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { getPrisma } from '@/lib/prisma'
import { consumeRateLimit, isRateLimitAllowed } from '@/lib/rate-limit'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { getImageProvider, isImageProviderConfigured, IMAGE_PROVIDER_KEYS, type ImageProviderKey } from '@/lib/image-providers'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const generateSchema = z.object({
  prompt: z.string().trim().min(1).max(8000),
  modelId: z.string().min(1).max(128).optional(),
  size: z.enum(['256x256', '512x512', '1024x1024', '1792x1024', '1024x1792']).optional(),
  quality: z.enum(['standard', 'hd']).optional(),
  style: z.enum(['vivid', 'natural']).optional(),
  n: z.number().int().min(1).max(4).optional(),
  seed: z.number().int().min(0).max(2147483647).optional(),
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

  const rateStatus = isRateLimitAllowed(await consumeRateLimit('image-generate', user.id, 20, 3600))
  if (rateStatus === 'limited') return jsonError('Image generation limit reached. Try again later.', 429)
  if (rateStatus === 'unavailable') return jsonError('Rate limiting is temporarily unavailable.', 503)

  const body = await readBoundedJsonRequest(request, 16_000)
  if (!body.ok) return jsonError('Invalid request body.', 400)

  const parsed = generateSchema.safeParse(body.value)
  if (!parsed.success) return jsonError('Provide a valid prompt.', 400)

  const db = getPrisma()
  let model = parsed.data.modelId ? await db.aIModel.findFirst({
    where: { id: parsed.data.modelId, capabilities: { path: ['imageGeneration'], equals: true }, status: 'OPERATIONAL', provider: { key: { in: [...IMAGE_PROVIDER_KEYS] }, status: 'OPERATIONAL' } },
    include: { provider: { select: { key: true, name: true, costCurrency: true } } },
  }) : null

  if (parsed.data.modelId && !model) return jsonError('The selected image model is unavailable. Choose another model.', 409)

  if (!model) {
    const candidates = await db.aIModel.findMany({
      where: { capabilities: { path: ['imageGeneration'], equals: true }, status: 'OPERATIONAL', provider: { key: { in: [...IMAGE_PROVIDER_KEYS] }, status: 'OPERATIONAL' } },
      orderBy: { id: 'asc' },
      include: { provider: { select: { key: true, name: true, costCurrency: true } } },
    })
    for (const candidate of candidates) {
      if (await isImageProviderConfigured(candidate.provider.key)) {
        model = candidate
        break
      }
    }
  }

  if (!model || !(await isImageProviderConfigured(model.provider.key))) {
    return jsonError('No operational image model available. Configure an image provider in admin settings.', 503)
  }

  if (!isOwnerAccount(user)) {
    const entitlements = user.subscriptions[0]?.plan.featureEntitlements
    if (!hasFeatureEntitlement(entitlements, 'image') || !isModelEntitled(entitlements, `${model.provider.key}:${model.providerModelId}`)) {
      return jsonError('Your plan does not include this image model.', 403)
    }
  }

  const modelCaps =
    model.capabilities && typeof model.capabilities === 'object' && !Array.isArray(model.capabilities)
      ? (model.capabilities as Record<string, unknown>)
      : {}
  if (typeof modelCaps.dailyLimit === 'number' && modelCaps.dailyLimit > 0) {
    const dailyStatus = isRateLimitAllowed(
      await consumeRateLimit(
        `image-daily:${model.provider.key}:${model.providerModelId}`,
        user.id,
        modelCaps.dailyLimit,
        86_400,
      ),
    )
    if (dailyStatus === 'limited') {
      return jsonError(
        `Daily generation limit (${modelCaps.dailyLimit}/day) reached for ${model.displayName}. Try again tomorrow or select another model.`,
        429,
      )
    }
    if (dailyStatus === 'unavailable') {
      return jsonError('Rate limiting is temporarily unavailable.', 503)
    }
  }

  const providerKey = model.provider.key as ImageProviderKey

  if (providerKey === 'local-z-image') {
    const { aiRouterIntegration } = await import('@/lib/ai-router/integration')
    let execResult: any = null
    try {
      execResult = await aiRouterIntegration.executeImageJob({
        requestId: randomUUID(),
        userId: user.id,
        prompt: parsed.data.prompt,
        size: parsed.data.size ?? '1024x1024',
        quality: parsed.data.quality ?? 'standard',
        seed: parsed.data.seed,
        style: parsed.data.style,
        modelId: model.id,
      })
    } catch {
      execResult = null
    }
    if (!execResult) {
      return jsonError('Local image model is currently offline. Start your local worker.', 503)
    }
    const completion = await aiRouterIntegration.waitForJobCompletion(execResult.jobId, 300000)
    if (completion.status !== 'completed') {
      return jsonError('Image generation failed.', 502)
    }
    const result: any = completion.result
    const url = result?.url ?? result?.urls?.[0] ?? result?.imageUrl
    if (!url) return jsonError('No image returned.', 502)
    return NextResponse.json({ images: [{ url }], model: model.displayName })
  }

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let dispatchedAt: number | undefined
      let success = false
      try {
        eventData(controller, { type: 'phase', message: 'Initializing image generation...', progress: 0 })

        const provider = await getImageProvider(providerKey)
        eventData(controller, { type: 'phase', message: 'Waiting for provider progress…', progress: 0 })

        dispatchedAt = Date.now()
        const result = await provider.generateImage({
          onProgress: ({ progress, message }) => {
            if (!request.signal.aborted) eventData(controller, { type: 'phase', progress, message })
          },
          prompt: parsed.data.prompt,
          modelId: model.providerModelId,
          size: parsed.data.size,
          quality: parsed.data.quality,
          style: parsed.data.style,
          n: parsed.data.n,
          seed: parsed.data.seed,
        }, request.signal)

        if (!result.urls.length) throw new Error('Provider returned no media. Try again or select another model.')
        success = true

        eventData(controller, { type: 'phase', message: 'Finalizing image output…', progress: 0.99 })

        eventData(controller, {
          type: 'complete',
          images: result.urls.map((url, idx) => ({
            url,
            revisedPrompt: result.revisedPrompts?.[idx],
          })),
          model: model.displayName,
          provider: model.provider.name,
        })
      } catch (error) {
        eventData(controller, { type: 'error', message: error instanceof Error ? error.message : 'Image generation failed.' })
      } finally {
        if (dispatchedAt !== undefined) {
          await getPrisma().usageRecord.create({
            data: {
              requestId: `image:${randomUUID()}`,
              userId: user.id,
              modelId: model.id,
              providerKey,
              providerModelId: model.providerModelId,
              platformBillingExempt: isPlatformBillingExempt(user),
              latencyMs: Date.now() - dispatchedAt,
              success,
            },
            select: { id: true },
          }).catch(() => console.error('Could not record image generation usage'))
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