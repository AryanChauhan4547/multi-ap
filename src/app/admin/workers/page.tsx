import { redirect } from 'next/navigation'
import { getAdminViewerContext } from '@/lib/admin-auth'
import AdminWorkersClient from '@/components/admin/admin-workers-client'

export const dynamic = 'force-dynamic'

export default async function AdminWorkersPage() {
  const ctx = await getAdminViewerContext()
  if (!ctx) redirect('/auth/signin?callbackUrl=/admin/workers')
  return <AdminWorkersClient />
}
