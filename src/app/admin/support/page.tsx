import { redirect } from 'next/navigation'
import { getAdminViewerContext } from '@/lib/admin-auth'
import { hasAdminPermission } from '@/lib/admin-permissions'
import { getPrisma } from '@/lib/prisma'
import { AdminSupportClient } from '@/components/admin/admin-support-client'

export const dynamic = 'force-dynamic'

export default async function AdminSupportPage({
  searchParams,
}: {
  searchParams: Promise<{ ticketId?: string }>
}) {
  const ctx = await getAdminViewerContext()
  if (!ctx) redirect('/auth/signin?callbackUrl=/admin/support')
  if (!hasAdminPermission(ctx.permissions, 'support.read')) redirect('/admin')

  const { ticketId } = await searchParams
  const initialSelectedId =
    typeof ticketId === 'string' && ticketId.trim() ? ticketId.trim() : null

  const db = getPrisma()
  const tickets = await db.supportTicket.findMany({
    orderBy: [{ updatedAt: 'desc' }],
    take: 50,
    select: {
      id: true,
      subject: true,
      category: true,
      priority: true,
      status: true,
      createdAt: true,
      updatedAt: true,
      user: { select: { id: true, name: true, email: true } },
      assignedTo: { select: { id: true, email: true } },
      messages: {
        orderBy: { createdAt: 'asc' },
        select: {
          id: true,
          body: true,
          isInternal: true,
          createdAt: true,
          sender: { select: { email: true, role: true } },
        },
      },
    },
  })

  return (
    <AdminSupportClient
      canWrite={hasAdminPermission(ctx.permissions, 'support.write')}
      initialSelectedId={initialSelectedId}
      initialTickets={tickets.map((t) => ({
        ...t,
        createdAt: t.createdAt.toISOString(),
        updatedAt: t.updatedAt.toISOString(),
        messages: t.messages.map((m) => ({
          ...m,
          createdAt: m.createdAt.toISOString(),
          senderEmail: m.sender?.email ?? 'System',
          senderRole: m.sender?.role ?? 'USER',
        })),
      }))}
    />
  )
}
