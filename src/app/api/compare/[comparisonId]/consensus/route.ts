import { NextResponse } from 'next/server'
import { GenerationAccountError, lockGenerationAccount } from '@/lib/generation-account'
import { recoverInterruptedGenerations } from '@/lib/generation-recovery'
import { Prisma } from '@/generated/prisma/client'
import { z } from 'zod'
import { hasFeatureEntitlement, hasPlatformAccess, isChatModelEntitled, isOwnerAccount } from '@/lib/access-control'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { getPrisma } from '@/lib/prisma'
import { getTextProvider, isTextProviderConfigured } from '@/lib/providers'
import { getProviderErrorCode } from '@/lib/providers/errors'
import { consumeProviderEventStream } from '@/lib/providers/sse'
import { isAllowedChatModel, requiresTrainingConsent } from '@/lib/flagship-models'
import { appendBoundedOutput, MAX_PROVIDER_OUTPUT_BYTES } from '@/lib/providers/output-limit'
import { TEXT_PROVIDER_KEYS, type ProviderUsage, type TextProviderKey } from '@/lib/providers/types'
import { consumeRateLimit } from '@/lib/rate-limit'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { stableUsageRequestId } from '@/lib/stable-usage-request-id'
import { buildConsensusSynthesisPrompt, CONSENSUS_SYNTHESIS_SYSTEM_PROMPT } from '@/lib/consensus-prompt'
import { estimateTokenUnits, upperBoundTokenUnits } from '@/lib/chat-accounting'
import { estimateProviderTokenCost } from '@/lib/provider-cost'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const schema = z.object({ requestId: z.string().uuid(), modelId: z.string().min(1).max(64), maxOutputTokens: z.number().int().min(1).max(2048).default(1200) }).strict()
const MAX_REQUEST_BYTES = 2048
const encoder = new TextEncoder()

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status })
}

export async function POST(request: Request, context: { params: Promise<{ comparisonId: string }> }) {
  const user = await getCurrentUser()
  if (!user) return jsonError('Authentication required.', 401)
  if (!hasPlatformAccess(user)) return jsonError('An active subscription or trial is required.', 402)
  if (!isTrustedSameOrigin(request)) return jsonError('Request origin rejected.', 403)
  if (!(await consumeRateLimit('model-consensus', user.id, 6, 3600))) return jsonError('Consensus limit reached. Try again later.', 429)

  const body = await readBoundedJsonRequest(request, MAX_REQUEST_BYTES)
  if (!body.ok) return jsonError(body.reason === 'too_large' ? 'Request is too large.' : 'Invalid request body.', body.reason === 'too_large' ? 413 : 400)
  const parsed = schema.safeParse(body.value)
  if (!parsed.success) return jsonError('Choose a synthesis model and provide a valid request ID.', 400)

  const { comparisonId } = await context.params
  const db = getPrisma()
  const run = await db.comparisonRun.findFirst({
    where: { id: comparisonId, userId: user.id },
    select: {
      id: true, requestId: true, prompt: true,
      results: { where: { kind: 'MODEL' }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], select: { modelId: true, modelName: true, providerName: true, responseText: true, status: true } },
    },
  })
  if (!run) return jsonError('Comparison not found.', 404)
  const successfulAnswers = run.results.filter((result) => result.status === 'SUCCESS')
  if (successfulAnswers.length < 3 || successfulAnswers.length > 5) return jsonError('Consensus requires three to five successful model answers.', 409)
  let synthesisInput: string
  try {
    synthesisInput = buildConsensusSynthesisPrompt(run.prompt, successfulAnswers.map((result) => ({ model: result.modelName, provider: result.providerName, text: result.responseText })))
  } catch (error) {
    if (error instanceof Error && error.message === 'CONSENSUS_INPUT_TOO_LARGE') return jsonError('These model answers exceed the consensus input limit. Use shorter source answers.', 413)
    return jsonError('Consensus needs three to five successful model answers.', 409)
  }

  const model = await db.aIModel.findFirst({
    where: { id: parsed.data.modelId, status: 'OPERATIONAL', provider: { status: 'OPERATIONAL', key: { in: [...TEXT_PROVIDER_KEYS] } } },
    select: { id: true, providerModelId: true, displayName: true, contextWindow: true, maxOutputTokens: true, inputPricePerMTok: true, outputPricePerMTok: true, provider: { select: { key: true, name: true, costCurrency: true } } },
  })
  if (!model || !isAllowedChatModel(model.provider.key, model.providerModelId)) return jsonError('The selected synthesis model is unavailable.', 404)
  if (requiresTrainingConsent(model.provider.key, model.providerModelId)) return jsonError('Use manual chat with explicit data-use consent for Kilo free models.', 403)
  if (run.results.some((result) => result.modelId === model.id)) return jsonError('Choose a synthesis model that was not used for the source answers.', 400)
  if (!isOwnerAccount(user) && (!hasFeatureEntitlement(user.subscriptions[0]?.plan.featureEntitlements, 'compare') || !isChatModelEntitled(user.subscriptions[0]?.plan.featureEntitlements, `${model.provider.key}:${model.providerModelId}`))) {
    return jsonError('Your current plan does not include consensus and the selected synthesis model.', 403)
  }
  if (!(await isTextProviderConfigured(model.provider.key))) return jsonError('The synthesis provider is not configured on this server.', 503)

  const providerKey = model.provider.key as TextProviderKey
  const requestId = stableUsageRequestId(user.id, parsed.data.requestId, model.id)
  const inputTokensEstimated = estimateTokenUnits(`${CONSENSUS_SYNTHESIS_SYSTEM_PROMPT}\n${synthesisInput}`)
  const inputTokensUpperBound = upperBoundTokenUnits([CONSENSUS_SYNTHESIS_SYSTEM_PROMPT, synthesisInput])
  const maxOutputTokens = Math.min(parsed.data.maxOutputTokens, model.maxOutputTokens ?? parsed.data.maxOutputTokens)
  if (model.contextWindow !== null && inputTokensEstimated + BigInt(maxOutputTokens) > BigInt(model.contextWindow)) return jsonError('The saved answers exceed the selected synthesis model context window.', 413)
  const reservedUnits = inputTokensUpperBound + BigInt(maxOutputTokens)
  let owner = isOwnerAccount(user)
  try {
    await recoverInterruptedGenerations(db, user.id)
    await db.$transaction(async (tx) => {
      const lockedAccount = await lockGenerationAccount(tx, user.id)
      owner = lockedAccount.owner
      if (await tx.usageRecord.findUnique({ where: { requestId }, select: { id: true } }) || await tx.usageReservation.findUnique({ where: { requestId }, select: { requestId: true } })) throw new Error('DUPLICATE')
      const existing = await tx.comparisonResult.findUnique({ where: { comparisonRunId_providerKey_providerModelId: { comparisonRunId: run.id, providerKey, providerModelId: model.providerModelId } }, select: { id: true, kind: true, status: true } })
      if (existing?.kind !== undefined && existing.kind !== 'SYNTHESIS') throw new Error('SYNTHESIS_MODEL_CONFLICT')
      if (existing?.status === 'RUNNING') throw new Error('SYNTHESIS_IN_PROGRESS')
      if (!owner) {
        const subscription = await tx.subscription.findFirst({
          where: { userId: user.id, plan: { isActive: true }, OR: [{ status: 'TRIALING', trialEndsAt: { gt: new Date() } }, { status: 'ACTIVE', currentPeriodEndsAt: { gt: new Date() } }] },
          orderBy: { createdAt: 'desc' }, select: { plan: { select: { monthlyTokenAllowance: true, featureEntitlements: true } } },
        })
        if (!subscription || !hasFeatureEntitlement(subscription.plan.featureEntitlements, 'compare') || !isChatModelEntitled(subscription.plan.featureEntitlements, `${providerKey}:${model.providerModelId}`)) throw new Error('ENTITLEMENT')
        const allowance = subscription.plan.monthlyTokenAllowance
        if (allowance !== null) {
          const monthStart = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1))
          const [usage, reservations] = await Promise.all([
            tx.usageRecord.aggregate({ where: { userId: user.id, createdAt: { gte: monthStart } }, _sum: { billableUnits: true } }),
            tx.usageReservation.aggregate({ where: { userId: user.id, createdAt: { gte: monthStart }, expiresAt: { gt: new Date() } }, _sum: { reservedUnits: true } }),
          ])
          if ((usage._sum.billableUnits ?? BigInt(0)) + (reservations._sum.reservedUnits ?? BigInt(0)) + reservedUnits > allowance) throw new Error('QUOTA')
        }
      }
      await tx.usageReservation.create({ data: { requestId, userId: user.id, modelId: model.id, reservedUnits: owner ? BigInt(0) : reservedUnits, expiresAt: new Date(Date.now() + 10 * 60 * 1000) } })
      await tx.comparisonResult.upsert({
        where: { comparisonRunId_providerKey_providerModelId: { comparisonRunId: run.id, providerKey, providerModelId: model.providerModelId } },
        create: { requestId, comparisonRunId: run.id, modelId: model.id, providerKey, providerModelId: model.providerModelId, modelName: `${model.displayName} — Consensus synthesis`, providerName: model.provider.name, responseText: '', status: 'RUNNING', latencyMs: 0, platformBillingExempt: owner, kind: 'SYNTHESIS' },
        update: { requestId, modelId: model.id, modelName: `${model.displayName} — Consensus synthesis`, providerName: model.provider.name, responseText: '', status: 'RUNNING', error: null, latencyMs: 0, platformBillingExempt: owner },
      })
    })
  } catch (error) {
    if (error instanceof GenerationAccountError) return jsonError(error.message, 403)
    const code = error instanceof Error ? error.message : ''
    if (code === 'SYNTHESIS_MODEL_CONFLICT') return jsonError('Choose a synthesis model that was not used for the source answers.', 400)
    if (code === 'SYNTHESIS_IN_PROGRESS' || code === 'DUPLICATE') return jsonError('A synthesis request for that model is already in progress.', 409)
    if (code === 'ENTITLEMENT') return jsonError('Your trial or subscription has expired or does not include consensus and this model.', 403)
    if (code === 'QUOTA') return jsonError('The monthly usage allowance would be exceeded by this synthesis.', 402)
    return jsonError('Could not reserve usage for consensus synthesis.', 503)
  }

  const synthesisAbortController = new AbortController()
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit = (payload: unknown) => { try { controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`)) } catch { /* Client disconnected. */ } }
      const startedAt = Date.now()
      let text = ''
      let bytes = 0
      let usage: ProviderUsage | undefined
      let failure = ''
      const abort = new AbortController()
      try {
        const upstream = await (await getTextProvider(providerKey)).streamText(model.providerModelId, [
          { role: 'system', content: CONSENSUS_SYNTHESIS_SYSTEM_PROMPT },
          { role: 'user', content: synthesisInput },
        ], AbortSignal.any([request.signal, synthesisAbortController.signal, abort.signal]), maxOutputTokens)
        if (!upstream.ok) throw new Error(await getProviderErrorCode(upstream, providerKey))
        const consumed = await consumeProviderEventStream(providerKey, upstream, (event) => {
          if (event.type === 'delta') {
            const next = appendBoundedOutput(text, bytes, event.text, MAX_PROVIDER_OUTPUT_BYTES)
            if (!next) { abort.abort(); throw new Error('OUTPUT_LIMIT_EXCEEDED') }
            text = next.text; bytes = next.bytes
            emit({ type: 'delta', modelId: model.id, text: event.text })
          } else if (event.type === 'completed') usage = event.usage
          else if (event.type === 'error') failure = event.code
        })
        text = consumed.text || text
        usage = consumed.usage ?? usage
        if (failure) throw new Error(failure)
        if (!text.trim()) throw new Error('PROVIDER_EMPTY_RESPONSE')
      } catch (error) {
        abort.abort()
        failure = error instanceof Error && /^[A-Z0-9_]+$/.test(error.message) ? error.message : 'PROVIDER_REQUEST_FAILED'
      }

      const inputTokens = usage ? BigInt(usage.inputTokens) : inputTokensEstimated
      const outputTokens = usage ? BigInt(usage.outputTokens) : estimateTokenUnits(text)
      const estimatedCost = usage ? estimateProviderTokenCost(usage.inputTokens, usage.outputTokens, model.inputPricePerMTok, model.outputPricePerMTok) : null
      const providerCost = usage?.providerCostUsd !== undefined
        ? new Prisma.Decimal(usage.providerCostUsd)
        : estimatedCost !== null ? new Prisma.Decimal(estimatedCost) : null
      const finishedAt = Date.now()
      const status = failure ? 'ERROR' as const : 'SUCCESS' as const
      const generationSucceeded = !failure
      let resultId: string | undefined
      const usageRecordData = {
        requestId, userId: user.id, modelId: model.id, providerKey, providerModelId: model.providerModelId,
        inputTokens, outputTokens,
        cachedInputTokens: usage?.cachedInputTokens === undefined ? null : BigInt(usage.cachedInputTokens),
        reasoningTokens: usage?.reasoningTokens === undefined ? null : BigInt(usage.reasoningTokens),
        tokenCountsEstimated: !usage, providerCost: providerCost && (failure && !text && !usage ? null : providerCost),
        providerCostCurrency: providerCost ? (usage?.providerCostUsd !== undefined ? 'USD' : model.provider.costCurrency) : null,
        billableUnits: inputTokens + outputTokens,
        platformBillingExempt: owner, latencyMs: finishedAt - startedAt, success: generationSucceeded,
      }
      try {
        const saved = await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT id FROM users WHERE id = ${user.id} FOR UPDATE`
          await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${user.id}, 0))`
          await tx.usageReservation.deleteMany({ where: { requestId, userId: user.id } })
          await tx.usageRecord.create({ data: usageRecordData })
          return tx.comparisonResult.update({
            where: { comparisonRunId_providerKey_providerModelId: { comparisonRunId: run.id, providerKey, providerModelId: model.providerModelId } },
            data: { responseText: text, status, error: failure || null, inputTokens, outputTokens, cachedInputTokens: usage?.cachedInputTokens === undefined ? null : BigInt(usage.cachedInputTokens), reasoningTokens: usage?.reasoningTokens === undefined ? null : BigInt(usage.reasoningTokens), tokenCountsEstimated: !usage, providerCost, providerCostCurrency: providerCost ? (usage?.providerCostUsd !== undefined ? 'USD' : model.provider.costCurrency) : null, latencyMs: finishedAt - startedAt },
            select: { id: true },
          })
        })
        resultId = saved.id
      } catch {
        failure = failure || 'USAGE_RECORD_FAILED'
        try {
          const recovered = await db.$transaction(async (tx) => {
            await tx.$queryRaw`SELECT id FROM users WHERE id = ${user.id} FOR UPDATE`
            await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${user.id}, 0))`
            await tx.usageReservation.deleteMany({ where: { requestId, userId: user.id } })
            await tx.usageRecord.upsert({
              where: { requestId },
              create: usageRecordData,
              update: {
                modelId: model.id, inputTokens, outputTokens, cachedInputTokens: usageRecordData.cachedInputTokens,
                reasoningTokens: usageRecordData.reasoningTokens, tokenCountsEstimated: !usage,
                providerCost: usageRecordData.providerCost, providerCostCurrency: usageRecordData.providerCostCurrency,
                billableUnits: usageRecordData.billableUnits, platformBillingExempt: owner,
                latencyMs: finishedAt - startedAt, success: generationSucceeded,
              },
            })
            return tx.comparisonResult.update({
              where: { comparisonRunId_providerKey_providerModelId: { comparisonRunId: run.id, providerKey, providerModelId: model.providerModelId } },
              data: { responseText: text, status: 'ERROR', error: failure, inputTokens, outputTokens, cachedInputTokens: usageRecordData.cachedInputTokens, reasoningTokens: usageRecordData.reasoningTokens, tokenCountsEstimated: !usage, providerCost: usageRecordData.providerCost, providerCostCurrency: usageRecordData.providerCostCurrency, latencyMs: finishedAt - startedAt },
              select: { id: true },
            })
          })
          resultId = recovered.id
        } catch { /* Preserve the visible provider result even if database recovery also fails. */ }
      }
      emit({ type: 'result', result: { comparisonId: run.id, resultId, modelId: model.id, model: `${model.displayName} — Consensus synthesis`, provider: model.provider.name, text, status: failure ? 'ERROR' : 'SUCCESS', error: failure || null, latencyMs: finishedAt - startedAt, usage: { inputTokens: Number(inputTokens), outputTokens: Number(outputTokens), estimated: !usage }, providerCost: providerCost?.toString() ?? null, providerCostCurrency: providerCost ? (usage?.providerCostUsd !== undefined ? 'USD' : model.provider.costCurrency) : null, kind: 'SYNTHESIS' } })
      emit({ type: 'done' })
      try { controller.close() } catch { /* Stream already canceled. */ }
    },
    cancel(reason) {
      synthesisAbortController.abort(reason)
    },
  })
  return new Response(stream, { headers: { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-cache, no-transform', connection: 'keep-alive', 'x-accel-buffering': 'no' } })
}
