import { notFound, redirect } from 'next/navigation'
import { getAdminViewerContext } from '@/lib/admin-auth'
import { hasAdminPermission } from '@/lib/admin-permissions'
import { getPrisma } from '@/lib/prisma'
import { canManageUserTarget } from '@/lib/user-admin-policy'
import { readUserTelemetryRecord } from '@/lib/user-telemetry'
import { AdminUserDetailClient } from '@/components/admin/admin-user-detail-client'

export const dynamic = 'force-dynamic'

export default async function AdminUserDetailPage({
  params,
}: {
  params: Promise<{ userId: string }>
}) {
  const ctx = await getAdminViewerContext()
  if (!ctx) redirect('/auth/signin?callbackUrl=/admin/users')
  if (!hasAdminPermission(ctx.permissions, 'users.read')) redirect('/admin')

  const { userId } = await params
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(userId)) notFound()

  const db = getPrisma()
  const now = new Date()
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))

  const [target, usageMonth, activeReservations, creditAdjMonth, creditHistory, auditLogs, tickets, telemetry] =
    await Promise.all([
      db.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          name: true,
          email: true,
          emailVerified: true,
          role: true,
          isActive: true,
          billingExempt: true,
          sessionVersion: true,
          trialStartedAt: true,
          ageVerified: true,
          ageConsentGiven: true,
          createdAt: true,
          accounts: { select: { provider: true, type: true } },
          subscriptions: {
            orderBy: { createdAt: 'desc' },
            take: 10,
            select: {
              id: true,
              status: true,
              billingInterval: true,
              paymentProvider: true,
              trialEndsAt: true,
              currentPeriodEndsAt: true,
              cancelAtPeriodEnd: true,
              createdAt: true,
              plan: { select: { id: true, key: true, name: true, monthlyTokenAllowance: true } },
            },
          },
          _count: {
            select: {
              conversations: true,
              usageRecords: true,
              comparisonRuns: true,
              experts: true,
              knowledgeBases: true,
              supportTickets: true,
            },
          },
        },
      }),
      db.usageRecord.aggregate({
        where: { userId, createdAt: { gte: monthStart } },
        _sum: { billableUnits: true, inputTokens: true, outputTokens: true, providerCost: true },
        _count: { _all: true },
      }),
      db.usageReservation.aggregate({
        where: { userId, expiresAt: { gt: now } },
        _sum: { reservedUnits: true },
        _count: { _all: true },
      }),
      db.creditAdjustment.aggregate({
        where: { userId, periodStart: monthStart },
        _sum: { deltaUnits: true },
      }),
      db.creditAdjustment.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 15,
        select: {
          id: true,
          deltaUnits: true,
          periodStart: true,
          reason: true,
          createdAt: true,
          actor: { select: { email: true } },
        },
      }),
      db.auditLog.findMany({
        where: { OR: [{ actorId: userId }, { targetId: userId }] },
        orderBy: { createdAt: 'desc' },
        take: 20,
        select: {
          id: true,
          action: true,
          targetType: true,
          targetId: true,
          createdAt: true,
          actor: { select: { email: true } },
        },
      }),
      db.supportTicket.findMany({
        where: { userId },
        orderBy: { updatedAt: 'desc' },
        take: 10,
        select: { id: true, subject: true, status: true, priority: true, updatedAt: true },
      }),
      readUserTelemetryRecord(db, userId),
    ])

  if (!target) notFound()

  return (
    <AdminUserDetailClient
      isOwner={ctx.isOwner}
      canAdjustCredits={hasAdminPermission(ctx.permissions, 'credits.write')}
      initialData={{
        user: {
          ...target,
          emailVerified: target.emailVerified?.toISOString() ?? null,
          trialStartedAt: target.trialStartedAt?.toISOString() ?? null,
          createdAt: target.createdAt.toISOString(),
          subscriptions: target.subscriptions.map((s) => ({
            ...s,
            trialEndsAt: s.trialEndsAt?.toISOString() ?? null,
            currentPeriodEndsAt: s.currentPeriodEndsAt?.toISOString() ?? null,
            createdAt: s.createdAt.toISOString(),
            plan: {
              ...s.plan,
              monthlyTokenAllowance: s.plan.monthlyTokenAllowance?.toString() ?? null,
            },
          })),
          canManage: ctx.isOwner
            ? canManageUserTarget(ctx.user.id, target)
            : hasAdminPermission(ctx.permissions, 'users.write') &&
              target.role === 'USER' &&
              canManageUserTarget(ctx.user.id, target),
        },
        usage: {
          monthStart: monthStart.toISOString(),
          requests: usageMonth._count._all,
          billableUnits: (usageMonth._sum.billableUnits ?? BigInt(0)).toString(),
          inputTokens: (usageMonth._sum.inputTokens ?? BigInt(0)).toString(),
          outputTokens: (usageMonth._sum.outputTokens ?? BigInt(0)).toString(),
          providerCost: usageMonth._sum.providerCost?.toString() ?? '0',
          activeReservations: activeReservations._count._all,
          reservedUnits: (activeReservations._sum.reservedUnits ?? BigInt(0)).toString(),
          creditAdjustmentsMonth: (creditAdjMonth._sum.deltaUnits ?? BigInt(0)).toString(),
        },
        creditHistory: creditHistory.map((c) => ({
          id: c.id,
          deltaUnits: c.deltaUnits.toString(),
          periodStart: c.periodStart.toISOString(),
          reason: c.reason,
          createdAt: c.createdAt.toISOString(),
          actorEmail: c.actor?.email ?? 'System',
        })),
        auditLogs: auditLogs.map((l) => ({
          id: l.id,
          action: l.action,
          targetType: l.targetType,
          targetId: l.targetId,
          createdAt: l.createdAt.toISOString(),
          actorEmail: l.actor?.email ?? 'System',
        })),
        tickets: tickets.map((t) => ({
          ...t,
          updatedAt: t.updatedAt.toISOString(),
        })),
        telemetry,
      }}
    />
  )
}
