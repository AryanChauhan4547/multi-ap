import { redirect } from 'next/navigation'
import { getAdminViewerContext } from '@/lib/admin-auth'
import {
  DELEGATABLE_ADMIN_PERMISSIONS,
  DEFAULT_DELEGATED_ADMIN_PERMISSIONS,
  OWNER_ONLY_PERMISSIONS,
  PERMISSION_DESCRIPTIONS,
  sanitizeDelegatedPermissions,
} from '@/lib/admin-permissions'
import { getPrisma } from '@/lib/prisma'
import { AdminRbacClient } from '@/components/admin/admin-rbac-client'

export const dynamic = 'force-dynamic'

export default async function AdminRbacPage({
  searchParams,
}: {
  searchParams: Promise<{ userId?: string }>
}) {
  const ctx = await getAdminViewerContext()
  if (!ctx) redirect('/auth/signin?callbackUrl=/admin/rbac')
  if (!ctx.isOwner) redirect('/admin')

  const { userId } = await searchParams
  const initialSelectedAdminId = typeof userId === 'string' && userId.trim() ? userId.trim() : null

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
        adminPermissionGrant: {
          select: { permissions: true, note: true, updatedAt: true },
        },
      },
    }),
    db.user.findFirst({
      where: { role: 'SUPER_ADMIN' },
      select: { id: true, name: true, email: true },
    }),
    db.systemSetting.findUnique({
      where: { key: 'rbac_admin_default_permissions' },
      select: { value: true },
    }),
  ])

  const defaultPerms = defaultsSetting?.value
    ? sanitizeDelegatedPermissions(defaultsSetting.value)
    : [...DEFAULT_DELEGATED_ADMIN_PERMISSIONS]

  return (
    <AdminRbacClient
      superAdmin={superAdmin}
      initialDefaultPermissions={defaultPerms}
      delegatablePermissions={DELEGATABLE_ADMIN_PERMISSIONS}
      ownerOnlyPermissions={[...OWNER_ONLY_PERMISSIONS]}
      permissionDescriptions={PERMISSION_DESCRIPTIONS}
      initialAdmins={admins.map((a) => ({
        id: a.id,
        name: a.name,
        email: a.email,
        isActive: a.isActive,
        hasCustomGrant: Boolean(a.adminPermissionGrant),
        permissions: a.adminPermissionGrant
          ? sanitizeDelegatedPermissions(a.adminPermissionGrant.permissions)
          : defaultPerms,
        note: a.adminPermissionGrant?.note ?? null,
        updatedAt: a.adminPermissionGrant?.updatedAt?.toISOString() ?? null,
      }))}
      initialSelectedAdminId={initialSelectedAdminId}
    />
  )
}
