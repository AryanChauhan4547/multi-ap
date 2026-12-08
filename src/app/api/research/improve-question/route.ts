import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { getPrisma } from '@/lib/prisma'
import { consumeRateLimit } from '@/lib/rate-limit'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { getTextProvider, isTextProviderConfigured } from '@/lib/providers'
import { consumeProviderEventStream } from '@/lib/providers/sse'
import { TEXT_PROVIDER_KEYS, type TextProviderKey } from '@/lib/providers/types'
import {
  buildDeterministicBriefingPack,
  isNearIdenticalQuestion,
  QUESTION_INTEL_MODES,
  type QuestionBriefingPack,
  type QuestionIntelMode,
} from '@/lib/research-question-intel'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const schema = z.object({
  question: z.string().trim().min(2).max(2000),
  mode: z
    .enum([
      'clarity',
      'specific',
      'expand',
      'technical',
      'academic',
      'comparative',
      'market',
      'historical',
      'critical',
      'fact-check',
      'follow-up',
      'full-plan',
    ])
    .default('clarity'),
  modelId: z.string().min(1).max(128).optional(),
})

function extractJsonObject(raw: string): Record<string, unknown> | null {
  const start = raw.indexOf('{')
  const end = raw.lastIndexOf('}')
  if (start === -1 || end <= start) return null
  try {
    return JSON.parse(raw.slice(start, end + 1)) as Record<string, unknown>
  } catch {
    return null
  }
}

export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })

  const rateLimitResult = await consumeRateLimit('research-improve-question', user.id, 40, 3600)
  if (rateLimitResult.status === 'limited') {
    return NextResponse.json({ error: 'Too many question analysis requests. Try again later.' }, { status: 429 })
  }

  const body = await readBoundedJsonRequest(request, 16384)
  if (!body.ok) return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 })

  const parsed = schema.safeParse(body.value)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Provide a research question of at least 2 characters.' }, { status: 400 })
  }

  const { question, mode, modelId } = parsed.data
  const fallbackPack = buildDeterministicBriefingPack(question, mode as QuestionIntelMode)
  const modeMeta = QUESTION_INTEL_MODES.find((m) => m.id === mode)

  const db = getPrisma()
  const candidates = await db.aIModel.findMany({
    where: { status: 'OPERATIONAL', provider: { key: { in: [...TEXT_PROVIDER_KEYS] }, status: 'OPERATIONAL' } },
    include: { provider: { select: { key: true } } },
    orderBy: { id: 'asc' },
  })
  const orderedModels = modelId
    ? [...candidates.filter((m) => m.id === modelId), ...candidates.filter((m) => m.id !== modelId)]
    : candidates

  const systemPrompt = [
    'You are an expert research strategist.',
    'Analyze the user question and return STRICT JSON only (no markdown fences) with keys:',
    '"improvedQuestion" (string, substantially sharper, non-identical, preserving intent),',
    '"recommendedAngle" (string),',
    '"suggestedFormat" (string),',
    '"evidenceRequirements" (string),',
    '"subQuestions" (array of 4-7 concise, high-value sub-questions),',
    '"objectives" (array of 4-5 actionable research objectives),',
    '"sourceRationale" (string).',
    `Mode: ${modeMeta?.label ?? mode} (${modeMeta?.description ?? ''}).`,
    'Never fabricate facts or repeat the original question unchanged.',
  ].join(' ')

  for (const model of orderedModels) {
    if (!(await isTextProviderConfigured(model.provider.key))) continue
    try {
      const signal = AbortSignal.any([request.signal, AbortSignal.timeout(20_000)])
      const provider = await getTextProvider(model.provider.key as TextProviderKey)
      const upstream = await provider.streamText(
        model.providerModelId,
        [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: `Original question: ${question}` },
        ],
        signal,
        1400,
      )
      if (!upstream.ok) continue
      let text = ''
      await consumeProviderEventStream(model.provider.key as TextProviderKey, upstream, (evt) => {
        if (evt.type === 'delta' && evt.text) text += evt.text
      })
      const json = extractJsonObject(text)
      if (!json || typeof json.improvedQuestion !== 'string') continue

      const aiImproved = json.improvedQuestion.trim().slice(0, 1800)
      const meaningful = !isNearIdenticalQuestion(question, aiImproved)
      const pack: QuestionBriefingPack = {
        ...fallbackPack,
        improvedQuestion: meaningful ? aiImproved : fallbackPack.improvedQuestion,
        meaningfulDifference: meaningful || fallbackPack.meaningfulDifference,
        noImprovementReason: meaningful
          ? undefined
          : 'AI returned a near-identical phrasing; using scoped strategist refinements instead.',
        recommendedAngle:
          typeof json.recommendedAngle === 'string' && json.recommendedAngle.trim()
            ? json.recommendedAngle.trim()
            : fallbackPack.recommendedAngle,
        suggestedFormat:
          typeof json.suggestedFormat === 'string' && json.suggestedFormat.trim()
            ? json.suggestedFormat.trim()
            : fallbackPack.suggestedFormat,
        evidenceRequirements:
          typeof json.evidenceRequirements === 'string' && json.evidenceRequirements.trim()
            ? json.evidenceRequirements.trim()
            : fallbackPack.evidenceRequirements,
        subQuestions:
          Array.isArray(json.subQuestions) && json.subQuestions.length >= 3
            ? json.subQuestions.filter((s): s is string => typeof s === 'string' && Boolean(s.trim())).slice(0, 8)
            : fallbackPack.subQuestions,
        objectives:
          Array.isArray(json.objectives) && json.objectives.length >= 3
            ? json.objectives.filter((s): s is string => typeof s === 'string' && Boolean(s.trim())).slice(0, 6)
            : fallbackPack.objectives,
        sourceRationale:
          typeof json.sourceRationale === 'string' && json.sourceRationale.trim()
            ? json.sourceRationale.trim()
            : fallbackPack.sourceRationale,
        provenance: 'ai',
      }
      return NextResponse.json(pack)
    } catch {
      continue
    }
  }

  return NextResponse.json(fallbackPack)
}
