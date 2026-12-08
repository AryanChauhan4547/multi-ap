import type { ReactNode } from 'react'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { getAdminViewerContext } from '@/lib/admin-auth'
import { AdminShell } from '@/components/admin/admin-shell'

export const dynamic = 'force-dynamic'

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const ctx = await getAdminViewerContext()
  if (!ctx) {
    const h = await headers()
    const rawPath = h.get('x-pathname') ?? h.get('x-invoke-path') ?? h.get('next-url')
    if (rawPath) {
      const pathOnly = rawPath.split('?')[0]
      if (/^\/admin(?:\/[a-zA-Z0-9_-]+)*$/.test(pathOnly)) {
        redirect(`/auth/signin?callbackUrl=${encodeURIComponent(pathOnly)}`)
      }
    }
    return <>{children}</>
  }

  return (
    <AdminShell
      viewer={{
        id: ctx.user.id,
        name: ctx.user.name,
        email: ctx.user.email,
        role: ctx.user.role,
        isOwner: ctx.isOwner,
        permissions: [...ctx.permissions],
      }}
    >
      {children}
    </AdminShell>
  )
}
