import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { getPrisma } from '@/lib/prisma'
import { consumeRateLimit } from '@/lib/rate-limit'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { getTextProvider, isTextProviderConfigured } from '@/lib/providers'
import { hasPlatformAccess, isChatModelEntitled, isOwnerAccount } from '@/lib/access-control'
import { isAllowedChatModel } from '@/lib/flagship-models'
import { OllamaChatAdapter } from '@/lib/providers/ollama'
import { consumeProviderEventStream } from '@/lib/providers/sse'
import { TEXT_PROVIDER_KEYS, type TextProviderKey } from '@/lib/providers/types'
import { getSystemPrompt, detectLanguage, ENGLISH_MODE_SYSTEM_PROMPT } from '@/lib/prompt-training'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const enhanceSchema = z.object({
  prompt: z.string().trim().min(1).max(10000),
  modelId: z.string().min(1).max(128).optional(),
  mode: z.literal('english').optional(),
})

export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })

  const rateLimitResult = await consumeRateLimit('prompt-enhance', user.id, 30, 3600)
  if (rateLimitResult.status === 'limited') return NextResponse.json({ error: 'Too many prompt enhancement requests. Try again later.' }, { status: 429 })
  if (rateLimitResult.status === 'unavailable') return NextResponse.json({ error: 'Rate limiting is temporarily unavailable.' }, { status: 503 })

  const body = await readBoundedJsonRequest(request, 16384)
  if (!body.ok) return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 })

  const parsed = enhanceSchema.safeParse(body.value)
  if (!parsed.success) return NextResponse.json({ error: 'Provide a valid prompt to enhance.' }, { status: 400 })

  const english = parsed.data.mode === 'english'
  if (english && !hasPlatformAccess(user)) {
    return NextResponse.json({ error: 'Prompt generation requires workspace generation access.' }, { status: 403 })
  }

  const db = getPrisma()
  let model = !english && parsed.data.modelId ? await db.aIModel.findFirst({
    where: { id: parsed.data.modelId, status: 'OPERATIONAL', NOT: { providerModelId: 'gemma3:1b', provider: { key: 'ollama' } }, provider: { key: { in: [...TEXT_PROVIDER_KEYS] }, status: 'OPERATIONAL' } },
    include: { provider: { select: { key: true } } },
  }) : null

  if (english) {
    const models = await db.aIModel.findMany({
      where: { status: 'OPERATIONAL', provider: { key: 'ollama', status: 'OPERATIONAL' } },
      include: { provider: { select: { key: true } } },
      orderBy: { id: 'asc' },
    })
    const eligible = models.filter(({ providerModelId }) =>
      isAllowedChatModel('ollama', providerModelId) &&
      (isOwnerAccount(user) || isChatModelEntitled(user.subscriptions[0]?.plan.featureEntitlements, `ollama:${providerModelId}`)),
    )
    model = eligible.find(({ providerModelId }) => providerModelId === 'gemma4:12b') ?? eligible[0] ?? null
  } else if (!model) {
    model = await db.aIModel.findFirst({
      where: { status: 'OPERATIONAL', NOT: { providerModelId: 'gemma3:1b', provider: { key: 'ollama' } }, provider: { key: { in: [...TEXT_PROVIDER_KEYS] }, status: 'OPERATIONAL' } },
      orderBy: { id: 'asc' },
      include: { provider: { select: { key: true } } },
    })
  }

  if (!model || !(await isTextProviderConfigured(model.provider.key))) {
    return NextResponse.json({ error: 'No operational text model available for prompt enhancement.' }, { status: 503 })
  }

  // Detect input language for better handling
  const languageInfo = detectLanguage(parsed.data.prompt);

  const systemPrompt = english
    ? ENGLISH_MODE_SYSTEM_PROMPT
    : getSystemPrompt('enhance');

  try {
    const messages = [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: parsed.data.prompt },
    ] as const
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(120000)])
    let enhanced: string
    if (english) {
      enhanced = await new OllamaChatAdapter().rewritePrompt(model.providerModelId, [...messages], signal)
    } else {
      const key = model.provider.key as TextProviderKey
      const provider = await getTextProvider(key)
      const upstream = await provider.streamText(model.providerModelId, [...messages], signal, 2048)
      if (!upstream.ok) return NextResponse.json({ error: 'Could not generate enhanced prompt.' }, { status: 502 })
      enhanced = (await consumeProviderEventStream(key, upstream, () => {}, model.providerModelId)).text
    }

    // Clean up any potential markdown wrapper
    let cleaned = enhanced.trim()
    if (cleaned.startsWith('```')) {
      const firstNewline = cleaned.indexOf('\n')
      if (firstNewline !== -1) cleaned = cleaned.slice(firstNewline + 1)
      if (cleaned.endsWith('```')) cleaned = cleaned.slice(0, -3)
      cleaned = cleaned.trim()
    }

    if (!cleaned) return NextResponse.json({ error: 'The model returned an empty prompt.' }, { status: 502 })
    return NextResponse.json({
      enhanced: cleaned,
      detectedLanguage: languageInfo
    })
  } catch {
    return NextResponse.json({ error: 'Prompt enhancement failed.' }, { status: 503 })
  }
}