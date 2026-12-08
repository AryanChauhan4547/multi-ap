import { redirect } from 'next/navigation'
import { getAdminViewerContext } from '@/lib/admin-auth'
import { hasAdminPermission } from '@/lib/admin-permissions'
import { getPrisma } from '@/lib/prisma'
import { AdminSubscriptionsClient } from '@/components/admin/admin-subscriptions-client'

export const dynamic = 'force-dynamic'

export default async function AdminSubscriptionsPage() {
  const ctx = await getAdminViewerContext()
  if (!ctx) redirect('/auth/signin?callbackUrl=/admin/subscriptions')
  if (!hasAdminPermission(ctx.permissions, 'billing.read')) redirect('/admin')

  const db = getPrisma()
  const [subscriptions, total, counts] = await Promise.all([
    db.subscription.findMany({
      orderBy: [{ createdAt: 'desc' }],
      take: 60,
      select: {
        id: true,
        status: true,
        billingInterval: true,
        paymentProvider: true,
        providerSubscriptionId: true,
        trialEndsAt: true,
        currentPeriodEndsAt: true,
        cancelAtPeriodEnd: true,
        createdAt: true,
        user: { select: { id: true, name: true, email: true } },
        plan: {
          select: {
            id: true,
            key: true,
            name: true,
            currency: true,
            monthlyPriceMinor: true,
            yearlyPriceMinor: true,
          },
        },
      },
    }),
    db.subscription.count(),
    db.subscription.groupBy({ by: ['status'], _count: { _all: true } }),
  ])

  return (
    <AdminSubscriptionsClient
      initialTotal={total}
      statusCounts={Object.fromEntries(counts.map((c) => [c.status, c._count._all]))}
      canWrite={hasAdminPermission(ctx.permissions, 'billing.write')}
      initialSubscriptions={subscriptions.map((s) => ({
        ...s,
        trialEndsAt: s.trialEndsAt?.toISOString() ?? null,
        currentPeriodEndsAt: s.currentPeriodEndsAt?.toISOString() ?? null,
        createdAt: s.createdAt.toISOString(),
      }))}
    />
  )
}
