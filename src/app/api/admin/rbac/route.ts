import { z } from 'zod'
import { isOwnerAccount } from '@/lib/access-control'
import {
  ADMIN_PERMISSIONS,
  DELEGATABLE_ADMIN_PERMISSIONS,
  DEFAULT_DELEGATED_ADMIN_PERMISSIONS,
  OWNER_ONLY_PERMISSIONS,
  PERMISSION_CATEGORIES,
  PERMISSION_DESCRIPTIONS,
  sanitizeDelegatedPermissions,
} from '@/lib/admin-permissions'
import { jsonNoStore, requireAdminApi } from '@/lib/admin-auth'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { getPrisma } from '@/lib/prisma'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const defaultsSchema = z.object({
  defaultPermissions: z.array(z.string()).max(30),
}).strict()

export async function GET(request: Request) {
  const authz = await requireAdminApi({
    request,
    permission: 'rbac.manage',
    isRead: true,
    rateLimitScope: 'admin-rbac-read',
    rateLimitMax: 120,
  })
  if ('response' in authz) return authz.response
  if (!authz.context.isOwner) {
    return jsonNoStore({ error: 'Only the configured Super Admin Owner can manage RBAC.' }, 403)
  }

  const db = getPrisma()
  const [admins, superAdmin, defaultsSetting] = await Promise.all([
    db.user.findMany({
      where: { role: 'ADMIN' },
      orderBy: [{ createdAt: 'desc' }],
      select: {
        id: true,
        name: true,
        email: true,
        isActive: true,
        emailVerified: true,
        createdAt: true,
        adminPermissionGrant: {
          select: {
            permissions: true,
            note: true,
            updatedAt: true,
            grantedBy: { select: { email: true } },
          },
        },
      },
    }),
    db.user.findFirst({
      where: { role: 'SUPER_ADMIN' },
      select: { id: true, name: true, email: true, emailVerified: true, isActive: true },
    }),
    db.systemSetting.findUnique({
      where: { key: 'rbac_admin_default_permissions' },
      select: { value: true, updatedAt: true },
    }),
  ])

  const defaultPermissions = defaultsSetting?.value
    ? sanitizeDelegatedPermissions(defaultsSetting.value)
    : [...DEFAULT_DELEGATED_ADMIN_PERMISSIONS]

  return jsonNoStore({
    superAdmin,
    defaultPermissions,
    defaultUpdatedAt: defaultsSetting?.updatedAt?.toISOString() ?? null,
    delegatablePermissions: DELEGATABLE_ADMIN_PERMISSIONS,
    ownerOnlyPermissions: [...OWNER_ONLY_PERMISSIONS],
    allPermissions: ADMIN_PERMISSIONS,
    permissionDescriptions: PERMISSION_DESCRIPTIONS,
    permissionCategories: PERMISSION_CATEGORIES,
    admins: admins.map((a) => ({
      id: a.id,
      name: a.name,
      email: a.email,
      isActive: a.isActive,
      emailVerified: a.emailVerified?.toISOString() ?? null,
      createdAt: a.createdAt.toISOString(),
      hasCustomGrant: Boolean(a.adminPermissionGrant),
      permissions: a.adminPermissionGrant
        ? sanitizeDelegatedPermissions(a.adminPermissionGrant.permissions)
        : defaultPermissions,
      note: a.adminPermissionGrant?.note ?? null,
      updatedAt: a.adminPermissionGrant?.updatedAt?.toISOString() ?? null,
      grantedByEmail: a.adminPermissionGrant?.grantedBy?.email ?? null,
    })),
  })
}

export async function PUT(request: Request) {
  const authz = await requireAdminApi({
    request,
    permission: 'rbac.manage',
    isRead: false,
    rateLimitScope: 'admin-rbac-write',
    rateLimitMax: 30,
  })
  if ('response' in authz) return authz.response
  if (!authz.context.isOwner || !isOwnerAccount(authz.context.user)) {
    return jsonNoStore({ error: 'Only the configured Super Admin Owner can update RBAC defaults.' }, 403)
  }

  const body = await readBoundedJsonRequest(request, 8192)
  if (!body.ok) return jsonNoStore({ error: 'Invalid RBAC payload.' }, 400)

  const parsed = defaultsSchema.safeParse(body.value)
  if (!parsed.success) return jsonNoStore({ error: 'Invalid permission list.' }, 400)

  const sanitized = sanitizeDelegatedPermissions(parsed.data.defaultPermissions)
  const db = getPrisma()

  await db.$transaction(async (tx) => {
    await tx.systemSetting.upsert({
      where: { key: 'rbac_admin_default_permissions' },
      create: {
        key: 'rbac_admin_default_permissions',
        value: sanitized,
        description: 'Default delegated permissions for ADMIN role accounts without custom overrides.',
        category: 'security',
        updatedById: authz.context.user.id,
      },
      update: {
        value: sanitized,
        updatedById: authz.context.user.id,
      },
    })
    await tx.auditLog.create({
      data: {
        actorId: authz.context.user.id,
        action: 'ADMIN_RBAC_DEFAULTS_UPDATED',
        targetType: 'system_setting',
        targetId: 'rbac_admin_default_permissions',
        metadata: { defaultPermissions: sanitized },
      },
    })
  })

  return jsonNoStore({ defaultPermissions: sanitized })
}
