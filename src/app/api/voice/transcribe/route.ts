import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/current-user'
import { hasPlatformAccess } from '@/lib/access-control'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { consumeRateLimit } from '@/lib/rate-limit'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { getPrisma } from '@/lib/prisma'
import { TEXT_PROVIDER_KEYS, type TextProviderKey } from '@/lib/providers/types'
import { getTextProvider, isTextProviderConfigured } from '@/lib/providers'
import { supportsTextStreaming } from '@/lib/model-capabilities'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const transcribeSchema = z.object({
  audioBase64: z.string().min(1),
  mimeType: z.string().regex(/^audio\/(wav|mp3|webm|ogg|mpeg|mp4|x-m4a)$/),
  modelId: z.string().min(1).max(128).optional(),
  language: z.string().min(2).max(10).optional(),
  prompt: z.string().max(500).optional(),
}).strict()

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status })
}

export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user) return jsonError('Authentication required.', 401)
  if (!hasPlatformAccess(user)) return jsonError('An active subscription or trial is required.', 402)
  if (!isTrustedSameOrigin(request)) return jsonError('Request origin rejected.', 403)

  const rateLimitResult = await consumeRateLimit('voice-transcribe', user.id, 50, 3600)
  if (rateLimitResult.status === 'limited') return jsonError('Transcription limit reached. Try again later.', 429)
  if (rateLimitResult.status === 'unavailable') return jsonError('Rate limiting is temporarily unavailable.', 503)

  const body = await readBoundedJsonRequest(request, 5_000_000)
  if (!body.ok) return jsonError('Invalid request body.', 400)

  const parsed = transcribeSchema.safeParse(body.value)
  if (!parsed.success) return jsonError('Provide valid audio data.', 400)

  const { audioBase64, mimeType, modelId, language, prompt } = parsed.data

  const db = getPrisma()
  let model = modelId ? await db.aIModel.findFirst({
    where: { id: modelId, status: 'OPERATIONAL', provider: { key: { in: [...TEXT_PROVIDER_KEYS] }, status: 'OPERATIONAL' } },
    include: { provider: { select: { key: true, name: true, costCurrency: true } } },
  }) : null

  if (!model) {
    model = await db.aIModel.findFirst({
      where: { status: 'OPERATIONAL', provider: { key: { in: [...TEXT_PROVIDER_KEYS] }, status: 'OPERATIONAL' } },
      orderBy: { id: 'asc' },
      include: { provider: { select: { key: true, name: true, costCurrency: true } } },
    })
  }

  if (!model || !(await isTextProviderConfigured(model.provider.key)) || !supportsTextStreaming(model.capabilities)) {
    return jsonError('No operational model available for transcription.', 503)
  }

  return NextResponse.json({
    text: '',
    error: 'Voice transcription requires a dedicated audio model (e.g., Whisper). Please enable an audio provider in admin settings.',
    supported: false,
  })
}