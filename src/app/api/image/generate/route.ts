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
      let activeModel = model
      try {
        eventData(controller, { type: 'phase', message: 'Initializing image generation...', progress: 0 })

        // Build ordered failover list so if the selected model hits quota/Tier-1/gated errors,
        // Image Studio automatically switches to the next healthy operational image model.
        const allOperational = await db.aIModel.findMany({
          where: {
            id: { not: model.id },
            capabilities: { path: ['imageGeneration'], equals: true },
            status: 'OPERATIONAL',
            provider: { key: { in: IMAGE_PROVIDER_KEYS.filter((k) => k !== 'local-z-image') }, status: 'OPERATIONAL' },
          },
          include: { provider: { select: { key: true, name: true, costCurrency: true } } },
        })
        const owner = isOwnerAccount(user)
        const entitlements = user.subscriptions[0]?.plan.featureEntitlements
        const fallbackPriority: Record<string, number> = {
          'Tongyi-MAI/Z-Image-Turbo': 0,
          'black-forest-labs/FLUX.1-schnell': 1,
          'black-forest-labs/FLUX.2-klein-4B': 2,
          'black-forest-labs/FLUX.1-dev': 3,
          'Qwen/Qwen-Image': 4,
          'gemini-2.5-flash-image': 5,
        }
        const fallbacks = (
          await Promise.all(
            allOperational.map(async (candidate) => {
              if (!(await isImageProviderConfigured(candidate.provider.key))) return null
              if (!owner && !isModelEntitled(entitlements, `${candidate.provider.key}:${candidate.providerModelId}`)) return null
              return candidate
            }),
          )
        )
          .filter((c): c is NonNullable<typeof c> => c !== null)
          .sort((a, b) => (fallbackPriority[a.providerModelId] ?? 50) - (fallbackPriority[b.providerModelId] ?? 50))

        const candidates = [model, ...fallbacks]
        let result: Awaited<ReturnType<Awaited<ReturnType<typeof getImageProvider>>['generateImage']>> | null = null
        let lastError: Error | null = null
        let zeroGpuExhausted = false

        dispatchedAt = Date.now()

        for (let idx = 0; idx < candidates.length; idx += 1) {
          const candidate = candidates[idx]
          const isZeroGpuCandidate = candidate.provider.key === 'hf-zerogpu' || candidate.provider.key === 'tongyi-image'
          if (zeroGpuExhausted && isZeroGpuCandidate) continue

          if (idx > 0 && !request.signal.aborted) {
            eventData(controller, {
              type: 'phase',
              progress: 0.18,
              message: `Switching automatically to ${candidate.displayName}…`,
            })
          } else {
            eventData(controller, { type: 'phase', message: 'Waiting for provider progress…', progress: 0.1 })
          }

          try {
            const provider = await getImageProvider(candidate.provider.key)
            const attemptResult = await provider.generateImage(
              {
                onProgress: ({ progress, message }) => {
                  if (!request.signal.aborted) eventData(controller, { type: 'phase', progress, message })
                },
                prompt: parsed.data.prompt,
                modelId: candidate.providerModelId,
                size: parsed.data.size,
                quality: parsed.data.quality,
                style: parsed.data.style,
                n: parsed.data.n,
                seed: parsed.data.seed,
              },
              request.signal,
            )
            if (attemptResult.urls.length > 0) {
              activeModel = candidate
              result = attemptResult
              break
            }
          } catch (err) {
            if (request.signal.aborted) throw err
            const errorObj = err instanceof Error ? err : new Error('Image generation failed.')
            lastError = errorObj
            if (errorObj.message.startsWith('ZEROGPU_QUOTA_EXCEEDED')) {
              zeroGpuExhausted = true
            }
          }
        }

        if (!result || !result.urls.length) {
          throw lastError ?? new Error('Provider returned no media. Try again or select another model.')
        }
        success = true

        eventData(controller, { type: 'phase', message: 'Finalizing image output…', progress: 0.99 })

        eventData(controller, {
          type: 'complete',
          images: result.urls.map((url, idx) => ({
            url,
            revisedPrompt: result.revisedPrompts?.[idx],
          })),
          modelId: activeModel.id,
          model: activeModel.displayName,
          provider: activeModel.provider.name,
          ...(activeModel.id !== model.id ? { switchedFrom: model.displayName } : {}),
        })
      } catch (error) {
        eventData(controller, { type: 'error', message: error instanceof Error ? error.message : 'Image generation failed.' })
      } finally {
        if (dispatchedAt !== undefined) {
          await getPrisma().usageRecord.create({
            data: {
              requestId: `image:${randomUUID()}`,
              userId: user.id,
              modelId: activeModel.id,
              providerKey: activeModel.provider.key,
              providerModelId: activeModel.providerModelId,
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