import 'server-only'
import type { PrismaClient } from '@/generated/prisma/client'
import { readGuestPolicy, findGuestSession } from '@/lib/guest-sessions'
import { estimateProviderTokenCost, normalizeProviderUsdCost } from '@/lib/provider-cost'

function usdUnits(value: string): bigint {
  const match = /^(0|[1-9]\d{0,11})(?:\.(\d{1,12}))?$/.exec(value)
  if (!match) throw new Error('GUEST_INVALID_COST')
  return BigInt(match[1]) * BigInt('1000000000000') + BigInt((match[2] ?? '').padEnd(12, '0'))
}

/** Internal reservation only. Caller must enforce actual prompt/output limits before provider invocation. */
export async function reserveGuestRequest(db: PrismaClient, input: {
  token: string; identity: string; secret: string; modelId: string; requestId: string; inputTokens: number; prompt?: string; imageMode?: boolean
}) {
  if (!/^[a-zA-Z0-9_-]{16,128}$/.test(input.requestId)) throw new Error('GUEST_INVALID_REQUEST')
  return db.$transaction(async (tx) => {
    // One global lock covers the spend cap, network/session quotas, and all workers.
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended('omniai-guest-reservations', 0))::text`
    // Prisma's timestamp-with-time-zone raw mapping can lose the server offset.
    const [{ now }] = await tx.$queryRaw<Array<{ now: Date }>>`SELECT clock_timestamp() AT TIME ZONE 'UTC' AS now`
    const policy = await readGuestPolicy(tx)
    if (!policy.enabled) throw new Error('GUEST_MODE_DISABLED')
    const session = await findGuestSession(tx, input.token, input.identity, input.secret, now)
    if (!session) throw new Error('GUEST_SESSION_INVALID')
    if (!Number.isSafeInteger(input.inputTokens) || input.inputTokens < 1 || input.inputTokens > policy.maxInputTokens) throw new Error('GUEST_INPUT_LIMIT')

    const isImageMode = input.imageMode === true
    const allowedModelIds = isImageMode ? policy.imageModelIds : policy.modelIds
    const requestsPerSession = isImageMode ? policy.imageRequestsPerSession : policy.requestsPerSession
    const dailyNetworkLimit = isImageMode ? policy.dailyImageRequestsPerIp : policy.dailyRequestsPerIp
    const spendLimitUsd = isImageMode ? policy.imageSpendLimitUsd : policy.dailySpendLimitUsd

    if (!allowedModelIds.includes(input.modelId)) throw new Error('GUEST_MODEL_DENIED')
    if (requestsPerSession <= 0) throw new Error('GUEST_IMAGE_DISABLED')
    if (session.requestCount >= requestsPerSession) throw new Error('GUEST_REQUEST_LIMIT')

    const dayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
    const storedSession = await tx.guestSession.findUniqueOrThrow({ where: { id: session.id }, select: { ipHash: true } })
    const networkCount = await tx.guestRequest.count({ where: { createdAt: { gte: dayStart }, session: { ipHash: storedSession.ipHash } } })
    if (networkCount >= dailyNetworkLimit) throw new Error('GUEST_NETWORK_LIMIT')
    const active = await tx.guestRequest.count({ where: { sessionId: session.id, status: 'reserved' } })
    if (active >= policy.concurrentRequests) throw new Error('GUEST_CONCURRENCY_LIMIT')

    // For image models, we don't need token pricing - use flat per-image pricing
    let reservedUsd: string
    let providerKey: string
    let providerModelId: string

    if (isImageMode) {
      // Image model pricing - look up AIModel to get provider and providerModelId
      const model = await tx.aIModel.findFirst({
        where: { id: input.modelId, status: 'OPERATIONAL', provider: { status: 'OPERATIONAL' } },
        include: { provider: { select: { key: true, costCurrency: true } } }
      })
      if (!model) throw new Error('GUEST_MODEL_UNAVAILABLE')
      // Use a conservative flat rate for image generation (1 image = $0.02 max)
      reservedUsd = '0.02'
      providerKey = model.provider.key
      providerModelId = model.providerModelId
      // Check spend limit
      const [total] = await tx.$queryRaw<Array<{ amount: string }>>`SELECT COALESCE(SUM(GREATEST(reserved_usd, COALESCE(actual_usd, reserved_usd))), 0)::text AS amount FROM guest_requests WHERE created_at >= ${dayStart}`
      if (usdUnits(total.amount) + usdUnits(reservedUsd) > usdUnits(spendLimitUsd)) throw new Error('GUEST_SPEND_LIMIT')
    } else {
      const model = await tx.aIModel.findFirst({ where: { id: input.modelId, status: 'OPERATIONAL', provider: { status: 'OPERATIONAL', costCurrency: 'USD' } }, include: { provider: { select: { key: true } } } })
      if (!model || model.inputPricePerMTok === null || model.outputPricePerMTok === null || !model.contextWindow || model.contextWindow < policy.maxInputTokens + policy.maxOutputTokens || !model.maxOutputTokens || model.maxOutputTokens < policy.maxOutputTokens) throw new Error('GUEST_MODEL_UNAVAILABLE')
      // Reserve the entire configured token envelope, including input, conservatively.
      reservedUsd = estimateProviderTokenCost(policy.maxInputTokens, policy.maxOutputTokens, model.inputPricePerMTok, model.outputPricePerMTok) ?? ''
      if (reservedUsd === null) throw new Error('GUEST_MODEL_UNPRICED')
      const [total] = await tx.$queryRaw<Array<{ amount: string }>>`SELECT COALESCE(SUM(GREATEST(reserved_usd, COALESCE(actual_usd, reserved_usd))), 0)::text AS amount FROM guest_requests WHERE created_at >= ${dayStart}`
      if (usdUnits(total.amount) + usdUnits(reservedUsd) > usdUnits(spendLimitUsd)) throw new Error('GUEST_SPEND_LIMIT')
      if (input.prompt !== undefined && (Buffer.byteLength(input.prompt, 'utf8') + 8 > input.inputTokens)) throw new Error('GUEST_INPUT_LIMIT')
      providerKey = model.provider.key
      providerModelId = model.providerModelId
    }

    const reservation = await tx.guestRequest.create({ data: { requestId: input.requestId, sessionId: session.id, modelId: input.modelId, reservedUsd, createdAt: now, prompt: input.prompt, inputTokens: input.inputTokens } })
    await tx.guestSession.update({ where: { id: session.id }, data: { requestCount: { increment: 1 } } })
    return {
      id: reservation.id, sessionId: session.id, reservedUsd, maxOutputTokens: policy.maxOutputTokens,
      inputTokens: input.inputTokens, providerKey, providerModelId,
      capabilities: isImageMode ? {} : (await tx.aIModel.findUnique({ where: { id: input.modelId }, select: { capabilities: true } }))?.capabilities ?? {}, inputPricePerMTok: isImageMode ? '0' : (await tx.aIModel.findUnique({ where: { id: input.modelId }, select: { inputPricePerMTok: true } }))?.inputPricePerMTok?.toString() ?? '0', outputPricePerMTok: isImageMode ? '0' : (await tx.aIModel.findUnique({ where: { id: input.modelId }, select: { outputPricePerMTok: true } }))?.outputPricePerMTok?.toString() ?? '0',
    }
  })
}

/** Do not release reserved cost on timeout or failure; upstream billing may have occurred. */
export type GuestCompletion = {
  responseText: string; success: boolean; errorCode?: string
  inputTokens: number; outputTokens: number; tokenCountsEstimated: boolean
}
export async function finishGuestRequest(db: PrismaClient, reservationId: string, sessionId: string, actualCost: string | null = null, completion?: GuestCompletion) {
  const actualUsd = actualCost === null ? null : normalizeProviderUsdCost(actualCost)
  if (actualCost !== null && actualUsd === null) throw new Error('GUEST_INVALID_COST')
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended('omniai-guest-reservations', 0))::text`
    return tx.guestRequest.updateMany({ where: { id: reservationId, sessionId, status: 'reserved' }, data: { status: 'finished', actualUsd, completedAt: new Date(), ...completion } })
  })
}
