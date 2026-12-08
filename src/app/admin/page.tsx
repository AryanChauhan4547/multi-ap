import { redirect } from 'next/navigation'
import { getAdminViewerContext } from '@/lib/admin-auth'
import { hasAdminPermission } from '@/lib/admin-permissions'
import { getPrisma } from '@/lib/prisma'
import { AdminOverviewClient, type OverviewPayload } from '@/components/admin/admin-overview-client'

export const dynamic = 'force-dynamic'

export default async function AdminPage() {
  const ctx = await getAdminViewerContext()
  if (!ctx) redirect('/auth/signin?callbackUrl=/admin')

  const canReadUsers = ctx.isOwner || hasAdminPermission(ctx.permissions, 'users.read')
  const canReadBilling = ctx.isOwner || hasAdminPermission(ctx.permissions, 'billing.read')
  const canReadAnalytics = ctx.isOwner || hasAdminPermission(ctx.permissions, 'analytics.read')
  const canReadProviders = ctx.isOwner || hasAdminPermission(ctx.permissions, 'providers.read')
  const canReadSupport = ctx.isOwner || hasAdminPermission(ctx.permissions, 'support.read')
  const canReadFlags = ctx.isOwner || hasAdminPermission(ctx.permissions, 'feature_flags.write')
  const canReadGuests = ctx.isOwner || hasAdminPermission(ctx.permissions, 'guests.read')
  const canReadAudit = ctx.isOwner || hasAdminPermission(ctx.permissions, 'audit.read')
  const canReadSecurity = ctx.isOwner || hasAdminPermission(ctx.permissions, 'security.write')

  const db = getPrisma()
  const now = new Date()
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
  const fourteenDaysAgo = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000)
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)

  const [
    userCounts,
    billingCounts,
    analyticsData,
    providerCounts,
    openTickets,
    enabledFlags,
    activeGuestSessions,
    recentAudit,
  ] = await Promise.all([
    canReadUsers
      ? Promise.all([
          db.user.count(),
          db.user.count({ where: { isActive: true } }),
          db.user.count({ where: { emailVerified: { not: null } } }),
          db.user.count({ where: { createdAt: { gte: sevenDaysAgo } } }),
          db.$queryRaw<Array<{ day: string; signups: bigint }>>`
            SELECT TO_CHAR(DATE_TRUNC('day', created_at AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS day,
                   COUNT(*)::bigint AS signups
            FROM users
            WHERE created_at >= ${fourteenDaysAgo}
            GROUP BY 1
            ORDER BY 1 ASC
          `,
        ])
      : Promise.resolve(null),

    canReadBilling
      ? Promise.all([
          db.subscription.count({ where: { status: 'ACTIVE', currentPeriodEndsAt: { gt: now } } }),
          db.subscription.count({ where: { status: 'TRIALING', trialEndsAt: { gt: now } } }),
          db.subscription.count({ where: { status: 'PAST_DUE' } }),
        ])
      : Promise.resolve(null),

    canReadAnalytics
      ? Promise.all([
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
          db.$queryRaw<Array<{ day: string; requests: bigint; tokens: bigint }>>`
            SELECT TO_CHAR(DATE_TRUNC('day', created_at AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS day,
                   COUNT(*)::bigint AS requests,
                   COALESCE(SUM(billable_units), 0)::bigint AS tokens
            FROM usage_records
            WHERE created_at >= ${fourteenDaysAgo}
            GROUP BY 1
            ORDER BY 1 ASC
          `,
        ])
      : Promise.resolve(null),

    canReadProviders || canReadAnalytics
      ? Promise.all([
          db.provider.count({ where: { status: 'OPERATIONAL' } }),
          db.aIModel.count({ where: { status: 'OPERATIONAL', provider: { status: 'OPERATIONAL' } } }),
        ])
      : Promise.resolve(null),

    canReadSupport
      ? db.supportTicket.count({ where: { status: { in: ['open', 'in_progress', 'waiting_user'] } } })
      : Promise.resolve(null),

    canReadFlags ? db.featureFlag.count({ where: { enabled: true } }) : Promise.resolve(null),

    canReadGuests
      ? db.guestSession.count({ where: { expiresAt: { gt: now }, blocked: false } })
      : Promise.resolve(null),

    canReadAudit
      ? db.auditLog.findMany({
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
        })
      : Promise.resolve(null),
  ])

  const [totalUsers = 0, activeUsers = 0, verifiedUsers = 0, newUsers7d = 0, dailyUserRows = []] =
    userCounts ?? []
  const [activeSubs = 0, trialingSubs = 0, pastDueSubs = 0] = billingCounts ?? []
  const [usage30d, usageSuccess30d = 0, activeReservations, providerSpend = [], dailyUsageRows = []] =
    analyticsData ?? [null, 0, null, [], []]
  const [operationalProviders = 0, operationalModels = 0] = providerCounts ?? []

  const totalRequests30d = usage30d?._count._all ?? 0
  const successRate30d =
    canReadAnalytics && totalRequests30d > 0
      ? Math.round((usageSuccess30d / totalRequests30d) * 1000) / 10
      : null

  const payload: OverviewPayload = {
    access: {
      users: canReadUsers,
      billing: canReadBilling,
      analytics: canReadAnalytics,
      providers: canReadProviders,
      support: canReadSupport,
      flags: canReadFlags,
      guests: canReadGuests,
      audit: canReadAudit,
      security: canReadSecurity,
    },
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
      billableUnits30d: (usage30d?._sum.billableUnits ?? BigInt(0)).toString(),
      inputTokens30d: (usage30d?._sum.inputTokens ?? BigInt(0)).toString(),
      outputTokens30d: (usage30d?._sum.outputTokens ?? BigInt(0)).toString(),
      activeReservationCount: activeReservations?._count._all ?? 0,
      activeReservedUnits: (activeReservations?._sum.reservedUnits ?? BigInt(0)).toString(),
      operationalProviders,
      operationalModels,
      openTickets: openTickets ?? 0,
      enabledFlags: enabledFlags ?? 0,
      activeGuestSessions: activeGuestSessions ?? 0,
    },
    providerSpend: providerSpend.map((row) => ({
      providerKey: row.providerKey,
      currency: row.providerCostCurrency ?? 'USD',
      totalCost: row._sum.providerCost?.toString() ?? '0',
      requests: row._count._all,
    })),
    gateways: {
      stripeConfigured: canReadBilling
        ? Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_WEBHOOK_SECRET)
        : false,
      razorpayConfigured: canReadBilling
        ? Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET)
        : false,
      resendConfigured:
        canReadSecurity || canReadSupport || canReadUsers
          ? Boolean(process.env.RESEND_API_KEY && process.env.RESEND_FROM)
          : false,
      credentialEncryptionConfigured:
        canReadSecurity || canReadProviders
          ? Boolean(process.env.PROVIDER_CREDENTIAL_ENCRYPTION_KEY)
          : false,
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
    recentAudit: (recentAudit ?? []).map((e) => ({
      id: e.id,
      action: e.action,
      targetType: e.targetType,
      targetId: e.targetId,
      actorEmail: e.actor?.email ?? 'System',
      createdAt: e.createdAt.toISOString(),
    })),
  }

  return <AdminOverviewClient data={payload} isOwner={ctx.isOwner} />
}
