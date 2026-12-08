import { jsonNoStore, requireAdminApi } from '@/lib/admin-auth'
import { getPrisma } from '@/lib/prisma'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const authz = await requireAdminApi({
    request,
    permission: 'audit.read',
    isRead: true,
    rateLimitScope: 'admin-audit-logs',
    rateLimitMax: 120,
  })
  if ('response' in authz) return authz.response

  const url = new URL(request.url)
  const action = url.searchParams.get('action')?.trim() ?? ''
  const targetId = url.searchParams.get('targetId')?.trim() ?? ''
  const q = url.searchParams.get('q')?.trim() ?? ''
  const skip = Math.max(0, Number.parseInt(url.searchParams.get('skip') ?? '0', 10) || 0)
  const limit = Math.min(100, Math.max(1, Number.parseInt(url.searchParams.get('limit') ?? '50', 10) || 50))

  const where: Record<string, unknown> = {}
  if (action) where.action = { contains: action, mode: 'insensitive' as const }
  if (targetId) where.targetId = targetId
  if (q) {
    where.OR = [
      { action: { contains: q, mode: 'insensitive' as const } },
      { targetType: { contains: q, mode: 'insensitive' as const } },
      { targetId: { contains: q, mode: 'insensitive' as const } },
      { actor: { email: { contains: q, mode: 'insensitive' as const } } },
    ]
  }

  const db = getPrisma()
  const [logs, total] = await Promise.all([
    db.auditLog.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip,
      take: limit,
      select: {
        id: true,
        actorId: true,
        action: true,
        targetType: true,
        targetId: true,
        metadata: true,
        createdAt: true,
        actor: { select: { email: true, role: true } },
      },
    }),
    db.auditLog.count({ where }),
  ])

  return jsonNoStore({
    logs: logs.map((l) => ({
      id: l.id,
      actorId: l.actorId,
      actorEmail: l.actor?.email ?? 'System',
      actorRole: l.actor?.role ?? null,
      action: l.action,
      targetType: l.targetType,
      targetId: l.targetId,
      metadata: l.metadata,
      createdAt: l.createdAt.toISOString(),
    })),
    total,
  })
}
