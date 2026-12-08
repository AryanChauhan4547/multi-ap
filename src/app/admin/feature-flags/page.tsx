import { redirect } from 'next/navigation'
import { getAdminViewerContext } from '@/lib/admin-auth'
import { hasAdminPermission } from '@/lib/admin-permissions'
import { getPrisma } from '@/lib/prisma'
import { AdminFeatureFlagsClient } from '@/components/admin/admin-feature-flags-client'

export const dynamic = 'force-dynamic'

export default async function AdminFeatureFlagsPage() {
  const ctx = await getAdminViewerContext()
  if (!ctx) redirect('/auth/signin?callbackUrl=/admin/feature-flags')
  if (!hasAdminPermission(ctx.permissions, 'feature_flags.write')) redirect('/admin')

  const db = getPrisma()
  const flags = await db.featureFlag.findMany({
    orderBy: { key: 'asc' },
    select: {
      id: true,
      key: true,
      name: true,
      description: true,
      enabled: true,
      rolloutPercentage: true,
      allowedRoles: true,
      updatedAt: true,
      updatedBy: { select: { email: true } },
    },
  })

  return (
    <AdminFeatureFlagsClient
      initialFlags={flags.map((f) => ({
        id: f.id,
        key: f.key,
        name: f.name,
        description: f.description,
        enabled: f.enabled,
        rolloutPercentage: f.rolloutPercentage,
        allowedRoles: Array.isArray(f.allowedRoles)
          ? f.allowedRoles.filter((r): r is string => typeof r === 'string')
          : [],
        updatedAt: f.updatedAt.toISOString(),
        updatedByEmail: f.updatedBy?.email ?? 'System',
      }))}
    />
  )
}
