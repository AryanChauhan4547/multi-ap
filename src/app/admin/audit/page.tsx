import { redirect } from 'next/navigation'
import { getAdminViewerContext } from '@/lib/admin-auth'
import { hasAdminPermission } from '@/lib/admin-permissions'
import { getPrisma } from '@/lib/prisma'
import { AdminAuditClient } from '@/components/admin/admin-audit-client'

export const dynamic = 'force-dynamic'

export default async function AdminAuditPage() {
  const ctx = await getAdminViewerContext()
  if (!ctx) redirect('/auth/signin?callbackUrl=/admin/audit')
  if (!hasAdminPermission(ctx.permissions, 'audit.read')) redirect('/admin')

  const db = getPrisma()
  const [logs, total] = await Promise.all([
    db.auditLog.findMany({
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 50,
      select: {
        id: true,
        action: true,
        targetType: true,
        targetId: true,
        metadata: true,
        createdAt: true,
        actor: { select: { email: true, role: true } },
      },
    }),
    db.auditLog.count(),
  ])

  return (
    <AdminAuditClient
      initialTotal={total}
      initialLogs={logs.map((l) => ({
        id: l.id,
        actorEmail: l.actor?.email ?? 'System',
        actorRole: l.actor?.role ?? null,
        action: l.action,
        targetType: l.targetType,
        targetId: l.targetId,
        metadata: l.metadata,
        createdAt: l.createdAt.toISOString(),
      }))}
    />
  )
}
