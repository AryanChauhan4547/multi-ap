import { z } from 'zod'
import { jsonNoStore, requireAdminApi } from '@/lib/admin-auth'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { getPrisma } from '@/lib/prisma'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const replySchema = z.object({
  ticketId: z.string().min(1).max(64),
  body: z.string().trim().min(1).max(4000).optional(),
  isInternal: z.boolean().default(false),
  status: z.enum(['open', 'in_progress', 'waiting_user', 'resolved', 'closed']).optional(),
  priority: z.enum(['low', 'normal', 'high', 'urgent']).optional(),
  assignToSelf: z.boolean().optional(),
}).strict()

export async function GET(request: Request) {
  const authz = await requireAdminApi({
    request,
    permission: 'support.read',
    isRead: true,
    rateLimitScope: 'admin-support-read',
    rateLimitMax: 120,
  })
  if ('response' in authz) return authz.response

  const url = new URL(request.url)
  const status = url.searchParams.get('status')?.trim() ?? ''
  const where: Record<string, unknown> = {}
  if (['open', 'in_progress', 'waiting_user', 'resolved', 'closed'].includes(status)) {
    where.status = status
  }

  const db = getPrisma()
  const tickets = await db.supportTicket.findMany({
    where,
    orderBy: [{ updatedAt: 'desc' }],
    take: 50,
    select: {
      id: true,
      subject: true,
      category: true,
      priority: true,
      status: true,
      resolvedAt: true,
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

  return jsonNoStore({
    tickets: tickets.map((t) => ({
      ...t,
      resolvedAt: t.resolvedAt?.toISOString() ?? null,
      createdAt: t.createdAt.toISOString(),
      updatedAt: t.updatedAt.toISOString(),
      messages: t.messages.map((m) => ({
        ...m,
        createdAt: m.createdAt.toISOString(),
        senderEmail: m.sender?.email ?? 'System',
        senderRole: m.sender?.role ?? 'USER',
      })),
    })),
  })
}

export async function POST(request: Request) {
  const authz = await requireAdminApi({
    request,
    permission: 'support.write',
    isRead: false,
    rateLimitScope: 'admin-support-write',
    rateLimitMax: 60,
  })
  if ('response' in authz) return authz.response

  const raw = await readBoundedJsonRequest(request, 8192)
  if (!raw.ok) return jsonNoStore({ error: 'Invalid ticket update.' }, 400)
  const parsed = replySchema.safeParse(raw.value)
  if (!parsed.success) return jsonNoStore({ error: 'Provide a valid ticketId and reply or status.' }, 400)

  const db = getPrisma()
  try {
    await db.$transaction(async (tx) => {
      const ticket = await tx.supportTicket.findUnique({
        where: { id: parsed.data.ticketId },
        select: { id: true, status: true },
      })
      if (!ticket) throw new Error('NOT_FOUND')

      if (parsed.data.body) {
        await tx.supportTicketMessage.create({
          data: {
            ticketId: ticket.id,
            senderId: authz.context.user.id,
            isInternal: parsed.data.isInternal,
            body: parsed.data.body,
          },
        })
      }

      const nextStatus = parsed.data.status ?? (parsed.data.body && !parsed.data.isInternal ? 'waiting_user' : ticket.status)
      await tx.supportTicket.update({
        where: { id: ticket.id },
        data: {
          status: nextStatus,
          ...(parsed.data.priority ? { priority: parsed.data.priority } : {}),
          ...(parsed.data.assignToSelf ? { assignedToId: authz.context.user.id } : {}),
          ...(nextStatus === 'resolved' || nextStatus === 'closed' ? { resolvedAt: new Date() } : {}),
        },
      })

      await tx.auditLog.create({
        data: {
          actorId: authz.context.user.id,
          action: 'ADMIN_SUPPORT_TICKET_UPDATED',
          targetType: 'support_ticket',
          targetId: ticket.id,
          metadata: {
            status: nextStatus,
            replied: Boolean(parsed.data.body),
            isInternal: parsed.data.isInternal,
          },
        },
      })
    })
    return jsonNoStore({ updated: true })
  } catch (err) {
    if (err instanceof Error && err.message === 'NOT_FOUND') {
      return jsonNoStore({ error: 'Support ticket not found.' }, 404)
    }
    return jsonNoStore({ error: 'Could not update support ticket.' }, 503)
  }
}
