import { redirect } from 'next/navigation'
import { getAdminViewerContext } from '@/lib/admin-auth'
import { hasAdminPermission } from '@/lib/admin-permissions'
import { getImageMonitoringDashboard } from '@/lib/image-engine/monitoring'
import { ImageMonitoringClient } from '@/components/admin/ImageMonitoringClient'

export const dynamic = 'force-dynamic'

export default async function AdminImageSourcesPage() {
  const ctx = await getAdminViewerContext()
  if (!ctx) redirect('/auth/signin?callbackUrl=/admin/image-sources')
  if (
    !ctx.isOwner &&
    !hasAdminPermission(ctx.permissions, 'providers.read') &&
    !hasAdminPermission(ctx.permissions, 'analytics.read')
  ) {
    redirect('/admin')
  }

  const canWrite = ctx.isOwner || hasAdminPermission(ctx.permissions, 'providers.write')
  const initialData = await getImageMonitoringDashboard()

  return <ImageMonitoringClient initialData={initialData} canWrite={canWrite} />
}
