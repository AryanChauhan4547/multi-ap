import { USAGE_FEATURES, type UsageFeature } from '@/lib/usage-features'
import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/current-user'
import { hasPlatformAccess, isOwnerAccount, isPlatformBillingExempt } from '@/lib/access-control'
import { getPrisma } from '@/lib/prisma'
import { isTrustedSameOriginRead } from '@/lib/http-security'
import { getCachedOperationalModels } from '@/lib/server-cache'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: { 'cache-control': 'no-store' } })
}

export async function GET(request: Request) {
  if (!isTrustedSameOriginRead(request)) return jsonError('Request origin rejected.', 403)

  const user = await getCurrentUser()
  if (!user) return jsonError('Authentication required.', 401)
  if (!hasPlatformAccess(user)) return jsonError('An active subscription or trial is required.', 402)

  const db = getPrisma()
  const now = new Date()
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
  const nextMonthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1))

  const subscription = user.subscriptions[0]
  const plan = subscription?.plan
  const allowance = plan?.monthlyTokenAllowance ?? (isPlatformBillingExempt(user) ? null : null)
  const isOwner = isOwnerAccount(user)

  // Aggregate usage and active reservations for current period (single grouped feature query — zero N+1)
  const [usageAgg, byModel, byProvider, byFeatureRows, reservationsAgg, cachedModels] = await Promise.all([
    db.usageRecord.aggregate({
      where: { userId: user.id, createdAt: { gte: monthStart, lt: nextMonthStart } },
      _sum: { billableUnits: true, inputTokens: true, outputTokens: true, cachedInputTokens: true, reasoningTokens: true, providerCost: true },
      _count: { _all: true },
    }),
    db.usageRecord.groupBy({
      by: ['modelId'],
      where: { userId: user.id, createdAt: { gte: monthStart, lt: nextMonthStart } },
      _sum: { billableUnits: true, inputTokens: true, outputTokens: true, cachedInputTokens: true, reasoningTokens: true, providerCost: true },
      _count: { _all: true },
      orderBy: { _sum: { billableUnits: 'desc' } },
      take: 50,
    }),
    db.usageRecord.groupBy({
      by: ['providerKey'],
      where: { userId: user.id, createdAt: { gte: monthStart, lt: nextMonthStart } },
      _sum: { billableUnits: true, inputTokens: true, outputTokens: true, providerCost: true },
      _count: { _all: true },
      orderBy: { _sum: { billableUnits: 'desc' } },
    }),
    db.$queryRaw<Array<{ feature: string; billable_units: bigint | null; provider_cost: string | null; req_count: bigint }>>`
      SELECT
        CASE
          WHEN request_id LIKE 'image:%' THEN 'image'
          WHEN request_id LIKE 'video:%' THEN 'video'
          ELSE 'other'
        END AS feature,
        COALESCE(SUM(billable_units), 0) AS billable_units,
        SUM(provider_cost)::text AS provider_cost,
        COUNT(*)::bigint AS req_count
      FROM usage_records
      WHERE user_id = ${user.id}
        AND created_at >= ${monthStart}
        AND created_at < ${nextMonthStart}
      GROUP BY 1
    `,
    db.usageReservation.aggregate({
      where: { userId: user.id, createdAt: { gte: monthStart }, expiresAt: { gt: now } },
      _sum: { reservedUnits: true },
      _count: { _all: true },
    }),
    getCachedOperationalModels(),
  ])

  const featureRowMap = new Map(byFeatureRows.map((r) => [r.feature, r]))
  const byFeature = (Object.keys(USAGE_FEATURES) as UsageFeature[]).map((feature) => {
    const row = featureRowMap.get(feature)
    return {
      feature,
      label: USAGE_FEATURES[feature],
      _sum: {
        billableUnits: row?.billable_units ?? BigInt(0),
        providerCost: row?.provider_cost ?? null,
      },
      _count: { _all: Number(row?.req_count ?? BigInt(0)) },
    }
  })

  // Resolve model names from cached operational catalog first; query DB only for missing legacy IDs
  const modelMap = new Map<string, { id: string; displayName: string; provider: { key: string; name: string } }>(
    cachedModels.map((m) => [m.id, { id: m.id, displayName: m.displayName, provider: { key: m.provider.key, name: m.provider.name } }]),
  )
  const missingModelIds = [...new Set(byModel.map(m => m.modelId).filter((id): id is string => id !== null && !modelMap.has(id)))]
  if (missingModelIds.length > 0) {
    const missingModels = await db.aIModel.findMany({
      where: { id: { in: missingModelIds } },
      select: { id: true, displayName: true, provider: { select: { key: true, name: true } } },
    })
    for (const m of missingModels) modelMap.set(m.id, m)
  }

  const used = usageAgg._sum.billableUnits ?? BigInt(0)
  const reserved = reservationsAgg._sum.reservedUnits ?? BigInt(0)
  const remaining = allowance !== null ? allowance - used - reserved : null
  const percentUsed = allowance !== null && allowance > 0 ? Number(used) / Number(allowance) * 100 : null
  const isOverAllowance = allowance !== null && used + reserved > allowance

  // Current period end from subscription
  const periodEndsAt = nextMonthStart

  // Cost in user's plan currency
  let totalCostMinor: number | null = null
  if (usageAgg._sum.providerCost !== null && usageAgg._sum.providerCost !== undefined) {
    const cost = usageAgg._sum.providerCost
    // providerCost is in provider's currency (usually USD). Convert if needed.
    // For now, return the USD amount and plan currency separately.
    totalCostMinor = Math.round(Number(cost) * 100) // convert to minor units for display
  }

  return NextResponse.json({
    period: {
      start: monthStart.toISOString(),
      end: periodEndsAt.toISOString(),
    },
    allowance: allowance?.toString() ?? null,
    used: used.toString(),
    reserved: reserved.toString(),
    remaining: remaining?.toString() ?? null,
    percentUsed: percentUsed ?? null,
    isOverAllowance,
    isUnlimited: allowance === null,
    isOwner,
    requestCount: usageAgg._count._all,
    tokens: {
      input: usageAgg._sum.inputTokens?.toString() ?? '0',
      output: usageAgg._sum.outputTokens?.toString() ?? '0',
      cachedInput: usageAgg._sum.cachedInputTokens?.toString() ?? '0',
      reasoning: usageAgg._sum.reasoningTokens?.toString() ?? '0',
    },
    cost: {
      amount: totalCostMinor,
      currency: 'USD',
    },
    byModel: byModel.map(m => {
      const model = m.modelId ? modelMap.get(m.modelId) : null
      return {
        modelId: m.modelId,
        modelName: model?.displayName ?? m.modelId ?? 'Unknown',
        providerKey: model?.provider.key ?? 'unknown',
        providerName: model?.provider.name ?? 'Unknown',
        billableUnits: m._sum.billableUnits?.toString() ?? '0',
        inputTokens: m._sum.inputTokens?.toString() ?? '0',
        outputTokens: m._sum.outputTokens?.toString() ?? '0',
        cachedInputTokens: m._sum.cachedInputTokens?.toString() ?? '0',
        reasoningTokens: m._sum.reasoningTokens?.toString() ?? '0',
        providerCost: m._sum.providerCost?.toString() ?? null,
        requestCount: m._count._all,
      }
    }),
    byProvider: byProvider.map(p => ({
      providerKey: p.providerKey,
      billableUnits: p._sum.billableUnits?.toString() ?? '0',
      inputTokens: p._sum.inputTokens?.toString() ?? '0',
      outputTokens: p._sum.outputTokens?.toString() ?? '0',
      providerCost: p._sum.providerCost?.toString() ?? null,
      requestCount: p._count._all,
    })),
    byFeature: byFeature.map(f => ({
      feature: f.feature,
      label: f.label,
      billableUnits: f._sum.billableUnits?.toString() ?? '0',
      providerCost: f._sum.providerCost?.toString() ?? null,
      requestCount: f._count._all,
    })),
    reservations: {
      count: reservationsAgg._count._all,
      reservedUnits: reservationsAgg._sum.reservedUnits?.toString() ?? '0',
    },
  }, { headers: { 'cache-control': 'no-store' } })
}