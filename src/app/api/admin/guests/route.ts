import { z } from 'zod'
import { jsonNoStore, requireAdminApi } from '@/lib/admin-auth'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { getPrisma } from '@/lib/prisma'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const blockSchema = z.object({
  sessionId: z.string().min(1).max(64),
  blocked: z.boolean(),
}).strict()

export async function GET(request: Request) {
  const authz = await requireAdminApi({
    request,
    permission: 'guests.read',
    isRead: true,
    rateLimitScope: 'admin-guests-read',
    rateLimitMax: 120,
  })
  if ('response' in authz) return authz.response

  const db = getPrisma()
  const now = new Date()
  const dayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))

  const [sessions, todaySpend, activeCount] = await Promise.all([
    db.guestSession.findMany({
      orderBy: { createdAt: 'desc' },
      take: 40,
      select: {
        id: true,
        requestCount: true,
        blocked: true,
        expiresAt: true,
        convertedAt: true,
        createdAt: true,
        convertedUser: { select: { id: true, email: true } },
      },
    }),
    db.guestRequest.aggregate({
      where: { createdAt: { gte: dayStart } },
      _sum: { actualUsd: true, reservedUsd: true },
      _count: { _all: true },
    }),
    db.guestSession.count({ where: { expiresAt: { gt: now }, blocked: false } }),
  ])

  return jsonNoStore({
    activeCount,
    todayRequests: todaySpend._count._all,
    todayActualUsd: todaySpend._sum.actualUsd?.toString() ?? '0',
    todayReservedUsd: todaySpend._sum.reservedUsd?.toString() ?? '0',
    sessions: sessions.map((s) => ({
      ...s,
      expiresAt: s.expiresAt.toISOString(),
      convertedAt: s.convertedAt?.toISOString() ?? null,
      createdAt: s.createdAt.toISOString(),
    })),
  })
}

export async function PATCH(request: Request) {
  const authz = await requireAdminApi({
    request,
    permission: 'guests.write',
    isRead: false,
    rateLimitScope: 'admin-guests-write',
    rateLimitMax: 60,
  })
  if ('response' in authz) return authz.response

  const body = await readBoundedJsonRequest(request, 2048)
  if (!body.ok) return jsonNoStore({ error: 'Invalid guest session update.' }, 400)
  const parsed = blockSchema.safeParse(body.value)
  if (!parsed.success) return jsonNoStore({ error: 'Provide sessionId and blocked boolean.' }, 400)

  const db = getPrisma()
  try {
    const updated = await db.$transaction(async (tx) => {
      const s = await tx.guestSession.update({
        where: { id: parsed.data.sessionId },
        data: { blocked: parsed.data.blocked },
        select: { id: true, blocked: true },
      })
      await tx.auditLog.create({
        data: {
          actorId: authz.context.user.id,
          action: 'ADMIN_GUEST_SESSION_UPDATED',
          targetType: 'guest_session',
          targetId: s.id,
          metadata: { blocked: s.blocked },
        },
      })
      return s
    })
    return jsonNoStore(updated)
  } catch {
    return jsonNoStore({ error: 'Guest session not found.' }, 404)
  }
}
