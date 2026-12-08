import { redirect } from 'next/navigation'
import { getAdminViewerContext } from '@/lib/admin-auth'
import { hasAdminPermission } from '@/lib/admin-permissions'
import { getPrisma } from '@/lib/prisma'
import { isTestFixturePlan } from '@/lib/plan-catalog'
import { canManageUserTarget } from '@/lib/user-admin-policy'
import { AdminUsersClient, type ManagedUserRow } from '@/components/admin/admin-users-client'

export const dynamic = 'force-dynamic'

export default async function AdminUsersPage() {
  const ctx = await getAdminViewerContext()
  if (!ctx) redirect('/auth/signin?callbackUrl=/admin/users')
  if (!hasAdminPermission(ctx.permissions, 'users.read')) redirect('/admin')

  const db = getPrisma()
  const [rows, total, plans] = await Promise.all([
    db.user.findMany({
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 25,
      select: {
        id: true,
        name: true,
        email: true,
        emailVerified: true,
        role: true,
        isActive: true,
        billingExempt: true,
        createdAt: true,
        subscriptions: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: {
            status: true,
            trialEndsAt: true,
            currentPeriodEndsAt: true,
            plan: { select: { name: true, key: true } },
          },
        },
        _count: {
          select: { conversations: true, usageRecords: true },
        },
      },
    }),
    db.user.count(),
    db.subscriptionPlan.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
      select: { id: true, key: true, name: true, description: true },
    }),
  ])
  const visiblePlans = plans.filter((p) => !isTestFixturePlan(p)).map(({ id, key, name }) => ({ id, key, name }))

  const initialUsers: ManagedUserRow[] = rows.map((u) => ({
    ...u,
    emailVerified: u.emailVerified?.toISOString() ?? null,
    createdAt: u.createdAt.toISOString(),
    subscriptions: u.subscriptions.map((s) => ({
      ...s,
      trialEndsAt: s.trialEndsAt?.toISOString() ?? null,
      currentPeriodEndsAt: s.currentPeriodEndsAt?.toISOString() ?? null,
    })),
    canManage: ctx.isOwner
      ? canManageUserTarget(ctx.user.id, u)
      : u.role === 'USER' && canManageUserTarget(ctx.user.id, u),
  }))

  const initialNextCursor =
    initialUsers.length === 25 && total > 25 ? (initialUsers.at(-1)?.id ?? null) : null

  return (
    <AdminUsersClient
      actorId={ctx.user.id}
      isOwner={ctx.isOwner}
      canWriteUsers={hasAdminPermission(ctx.permissions, 'users.write')}
      canWriteSubscriptions={hasAdminPermission(ctx.permissions, 'billing.write')}
      initialUsers={initialUsers}
      initialTotal={total}
      initialNextCursor={initialNextCursor}
      plans={visiblePlans}
    />
  )
}
