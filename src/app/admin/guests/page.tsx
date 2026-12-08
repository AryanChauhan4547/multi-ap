import { redirect } from 'next/navigation'
import { getAdminViewerContext } from '@/lib/admin-auth'
import { hasAdminPermission } from '@/lib/admin-permissions'
import { getPrisma } from '@/lib/prisma'
import { AdminGuestsClient } from '@/components/admin/admin-guests-client'

export const dynamic = 'force-dynamic'

export default async function AdminGuestsPage() {
  const ctx = await getAdminViewerContext()
  if (!ctx) redirect('/auth/signin?callbackUrl=/admin/guests')
  if (!hasAdminPermission(ctx.permissions, 'guests.read')) redirect('/admin')

  const db = getPrisma()
  const now = new Date()
  const dayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))

  const [sessions, todaySpend, activeCount] = await Promise.all([
    db.guestSession.findMany({
      orderBy: { createdAt: 'desc' },
      take: 40,
      select: {
        id: true,
        requestCount: true,
        blocked: true,
        expiresAt: true,
        convertedAt: true,
        createdAt: true,
        convertedUser: { select: { id: true, email: true } },
      },
    }),
    db.guestRequest.aggregate({
      where: { createdAt: { gte: dayStart } },
      _sum: { actualUsd: true },
      _count: { _all: true },
    }),
    db.guestSession.count({ where: { expiresAt: { gt: now }, blocked: false } }),
  ])

  return (
    <AdminGuestsClient
      isOwner={ctx.isOwner}
      canWrite={hasAdminPermission(ctx.permissions, 'guests.write')}
      activeCount={activeCount}
      todayRequests={todaySpend._count._all}
      todayActualUsd={todaySpend._sum.actualUsd?.toString() ?? '0'}
      initialSessions={sessions.map((s) => ({
        ...s,
        expiresAt: s.expiresAt.toISOString(),
        convertedAt: s.convertedAt?.toISOString() ?? null,
        createdAt: s.createdAt.toISOString(),
      }))}
    />
  )
}
