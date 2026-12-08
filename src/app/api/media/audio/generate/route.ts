import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/current-user'
import { hasPlatformAccess, isOwnerAccount, hasAudioEntitlement, isAudioModelEntitled } from '@/lib/access-control'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { consumeRateLimit, isRateLimitAllowed } from '@/lib/rate-limit'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { getPrisma } from '@/lib/prisma'
import { isImageProviderConfigured } from '@/lib/image-providers'
import { audioProviders } from '@/lib/media-providers/audio-generation'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const generateSchema = z.object({
  prompt: z.string().trim().min(1).max(4000),
  modelId: z.string().optional(),
  duration: z.number().int().min(5).max(300).optional(),
  format: z.enum(['mp3', 'wav', 'ogg', 'flac']).optional(),
  streaming: z.boolean().optional(),
  lyrics: z.string().optional(),
  genre: z.string().optional(),
  mood: z.string().optional(),
  vocals: z.boolean().optional(),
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

  const rateStatus = isRateLimitAllowed(await consumeRateLimit('audio-generate', user.id, 10, 3600))
  if (rateStatus === 'limited') return jsonError('Audio generation limit reached. Try again later.', 429)
  if (rateStatus === 'unavailable') return jsonError('Rate limiting is temporarily unavailable.', 503)

  const body = await readBoundedJsonRequest(request, 8000)
  if (!body.ok) return jsonError('Invalid request body.', 400)

  const parsed = generateSchema.safeParse(body.value)
  if (!parsed.success) return jsonError('Provide a valid prompt.', 400)

  const db = getPrisma()
  let model = parsed.data.modelId ? await db.aIModel.findFirst({
    where: {
      id: parsed.data.modelId,
      capabilities: { path: ['audioGeneration'], equals: true },
      status: 'OPERATIONAL',
      provider: { status: 'OPERATIONAL' }
    },
    include: { provider: { select: { key: true, name: true, costCurrency: true } } },
  }) : null

  if (parsed.data.modelId && !model) return jsonError('The selected audio model is unavailable. Choose another model.', 409)

  if (!model) {
    model = await db.aIModel.findFirst({
      where: {
        status: 'OPERATIONAL',
        provider: { status: 'OPERATIONAL' },
        capabilities: { path: ['audioGeneration'], equals: true },
      },
      orderBy: { id: 'asc' },
      include: { provider: { select: { key: true, name: true, costCurrency: true } } },
    })
  }

  if (!model || !(await isImageProviderConfigured(model.provider.key))) {
    return jsonError('No operational audio model available. Configure an audio provider in admin settings.', 503)
  }

  if (!isOwnerAccount(user)) {
    const entitlements = user.subscriptions[0]?.plan.featureEntitlements
    if (!hasAudioEntitlement(entitlements) || !isAudioModelEntitled(entitlements, `${model.provider.key}:${model.providerModelId}`)) {
      return jsonError('Your plan does not include this audio model.', 403)
    }
  }

  const providerKey = model.provider.key
  const provider = audioProviders.find(p => p.key === providerKey)

  if (!provider) {
    return jsonError(`Audio provider ${providerKey} not implemented.`, 501)
  }

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        eventData(controller, { type: 'phase', message: 'Initializing audio generation...', progress: 0 })

        eventData(controller, { type: 'phase', message: 'Generating audio...', progress: 0.3 })

        const result = await provider.generateAudio({
          prompt: parsed.data.prompt,
          modelId: model.providerModelId,
          duration: parsed.data.duration,
          format: parsed.data.format,
          streaming: parsed.data.streaming,
          lyrics: parsed.data.lyrics,
          genre: parsed.data.genre,
          mood: parsed.data.mood,
          vocals: parsed.data.vocals,
        }, request.signal)

        if (!result.urls.length) throw new Error('Provider returned no audio. Try again or select another model.')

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
        eventData(controller, { type: 'error', message: error instanceof Error ? error.message : 'Audio generation failed.' })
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