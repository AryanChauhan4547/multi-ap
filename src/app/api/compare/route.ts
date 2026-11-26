import { NextResponse } from 'next/server'
import { GenerationAccountError, lockGenerationAccount } from '@/lib/generation-account'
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
import { supportsTextStreaming } from '@/lib/model-capabilities'
import { estimateTokenUnits, upperBoundTokenUnits } from '@/lib/chat-accounting'
import { fitChatContext } from '@/lib/chat-history'
import { estimateProviderTokenCost } from '@/lib/provider-cost'
import { recoverInterruptedComparisonResults } from '@/lib/comparison-recovery'
import { recoverInterruptedGenerations } from '@/lib/generation-recovery'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const MAX_REQUEST_BYTES = 40_000
const encoder = new TextEncoder()
const schema = z.object({
  requestId: z.string().uuid(),
  prompt: z.string().trim().min(1).max(8000),
  modelIds: z.array(z.string().min(1).max(64)).min(2).max(5).refine((ids) => new Set(ids).size === ids.length),
  maxOutputTokens: z.number().int().min(1).max(2048).default(1024),
})

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status })
}

export async function GET(request: Request) {
  const user = await getCurrentUser()
  if (!user) return jsonError('Authentication required.', 401)
  const limitValue = Number(new URL(request.url).searchParams.get('limit') ?? 25)
  const limit = Number.isSafeInteger(limitValue) ? Math.max(1, Math.min(limitValue, 50)) : 25
  const before = new URL(request.url).searchParams.get('before')
  if (before && (before.length > 64 || !(await getPrisma().comparisonRun.findFirst({ where: { id: before, userId: user.id }, select: { id: true } })))) {
    return jsonError('Comparison cursor not found.', 404)
  }
  await recoverInterruptedComparisonResults(getPrisma(), user.id, new Date(Date.now() - 15 * 60 * 1000))
  const runs = await getPrisma().comparisonRun.findMany({
    where: { userId: user.id },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    ...(before ? { cursor: { id: before }, skip: 1 } : {}),
    take: limit + 1,
    select: {
      id: true,
      prompt: true,
      maxOutputTokens: true,
      selectedModelIds: true,
      createdAt: true,
      results: {
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        select: {
          id: true,
          modelId: true,
          providerKey: true,
          providerModelId: true,
          modelName: true,
          providerName: true,
          responseText: true,
          status: true,
          error: true,
          inputTokens: true,
          outputTokens: true,
          tokenCountsEstimated: true,
          providerCost: true,
          providerCostCurrency: true,
          latencyMs: true,
          userRating: true,
          kind: true,
        },
      },
    },
  })
  const hasMore = runs.length > limit
  return NextResponse.json({
    comparisons: runs.slice(0, limit).map((run) => ({
      ...run,
      createdAt: run.createdAt.toISOString(),
      selectedModelIds: Array.isArray(run.selectedModelIds) ? run.selectedModelIds.filter((id): id is string => typeof id === 'string') : [],
      results: run.results.map((result) => ({
        comparisonId: run.id,
        resultId: result.id,
        modelId: result.modelId ?? `${result.providerKey}:${result.providerModelId}`,
        model: result.modelName,
        provider: result.providerName,
        text: result.responseText,
        status: result.status,
        error: result.error,
        latencyMs: result.latencyMs,
        usage: {
          inputTokens: result.inputTokens?.toString() ?? '0',
          outputTokens: result.outputTokens?.toString() ?? '0',
          estimated: result.tokenCountsEstimated,
        },
        providerCost: result.providerCost?.toString() ?? null,
        providerCostCurrency: result.providerCostCurrency,
        rating: result.userRating,
        kind: result.kind,
      })),
    })),
    hasMore,
  }, { headers: { 'cache-control': 'no-store' } })
}

export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user) return jsonError('Authentication required.', 401)
  if (!hasPlatformAccess(user)) return jsonError('An active subscription or trial is required.', 402)
  if (!isTrustedSameOrigin(request)) return jsonError('Request origin rejected.', 403)
  if (!(await consumeRateLimit('model-compare', user.id, 10, 3600))) return jsonError('Comparison limit reached. Try again later.', 429)

  const body = await readBoundedJsonRequest(request, MAX_REQUEST_BYTES)
  if (!body.ok) return jsonError(body.reason === 'too_large' ? 'Request is too large.' : 'Invalid request body.', body.reason === 'too_large' ? 413 : 400)

  const parsed = schema.safeParse(body.value)
  if (!parsed.success) return jsonError('Provide a prompt and choose 2 to 5 distinct models.', 400)
  let owner = isOwnerAccount(user)
  const db = getPrisma()
  const existingRun = await db.comparisonRun.findUnique({
    where: { userId_requestId: { userId: user.id, requestId: parsed.data.requestId } },
    select: { id: true },
  })
  if (existingRun) return NextResponse.json({ error: 'This comparison request was already accepted.', comparisonId: existingRun.id }, { status: 409 })
  const selected = await db.aIModel.findMany({
    where: {
      id: { in: parsed.data.modelIds },
      status: 'OPERATIONAL',
      provider: { status: 'OPERATIONAL', key: { in: [...TEXT_PROVIDER_KEYS] } },
    },
    select: {
      id: true,
      providerModelId: true,
      displayName: true,
      contextWindow: true,
      maxOutputTokens: true,
      capabilities: true,
      inputPricePerMTok: true,
      outputPricePerMTok: true,
      provider: { select: { key: true, name: true, costCurrency: true } },
    },
  })
  if (selected.length !== parsed.data.modelIds.length || selected.some(model => !isAllowedChatModel(model.provider.key, model.providerModelId))) return jsonError('One or more selected models are unavailable.', 404)
  if (selected.some((model) => requiresTrainingConsent(model.provider.key, model.providerModelId))) return jsonError('Use manual chat with explicit data-use consent for Kilo free models.', 403)
  if (selected.some((model) => !supportsTextStreaming(model.capabilities))) return jsonError('Every selected model must support text chat.', 400)
  if (selected.some((model) => model.contextWindow !== null && !fitChatContext([], parsed.data.prompt, model.contextWindow, Math.min(parsed.data.maxOutputTokens, model.maxOutputTokens ?? parsed.data.maxOutputTokens)))) {
    return jsonError('The prompt and requested response exceed a selected model context window.', 413)
  }
  if (!owner && (!hasFeatureEntitlement(user.subscriptions[0]?.plan.featureEntitlements, 'compare') || selected.some((model) => !isChatModelEntitled(user.subscriptions[0]?.plan.featureEntitlements, `${model.provider.key}:${model.providerModelId}`)))) {
    return jsonError('Your current plan does not include model comparison and every selected model.', 403)
  }
  const providerConfigurations = await Promise.all(selected.map((model) => isTextProviderConfigured(model.provider.key)))
  if (providerConfigurations.some((configured) => !configured)) return jsonError('A selected provider is not configured on this server.', 503)

  const reservations = selected.map((model) => ({ model, requestId: stableUsageRequestId(user.id, parsed.data.requestId, model.id) }))
  const promptTokens = estimateTokenUnits(parsed.data.prompt)
  const maxOutputTokens = parsed.data.maxOutputTokens
  const reservedPerModel = upperBoundTokenUnits([parsed.data.prompt]) + BigInt(maxOutputTokens)
  let comparisonRunId: string
  try {
    await recoverInterruptedGenerations(db, user.id)
    comparisonRunId = await db.$transaction(async (tx) => {
      const lockedAccount = await lockGenerationAccount(tx, user.id)
      owner = lockedAccount.owner
      const duplicate = await tx.comparisonRun.findUnique({
        where: { userId_requestId: { userId: user.id, requestId: parsed.data.requestId } },
        select: { id: true },
      })
      if (duplicate) throw new Error('DUPLICATE_REQUEST')
      const now = new Date()
      if (!owner) {
        const subscription = await tx.subscription.findFirst({
          where: {
            userId: user.id,
            plan: { isActive: true },
            OR: [
              { status: 'TRIALING', trialEndsAt: { gt: now } },
              { status: 'ACTIVE', currentPeriodEndsAt: { gt: now } },
            ],
          },
          orderBy: { createdAt: 'desc' },
          select: { plan: { select: { monthlyTokenAllowance: true, featureEntitlements: true } } },
        })
        if (!subscription || !hasFeatureEntitlement(subscription.plan.featureEntitlements, 'compare') || selected.some((model) => !isChatModelEntitled(subscription.plan.featureEntitlements, `${model.provider.key}:${model.providerModelId}`))) {
          throw new Error('ENTITLEMENT')
        }
        const allowance = subscription.plan.monthlyTokenAllowance
        if (allowance !== null) {
          const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
          const [usage, activeReservations] = await Promise.all([
            tx.usageRecord.aggregate({ where: { userId: user.id, createdAt: { gte: monthStart } }, _sum: { billableUnits: true } }),
            tx.usageReservation.aggregate({ where: { userId: user.id, createdAt: { gte: monthStart }, expiresAt: { gt: now } }, _sum: { reservedUnits: true } }),
          ])
          const alreadyUsed = usage._sum.billableUnits ?? BigInt(0)
          const alreadyReserved = activeReservations._sum.reservedUnits ?? BigInt(0)
          const newTotal = reservedPerModel * BigInt(selected.length)
          if (alreadyUsed + alreadyReserved + newTotal > allowance) throw new Error('QUOTA')
        }
      }
      const comparisonRun = await tx.comparisonRun.create({
        data: {
          userId: user.id,
          requestId: parsed.data.requestId,
          prompt: parsed.data.prompt,
          maxOutputTokens,
          selectedModelIds: parsed.data.modelIds,
        },
        select: { id: true },
      })
      await tx.comparisonResult.createMany({
        data: selected.map((model) => ({
          requestId: stableUsageRequestId(user.id, parsed.data.requestId, model.id),
          comparisonRunId: comparisonRun.id,
          modelId: model.id,
          providerKey: model.provider.key,
          providerModelId: model.providerModelId,
          modelName: model.displayName,
          providerName: model.provider.name,
          status: 'RUNNING' as const,
          latencyMs: 0,
          platformBillingExempt: owner,
        })),
      })
      await tx.usageReservation.createMany({
        data: reservations.map(({ model, requestId }) => ({
          requestId,
          userId: user.id,
          modelId: model.id,
          reservedUnits: owner ? BigInt(0) : reservedPerModel,
          expiresAt: new Date(Date.now() + 10 * 60 * 1000),
        })),
      })
      return comparisonRun.id
    })
  } catch (error) {
    if (error instanceof GenerationAccountError) return jsonError(error.message, 403)
    if (error instanceof Error && error.message === 'ENTITLEMENT') return jsonError('Your trial or subscription has expired or no longer includes every selected model.', 403)
    if (error instanceof Error && error.message === 'QUOTA') return jsonError('The monthly usage allowance would be exceeded by this comparison.', 402)
    if (error instanceof Error && error.message === 'DUPLICATE_REQUEST') {
      const duplicate = await db.comparisonRun.findUnique({
        where: { userId_requestId: { userId: user.id, requestId: parsed.data.requestId } },
        select: { id: true },
      })
      if (duplicate) return NextResponse.json({ error: 'This comparison request was already accepted.', comparisonId: duplicate.id }, { status: 409 })
    }
    const duplicate = await db.comparisonRun.findUnique({
      where: { userId_requestId: { userId: user.id, requestId: parsed.data.requestId } },
      select: { id: true },
    }).catch(() => null)
    if (duplicate) return NextResponse.json({ error: 'This comparison request was already accepted.', comparisonId: duplicate.id }, { status: 409 })
    return jsonError('Could not reserve usage for this comparison.', 503)
  }

  const comparisonAbortController = new AbortController()
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit = (payload: unknown) => {
        try { controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`)) } catch { /* Client disconnected. */ }
      }
      emit({ type: 'start', total: reservations.length, comparisonId: comparisonRunId })
      try {
      await Promise.all(reservations.map(async ({ model, requestId }) => {
    const startedAt = Date.now()
    let inputTokens = promptTokens
    let outputTokens = BigInt(0)
    let cachedInputTokens: bigint | null = null
    let reasoningTokens: bigint | null = null
    let estimated = true
    let responseText = ''
    let responseBytes = 0
    let failure = ''
    let usage: ProviderUsage | undefined
    const abortController = new AbortController()
    const signal = AbortSignal.any([request.signal, comparisonAbortController.signal, abortController.signal])
    try {
      const key = model.provider.key as TextProviderKey
      const upstream = await (await getTextProvider(key)).streamText(
        model.providerModelId,
        [{ role: 'user', content: parsed.data.prompt }],
        signal,
        Math.min(maxOutputTokens, model.maxOutputTokens ?? maxOutputTokens),
      )
      if (!upstream.ok) throw new Error(await getProviderErrorCode(upstream, key))
      const consumed = await consumeProviderEventStream(key, upstream, (event) => {
        if (event.type === 'delta') {
          const next = appendBoundedOutput(responseText, responseBytes, event.text, MAX_PROVIDER_OUTPUT_BYTES)
          if (!next) {
            failure = 'OUTPUT_LIMIT_EXCEEDED'
            abortController.abort()
            throw new Error(failure)
          }
          responseText = next.text
          responseBytes = next.bytes
          emit({ type: 'delta', modelId: model.id, text: event.text })
        }
        else if (event.type === 'completed') usage = event.usage
        else if (event.type === 'error') failure = event.code
      })
      responseText = consumed.text || responseText
      usage = consumed.usage ?? usage
      if (failure) throw new Error(failure)
      if (!responseText.trim()) throw new Error('PROVIDER_EMPTY_RESPONSE')
    } catch (error) {
      abortController.abort()
      failure = error instanceof Error && /^[A-Z0-9_]+$/.test(error.message) ? error.message : 'PROVIDER_REQUEST_FAILED'
    }
    if (usage) {
      inputTokens = BigInt(usage.inputTokens)
      outputTokens = BigInt(usage.outputTokens)
      cachedInputTokens = usage.cachedInputTokens === undefined ? null : BigInt(usage.cachedInputTokens)
      reasoningTokens = usage.reasoningTokens === undefined ? null : BigInt(usage.reasoningTokens)
      estimated = false
    } else if (responseText) {
      outputTokens = estimateTokenUnits(responseText)
    }

    const estimatedCost = usage ? estimateProviderTokenCost(usage.inputTokens, usage.outputTokens, model.inputPricePerMTok, model.outputPricePerMTok) : null
    const modelCost = usage?.providerCostUsd !== undefined
      ? new Prisma.Decimal(usage.providerCostUsd)
      : estimatedCost !== null ? new Prisma.Decimal(estimatedCost) : null
    let persistedResultId: string | null = null
    try {
      persistedResultId = await db.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM users WHERE id = ${user.id} FOR UPDATE`
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${user.id}, 0))::text`
        await tx.usageReservation.deleteMany({ where: { requestId, userId: user.id } })
        await tx.usageRecord.create({
          data: {
            requestId,
            userId: user.id,
            modelId: model.id,
            providerKey: model.provider.key,
            providerModelId: model.providerModelId,
            inputTokens,
            outputTokens: failure && !responseText && !usage ? BigInt(0) : outputTokens,
            cachedInputTokens,
            reasoningTokens,
            tokenCountsEstimated: estimated,
            providerCost: failure && !responseText && !usage ? null : modelCost,
            providerCostCurrency: modelCost ? (usage?.providerCostUsd !== undefined ? 'USD' : model.provider.costCurrency) : null,
            billableUnits: inputTokens + outputTokens,
            platformBillingExempt: owner,
            latencyMs: Date.now() - startedAt,
            success: !failure,
          },
        })
        const resultData = {
            comparisonRunId,
            modelId: model.id,
            providerKey: model.provider.key,
            providerModelId: model.providerModelId,
            modelName: model.displayName,
            providerName: model.provider.name,
            responseText,
            status: failure ? 'ERROR' as const : 'SUCCESS' as const,
            error: failure || null,
            inputTokens,
            outputTokens: failure && !responseText && !usage ? BigInt(0) : outputTokens,
            cachedInputTokens,
            reasoningTokens,
            tokenCountsEstimated: estimated,
            providerCost: failure && !responseText && !usage ? null : modelCost,
            providerCostCurrency: modelCost ? (usage?.providerCostUsd !== undefined ? 'USD' : model.provider.costCurrency) : null,
            latencyMs: Date.now() - startedAt,
            platformBillingExempt: owner,
        }
        const { comparisonRunId: runId, providerKey, providerModelId, ...resultUpdate } = resultData
      const savedResult = await tx.comparisonResult.upsert({
          where: {
            comparisonRunId_providerKey_providerModelId: { comparisonRunId: runId, providerKey, providerModelId },
          },
          create: resultData,
          update: resultUpdate,
        })
      return savedResult.id
      })
    } catch {
      failure = failure || 'USAGE_RECORD_FAILED'
    }

    const result = {
      comparisonId: comparisonRunId,
      resultId: persistedResultId ?? undefined,
      modelId: model.id,
      model: model.displayName,
      provider: model.provider.name,
      text: responseText,
      status: failure ? 'ERROR' : 'SUCCESS',
      error: failure || null,
      latencyMs: Date.now() - startedAt,
      usage: { inputTokens: Number(inputTokens), outputTokens: Number(outputTokens), estimated },
      providerCost: modelCost?.toString() ?? null,
      providerCostCurrency: modelCost ? (usage?.providerCostUsd !== undefined ? 'USD' : model.provider.costCurrency) : null,
      platformBillingExempt: owner,
    }
    emit({ type: 'result', result })
    return result
      }))
      emit({ type: 'done' })
      } catch {
        emit({ type: 'error', error: 'COMPARISON_FAILED' })
      }
      try { controller.close() } catch { /* Stream already canceled. */ }
    },
    cancel(reason) {
      comparisonAbortController.abort(reason)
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

