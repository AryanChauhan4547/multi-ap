import { NextResponse } from 'next/server'
import { MAX_COMPOSED_PROMPT_CHARS } from '@/lib/chat-attachments'
import { DEFAULT_REPLY_TOKENS, MAX_REPLY_TOKENS } from '@/lib/chat-settings'
import { z } from 'zod'
import { hasPlatformAccess, isChatModelEntitled, isOwnerAccount } from '@/lib/access-control'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { getPrisma } from '@/lib/prisma'
import { isTextProviderConfigured } from '@/lib/providers'
import { TEXT_PROVIDER_KEYS } from '@/lib/providers/types'
import { consumeRateLimit } from '@/lib/rate-limit'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { rankAutoCandidates, type AutoBudget, type AutoProfile } from '@/lib/auto-router'
import { selectConversationHistory } from '@/lib/chat-history'
import { supportsTextStreaming } from '@/lib/model-capabilities'
import { requiresTrainingConsent } from '@/lib/flagship-models'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const budgetSchema = z.object({
  amount: z.string().regex(/^(?:0|[1-9]\d{0,7})(?:\.\d{1,6})?$/),
  currency: z.string().regex(/^[A-Z]{3}$/),
}).strict().optional()
const schema = z.object({
  prompt: z.string().trim().min(1).max(MAX_COMPOSED_PROMPT_CHARS),
  profile: z.enum(['BALANCED', 'INTELLIGENCE', 'BUDGET', 'FASTEST', 'CODING']),
  preferredModelId: z.string().min(1).max(64).optional(),
  conversationId: z.string().min(1).max(64).optional(),
  maxOutputTokens: z.number().int().min(1).max(MAX_REPLY_TOKENS).default(DEFAULT_REPLY_TOKENS),
  budget: budgetSchema,
}).strict()

export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!hasPlatformAccess(user)) return NextResponse.json({ error: 'An active subscription or trial is required.' }, { status: 402 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  if (!(await consumeRateLimit('auto-model-recommend', user.id, 30, 3600))) return NextResponse.json({ error: 'Auto mode recommendation limit reached.', }, { status: 429 })
  const body = await readBoundedJsonRequest(request, MAX_COMPOSED_PROMPT_CHARS * 6 + 4096)
  if (!body.ok) return NextResponse.json({ error: body.reason === 'too_large' ? 'Request is too large.' : 'Invalid request body.' }, { status: body.reason === 'too_large' ? 413 : 400 })
  const parsed = schema.safeParse(body.value)
  if (!parsed.success) return NextResponse.json({ error: 'Provide a prompt and a supported routing profile.' }, { status: 400 })

  const db = getPrisma()
  let history: ReturnType<typeof selectConversationHistory> = []
  if (parsed.data.conversationId) {
    const conversation = await db.conversation.findFirst({
      where: { id: parsed.data.conversationId, userId: user.id },
      select: { messages: { orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 39, select: { id: true, role: true, content: true, attachments: true, continuationOfId: true, createdAt: true, isComplete: true } } },
    })
    if (!conversation) return NextResponse.json({ error: 'Conversation not found.' }, { status: 404 })
    history = selectConversationHistory(conversation.messages.reverse())
  }
  const rows = await db.aIModel.findMany({
    where: { status: 'OPERATIONAL', provider: { status: 'OPERATIONAL', key: { in: [...TEXT_PROVIDER_KEYS] } } },
    orderBy: [{ provider: { name: 'asc' } }, { displayName: 'asc' }],
    select: {
      id: true, providerModelId: true, displayName: true, contextWindow: true, capabilities: true,
      inputPricePerMTok: true, outputPricePerMTok: true,
      provider: { select: { key: true, name: true, costCurrency: true } },
    },
  })
  const configuredKeys = new Set((await Promise.all([...new Set(rows.map((row) => row.provider.key))].map(async (key) => await isTextProviderConfigured(key) ? key : null))).filter((key): key is string => key !== null))
  const eligible = rows.filter((row) => !requiresTrainingConsent(row.provider.key, row.providerModelId) && supportsTextStreaming(row.capabilities) && configuredKeys.has(row.provider.key) && (isOwnerAccount(user) || isChatModelEntitled(user.subscriptions[0]?.plan.featureEntitlements, `${row.provider.key}:${row.providerModelId}`)))
  if (!eligible.length) return NextResponse.json({ error: 'No configured operational models are available for this account.' }, { status: 404 })
  const budget: AutoBudget = parsed.data.budget ? { amount: Number(parsed.data.budget.amount), currency: parsed.data.budget.currency } : null
  if (parsed.data.profile === 'BUDGET' && !budget && new Set(eligible.map((model) => model.provider.costCurrency.toUpperCase())).size > 1) {
    return NextResponse.json({ error: 'Set a maximum cost and currency because eligible providers use different currencies.' }, { status: 400 })
  }

  const recent = await db.usageRecord.groupBy({
    by: ['modelId'],
    where: { modelId: { in: eligible.map((model) => model.id) }, success: true, latencyMs: { not: null }, createdAt: { gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) } },
    _avg: { latencyMs: true },
  })
  const latencyByModel = new Map(recent.flatMap((row) => row.modelId && row._avg.latencyMs !== null ? [[row.modelId, row._avg.latencyMs] as const] : []))
  const candidates = eligible.map((model) => ({
    ...model,
    provider: model.provider,
    inputPricePerMTok: model.inputPricePerMTok?.toString() ?? null,
    outputPricePerMTok: model.outputPricePerMTok?.toString() ?? null,
    averageLatencyMs: latencyByModel.get(model.id) ?? null,
  }))
  const ranked = rankAutoCandidates(candidates, parsed.data.prompt, parsed.data.profile as AutoProfile, parsed.data.maxOutputTokens, budget, history)
  if (!ranked.length) {
    return NextResponse.json({ error: budget ? `No entitled, context-compatible model has known pricing within ${budget.amount} ${budget.currency} for this request.` : 'No eligible model has enough known context for this prompt.' }, { status: 422 })
  }
  const preferred = parsed.data.preferredModelId
  const preferredCandidate = preferred ? ranked.find((item) => item.candidate.id === preferred) : undefined
  const selected = preferredCandidate && ranked.indexOf(preferredCandidate) < 3 ? preferredCandidate : ranked[0]
  const alternatives = ranked.filter((item) => item.candidate.id !== selected.candidate.id).slice(0, 4)
  return NextResponse.json({
    task: selected.task,
    profile: parsed.data.profile,
    recommendation: {
      modelId: selected.candidate.id,
      model: selected.candidate.displayName,
      provider: selected.candidate.provider.name,
      currency: selected.candidate.provider.costCurrency,
      estimatedCost: selected.estimatedCost === null ? null : selected.estimatedCost.toFixed(8),
      averageLatencyMs: selected.candidate.averageLatencyMs,
      reason: `${selected.reason}${preferred === selected.candidate.id ? '; honors your selected model preference' : ''}`,
    },
    alternatives: alternatives.map((item) => ({
      modelId: item.candidate.id, model: item.candidate.displayName, provider: item.candidate.provider.name,
      currency: item.candidate.provider.costCurrency,
      estimatedCost: item.estimatedCost === null ? null : item.estimatedCost.toFixed(8),
      averageLatencyMs: item.candidate.averageLatencyMs, reason: item.reason,
    })),
    heuristic: true,
  }, { headers: { 'cache-control': 'no-store' } })
}
