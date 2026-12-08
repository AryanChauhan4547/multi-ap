import { NextResponse } from 'next/server'
import { getPrisma } from '@/lib/prisma'
import { jsonNoStore, requireAdminApi } from '@/lib/admin-auth'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const authz = await requireAdminApi({
    request,
    permission: 'analytics.read',
    isRead: true,
    rateLimitScope: 'admin-overview-read',
    rateLimitMax: 180,
  })
  if ('response' in authz) return authz.response

  const db = getPrisma()
  const now = new Date()
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
  const fourteenDaysAgo = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000)
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)

  const [
    totalUsers,
    activeUsers,
    verifiedUsers,
    newUsers7d,
    activeSubs,
    trialingSubs,
    pastDueSubs,
    usage30d,
    usageSuccess30d,
    activeReservations,
    providerSpend,
    operationalProviders,
    operationalModels,
    openTickets,
    enabledFlags,
    activeGuestSessions,
    recentAudit,
    dailyUsageRows,
    dailyUserRows,
  ] = await Promise.all([
    db.user.count(),
    db.user.count({ where: { isActive: true } }),
    db.user.count({ where: { emailVerified: { not: null } } }),
    db.user.count({ where: { createdAt: { gte: sevenDaysAgo } } }),
    db.subscription.count({ where: { status: 'ACTIVE', currentPeriodEndsAt: { gt: now } } }),
    db.subscription.count({ where: { status: 'TRIALING', trialEndsAt: { gt: now } } }),
    db.subscription.count({ where: { status: 'PAST_DUE' } }),
    db.usageRecord.aggregate({
      where: { createdAt: { gte: thirtyDaysAgo } },
      _sum: { billableUnits: true, inputTokens: true, outputTokens: true },
      _count: { _all: true },
    }),
    db.usageRecord.count({ where: { createdAt: { gte: thirtyDaysAgo }, success: true } }),
    db.usageReservation.aggregate({
      where: { expiresAt: { gt: now } },
      _sum: { reservedUnits: true },
      _count: { _all: true },
    }),
    db.usageRecord.groupBy({
      by: ['providerKey', 'providerCostCurrency'],
      where: { createdAt: { gte: thirtyDaysAgo }, providerCost: { not: null } },
      _sum: { providerCost: true },
      _count: { _all: true },
      orderBy: { _sum: { providerCost: 'desc' } },
    }),
    db.provider.count({ where: { status: 'OPERATIONAL' } }),
    db.aIModel.count({ where: { status: 'OPERATIONAL', provider: { status: 'OPERATIONAL' } } }),
    db.supportTicket.count({ where: { status: { in: ['open', 'in_progress', 'waiting_user'] } } }),
    db.featureFlag.count({ where: { enabled: true } }),
    db.guestSession.count({ where: { expiresAt: { gt: now }, blocked: false } }),
    db.auditLog.findMany({
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 10,
      select: {
        id: true,
        action: true,
        targetType: true,
        targetId: true,
        createdAt: true,
        actor: { select: { email: true } },
      },
    }),
    db.$queryRaw<Array<{ day: string; requests: bigint; tokens: bigint }>>`
      SELECT TO_CHAR(DATE_TRUNC('day', created_at AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS day,
             COUNT(*)::bigint AS requests,
             COALESCE(SUM(billable_units), 0)::bigint AS tokens
      FROM usage_records
      WHERE created_at >= ${fourteenDaysAgo}
      GROUP BY 1
      ORDER BY 1 ASC
    `,
    db.$queryRaw<Array<{ day: string; signups: bigint }>>`
      SELECT TO_CHAR(DATE_TRUNC('day', created_at AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS day,
             COUNT(*)::bigint AS signups
      FROM users
      WHERE created_at >= ${fourteenDaysAgo}
      GROUP BY 1
      ORDER BY 1 ASC
    `,
  ])

  const totalRequests30d = usage30d._count._all
  const successRate30d = totalRequests30d > 0 ? Math.round((usageSuccess30d / totalRequests30d) * 1000) / 10 : null

  return jsonNoStore({
    kpis: {
      totalUsers,
      activeUsers,
      verifiedUsers,
      suspendedUsers: totalUsers - activeUsers,
      newUsers7d,
      activeSubs,
      trialingSubs,
      pastDueSubs,
      totalRequests30d,
      successRate30d,
      billableUnits30d: (usage30d._sum.billableUnits ?? BigInt(0)).toString(),
      inputTokens30d: (usage30d._sum.inputTokens ?? BigInt(0)).toString(),
      outputTokens30d: (usage30d._sum.outputTokens ?? BigInt(0)).toString(),
      activeReservationCount: activeReservations._count._all,
      activeReservedUnits: (activeReservations._sum.reservedUnits ?? BigInt(0)).toString(),
      operationalProviders,
      operationalModels,
      openTickets,
      enabledFlags,
      activeGuestSessions,
    },
    providerSpend: providerSpend.map((row) => ({
      providerKey: row.providerKey,
      currency: row.providerCostCurrency ?? 'USD',
      totalCost: row._sum.providerCost?.toString() ?? '0',
      requests: row._count._all,
    })),
    gateways: {
      stripeConfigured: Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_WEBHOOK_SECRET),
      razorpayConfigured: Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET),
      credentialEncryptionConfigured: Boolean(process.env.PROVIDER_CREDENTIAL_ENCRYPTION_KEY),
    },
    charts: {
      dailyUsage: dailyUsageRows.map((r) => ({
        day: r.day,
        requests: Number(r.requests),
        tokens: r.tokens.toString(),
      })),
      dailyUsers: dailyUserRows.map((r) => ({
        day: r.day,
        signups: Number(r.signups),
      })),
    },
    recentAudit: recentAudit.map((e) => ({
      id: e.id,
      action: e.action,
      targetType: e.targetType,
      targetId: e.targetId,
      actorEmail: e.actor?.email ?? 'System',
      createdAt: e.createdAt.toISOString(),
    })),
  })
}
