import { NextResponse } from 'next/server'
import { requireAdminDelegatedAccess } from '@/lib/admin-guard'
import { getPrisma } from '@/lib/prisma'
import { Prisma } from '@/generated/prisma/client'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const authz = await requireAdminDelegatedAccess(request, 'analytics.read', 'admin-dashboard-stats')
  if (!authz.ok) return authz.response

  const db = getPrisma()
  const now = new Date()
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)

  try {
    const [
      totalUsers,
      activeUsers,
      activeSubscriptions,
      providerSpend,
      errorCount,
      totalRequests,
      topModelsRaw,
    ] = await Promise.all([
      db.user.count(),
      db.user.count({
        where: {
          updatedAt: { gte: thirtyDaysAgo },
          isActive: true,
        },
      }),
      db.subscription.count({
        where: {
          status: { in: ['ACTIVE', 'TRIALING'] },
          OR: [
            { trialEndsAt: { gt: now } },
            { currentPeriodEndsAt: { gt: now } },
          ],
        },
      }),
      db.usageRecord.groupBy({
        by: ['providerKey', 'providerCostCurrency'],
        where: { createdAt: { gte: thirtyDaysAgo }, providerCost: { not: null } },
        _sum: { providerCost: true },
        _count: true,
      }),
      db.usageRecord.count({
        where: { createdAt: { gte: thirtyDaysAgo }, success: false },
      }),
      db.usageRecord.count({
        where: { createdAt: { gte: thirtyDaysAgo } },
      }),
      // Use raw query for top models with snake_case DB columns
      db.$queryRaw<Array<{ modelId: string | null; providerKey: string; count: bigint }>>`
        SELECT "model_id" AS "modelId", "provider_key" AS "providerKey", COUNT(*) AS count
        FROM "usage_records"
        WHERE "created_at" >= ${thirtyDaysAgo}
        GROUP BY "model_id", "provider_key"
        ORDER BY count DESC
        LIMIT 10
      `,
    ])

    // Calculate MRR from active subscriptions
    const subscriptionsWithPlans = await db.subscription.findMany({
      where: {
        status: { in: ['ACTIVE', 'TRIALING'] },
        OR: [
          { trialEndsAt: { gt: now } },
          { currentPeriodEndsAt: { gt: now } },
        ],
      },
      include: { plan: true },
    })

    let mrr = 0
    for (const sub of subscriptionsWithPlans) {
      if (sub.plan) {
        const price = sub.billingInterval === 'YEARLY' ? sub.plan.yearlyPriceMinor : sub.plan.monthlyPriceMinor
        if (price && sub.billingInterval === 'YEARLY') {
          mrr += price / 12
        } else if (price) {
          mrr += price
        }
      }
    }

    // Total usage requests in last 30 days
    const totalUsage = totalRequests

    // Provider costs
    const providerCosts = providerSpend.reduce((sum, item) => {
      const cost = Number(item._sum.providerCost ?? 0)
      return sum + cost
    }, 0)

    // Error rate
    const errorRate = totalRequests > 0 ? errorCount / totalRequests : 0

    // Top models with display names
    const modelIds = topModelsRaw.map((m) => m.modelId).filter(Boolean) as string[]
    const models = await db.aIModel.findMany({
      where: { id: { in: modelIds } },
      select: { id: true, displayName: true, provider: { select: { name: true } } },
    })
    const modelMap = new Map(models.map((m) => [m.id, `${m.displayName} (${m.provider.name})`]))

    const topModels = topModelsRaw.map((m) => ({
      model: m.modelId ? modelMap.get(m.modelId) ?? `${m.providerKey}:${m.modelId}` : 'Unknown',
      count: Number(m.count),
    }))

    return NextResponse.json({
      totalUsers,
      activeUsers,
      activeSubscriptions,
      mrr: Math.round(mrr),
      totalUsage,
      providerCosts,
      errorRate,
      topModels,
    }, { headers: { 'cache-control': 'no-store' } })
  } catch {
    return NextResponse.json({ error: 'Could not compute dashboard stats.' }, { status: 503, headers: { 'cache-control': 'no-store' } })
  }
}
