import { z } from 'zod'
import { isOwnerAccount } from '@/lib/access-control'
import { jsonNoStore, requireAdminApi } from '@/lib/admin-auth'
import { sanitizeDelegatedPermissions } from '@/lib/admin-permissions'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { getPrisma } from '@/lib/prisma'
import { canManageUserTarget } from '@/lib/user-admin-policy'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const grantSchema = z.object({
  permissions: z.array(z.string()).max(30),
  note: z.string().trim().max(300).optional().nullable(),
}).strict()

export async function PUT(request: Request, context: { params: Promise<{ userId: string }> }) {
  const authz = await requireAdminApi({
    request,
    permission: 'rbac.manage',
    isRead: false,
    rateLimitScope: 'admin-rbac-grant',
    rateLimitMax: 60,
  })
  if ('response' in authz) return authz.response
  if (!authz.context.isOwner || !isOwnerAccount(authz.context.user)) {
    return jsonNoStore({ error: 'Only the configured Super Admin Owner can grant admin permissions.' }, 403)
  }

  const { userId } = await context.params
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(userId)) return jsonNoStore({ error: 'User not found.' }, 404)

  const body = await readBoundedJsonRequest(request, 8192)
  if (!body.ok) return jsonNoStore({ error: 'Invalid permission grant request.' }, 400)

  const parsed = grantSchema.safeParse(body.value)
  if (!parsed.success) return jsonNoStore({ error: 'Provide a valid permissions array.' }, 400)

  const sanitized = sanitizeDelegatedPermissions(parsed.data.permissions)
  const db = getPrisma()

  try {
    const result = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`
      const target = await tx.user.findUnique({
        where: { id: userId },
        select: { id: true, email: true, role: true, isActive: true },
      })
      if (!target) throw new Error('USER_NOT_FOUND')
      if (!canManageUserTarget(authz.context.user.id, target)) throw new Error('USER_PROTECTED')
      if (target.role !== 'ADMIN') throw new Error('NOT_ADMIN_ROLE')

      const grant = await tx.adminPermissionGrant.upsert({
        where: { userId: target.id },
        create: {
          userId: target.id,
          permissions: sanitized,
          note: parsed.data.note ?? null,
          grantedById: authz.context.user.id,
        },
        update: {
          permissions: sanitized,
          note: parsed.data.note ?? null,
          grantedById: authz.context.user.id,
        },
        select: { id: true, permissions: true, note: true, updatedAt: true },
      })

      await tx.auditLog.create({
        data: {
          actorId: authz.context.user.id,
          action: 'ADMIN_PERMISSIONS_GRANTED',
          targetType: 'admin_permission_grant',
          targetId: target.id,
          metadata: { permissions: sanitized, note: parsed.data.note ?? null },
        },
      })

      return grant
    })

    return jsonNoStore({
      userId,
      permissions: sanitizeDelegatedPermissions(result.permissions),
      note: result.note,
      updatedAt: result.updatedAt.toISOString(),
    })
  } catch (err) {
    if (err instanceof Error && err.message === 'USER_NOT_FOUND') return jsonNoStore({ error: 'User not found.' }, 404)
    if (err instanceof Error && err.message === 'USER_PROTECTED') return jsonNoStore({ error: 'Protected account cannot be modified.' }, 403)
    if (err instanceof Error && err.message === 'NOT_ADMIN_ROLE') return jsonNoStore({ error: 'User must have role ADMIN before delegating permissions.' }, 400)
    return jsonNoStore({ error: 'Could not update delegated permissions.' }, 503)
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ userId: string }> }) {
  const authz = await requireAdminApi({
    request,
    permission: 'rbac.manage',
    isRead: false,
    rateLimitScope: 'admin-rbac-grant',
    rateLimitMax: 60,
  })
  if ('response' in authz) return authz.response
  if (!authz.context.isOwner || !isOwnerAccount(authz.context.user)) {
    return jsonNoStore({ error: 'Only the configured Super Admin Owner can reset admin permissions.' }, 403)
  }

  const { userId } = await context.params
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(userId)) return jsonNoStore({ error: 'User not found.' }, 404)

  const db = getPrisma()
  await db.$transaction(async (tx) => {
    await tx.adminPermissionGrant.deleteMany({ where: { userId } })
    await tx.auditLog.create({
      data: {
        actorId: authz.context.user.id,
        action: 'ADMIN_PERMISSIONS_RESET',
        targetType: 'admin_permission_grant',
        targetId: userId,
        metadata: {},
      },
    })
  })

  return jsonNoStore({ userId, resetToDefaults: true })
}
