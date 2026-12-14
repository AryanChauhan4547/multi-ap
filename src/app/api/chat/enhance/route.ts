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
import { compilePrompt } from '@/lib/prompt-intelligence'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const enhanceSchema = z.object({
  prompt: z.string().trim().min(1).max(10000),
  modelId: z.string().min(1).max(128).optional(),
  mode: z.literal('english').optional(),
  context: z.enum(['chat', 'image']).optional(),
})

function buildLocalEnhancedPrompt(rawPrompt: string, context: 'chat' | 'image' = 'chat'): string {
  return compilePrompt({
    prompt: rawPrompt,
    workspace: context === 'image' ? 'image' : 'chat',
    mode: 'enhance',
  }).optimizedPrompt
}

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
  const context = parsed.data.context ?? 'chat'
  if (english && !hasPlatformAccess(user)) {
    return NextResponse.json({ error: 'Prompt generation requires workspace generation access.' }, { status: 403 })
  }

  const db = getPrisma()
  const candidates = await db.aIModel.findMany({
    where: { status: 'OPERATIONAL', provider: { key: { in: [...TEXT_PROVIDER_KEYS] }, status: 'OPERATIONAL' } },
    include: { provider: { select: { key: true } } },
    orderBy: { id: 'asc' },
  })

  let orderedModels = candidates
  if (english) {
    const eligible = candidates.filter(({ provider, providerModelId }) =>
      isAllowedChatModel(provider.key, providerModelId) &&
      (isOwnerAccount(user) || isChatModelEntitled(user.subscriptions[0]?.plan.featureEntitlements, `${provider.key}:${providerModelId}`)),
    )
    const preferred = eligible.find(({ provider, providerModelId }) => provider.key === 'ollama' && providerModelId === 'qwen3.5:4b')
    orderedModels = preferred ? [preferred, ...eligible.filter((m) => m.id !== preferred.id)] : eligible
  } else if (parsed.data.modelId) {
    const requested = candidates.find((m) => m.id === parsed.data.modelId)
    orderedModels = requested ? [requested, ...candidates.filter((m) => m.id !== requested.id)] : candidates
  }

  // Detect input language for better handling
  const languageInfo = detectLanguage(parsed.data.prompt)

  const systemPrompt = english
    ? ENGLISH_MODE_SYSTEM_PROMPT
    : getSystemPrompt('enhance')

  const messages = [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: parsed.data.prompt },
  ] as const

  for (const model of orderedModels) {
    if (!(await isTextProviderConfigured(model.provider.key))) continue
    try {
      const signal = AbortSignal.any([request.signal, AbortSignal.timeout(45000)])
      let enhanced: string
      if (english && model.provider.key === 'ollama') {
        enhanced = await new OllamaChatAdapter().rewritePrompt(model.providerModelId, [...messages], signal)
      } else {
        const key = model.provider.key as TextProviderKey
        const provider = await getTextProvider(key)
        const upstream = await provider.streamText(model.providerModelId, [...messages], signal, 2048)
        if (!upstream.ok) continue
        enhanced = (await consumeProviderEventStream(key, upstream, () => {}, model.providerModelId)).text
      }

      let cleaned = enhanced.trim()
      if (cleaned.startsWith('```')) {
        const firstNewline = cleaned.indexOf('\n')
        if (firstNewline !== -1) cleaned = cleaned.slice(firstNewline + 1)
        if (cleaned.endsWith('```')) cleaned = cleaned.slice(0, -3)
        cleaned = cleaned.trim()
      }
      if (cleaned) {
        return NextResponse.json({
          enhanced: cleaned,
          detectedLanguage: languageInfo,
        })
      }
    } catch {
      // Try next configured operational model or fall back below
    }
  }

  if (english) {
    return NextResponse.json({ error: 'No operational text model reachable for English rewrite.' }, { status: 503 })
  }

  return NextResponse.json({
    enhanced: buildLocalEnhancedPrompt(parsed.data.prompt, context),
    detectedLanguage: languageInfo,
    fallback: true,
  })
}
