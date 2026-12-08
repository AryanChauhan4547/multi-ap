import { redirect } from 'next/navigation'
import { getAdminViewerContext } from '@/lib/admin-auth'
import { hasAdminPermission } from '@/lib/admin-permissions'
import { getPrisma } from '@/lib/prisma'
import { AdminNotificationsClient } from '@/components/admin/admin-notifications-client'

export const dynamic = 'force-dynamic'

export default async function AdminNotificationsPage() {
  const ctx = await getAdminViewerContext()
  if (!ctx) redirect('/auth/signin?callbackUrl=/admin/notifications')
  if (!hasAdminPermission(ctx.permissions, 'notifications.write')) redirect('/admin')

  const db = getPrisma()
  const notifications = await db.notification.findMany({
    orderBy: { createdAt: 'desc' },
    take: 60,
    select: {
      id: true,
      userId: true,
      title: true,
      body: true,
      category: true,
      severity: true,
      isActive: true,
      createdAt: true,
      user: { select: { email: true } },
      createdBy: { select: { email: true } },
      _count: { select: { reads: true } },
    },
  })

  return (
    <AdminNotificationsClient
      initialItems={notifications.map((n) => ({
        id: n.id,
        userId: n.userId,
        targetEmail: n.user?.email ?? null,
        title: n.title,
        body: n.body,
        category: n.category,
        severity: n.severity,
        isActive: n.isActive,
        createdAt: n.createdAt.toISOString(),
        createdByEmail: n.createdBy?.email ?? 'System',
        readCount: n._count.reads,
      }))}
    />
  )
}
