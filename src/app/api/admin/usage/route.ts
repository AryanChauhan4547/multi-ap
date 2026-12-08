import { jsonNoStore, requireAdminApi } from '@/lib/admin-auth'
import { getPrisma } from '@/lib/prisma'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const authz = await requireAdminApi({
    request,
    permission: 'analytics.read',
    isRead: true,
    rateLimitScope: 'admin-usage-read',
    rateLimitMax: 120,
  })
  if ('response' in authz) return authz.response

  const db = getPrisma()
  const now = new Date()
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)

  const [totals, byProvider, reservations, adjustments] = await Promise.all([
    db.usageRecord.aggregate({
      where: { createdAt: { gte: thirtyDaysAgo } },
      _sum: {
        billableUnits: true,
        inputTokens: true,
        outputTokens: true,
        cachedInputTokens: true,
        reasoningTokens: true,
      },
      _count: { _all: true },
    }),
    db.usageRecord.groupBy({
      by: ['providerKey', 'providerCostCurrency'],
      where: { createdAt: { gte: thirtyDaysAgo } },
      _sum: { billableUnits: true, providerCost: true },
      _count: { _all: true },
      orderBy: { _count: { id: 'desc' } },
    }),
    db.usageReservation.findMany({
      orderBy: { createdAt: 'desc' },
      take: 40,
      select: {
        requestId: true,
        reservedUnits: true,
        providerKey: true,
        providerModelId: true,
        expiresAt: true,
        createdAt: true,
        user: { select: { id: true, email: true } },
      },
    }),
    db.creditAdjustment.findMany({
      orderBy: { createdAt: 'desc' },
      take: 30,
      select: {
        id: true,
        deltaUnits: true,
        periodStart: true,
        reason: true,
        createdAt: true,
        user: { select: { id: true, email: true } },
        actor: { select: { email: true } },
      },
    }),
  ])

  return jsonNoStore({
    totals: {
      requests: totals._count._all,
      billableUnits: (totals._sum.billableUnits ?? BigInt(0)).toString(),
      inputTokens: (totals._sum.inputTokens ?? BigInt(0)).toString(),
      outputTokens: (totals._sum.outputTokens ?? BigInt(0)).toString(),
      cachedInputTokens: (totals._sum.cachedInputTokens ?? BigInt(0)).toString(),
      reasoningTokens: (totals._sum.reasoningTokens ?? BigInt(0)).toString(),
    },
    byProvider: byProvider.map((p) => ({
      providerKey: p.providerKey,
      currency: p.providerCostCurrency ?? 'USD',
      requests: typeof p._count === 'number' ? p._count : p._count?._all ?? 0,
      billableUnits: (p._sum?.billableUnits ?? BigInt(0)).toString(),
      providerCost: p._sum?.providerCost?.toString() ?? '0',
    })),
    reservations: reservations.map((r) => ({
      requestId: r.requestId,
      reservedUnits: r.reservedUnits.toString(),
      providerKey: r.providerKey,
      providerModelId: r.providerModelId,
      expiresAt: r.expiresAt.toISOString(),
      createdAt: r.createdAt.toISOString(),
      isExpired: r.expiresAt <= now,
      user: r.user,
    })),
    adjustments: adjustments.map((a) => ({
      id: a.id,
      deltaUnits: a.deltaUnits.toString(),
      periodStart: a.periodStart.toISOString(),
      reason: a.reason,
      createdAt: a.createdAt.toISOString(),
      user: a.user,
      actorEmail: a.actor?.email ?? 'System',
    })),
  })
}

export async function DELETE(request: Request) {
  const authz = await requireAdminApi({
    request,
    permission: 'credits.write',
    isRead: false,
    rateLimitScope: 'admin-usage-release',
    rateLimitMax: 60,
  })
  if ('response' in authz) return authz.response

  const url = new URL(request.url)
  const requestId = url.searchParams.get('reservationId')?.trim()
  if (!requestId || requestId.length > 128) {
    return jsonNoStore({ error: 'Provide a valid reservationId.' }, 400)
  }

  const db = getPrisma()
  try {
    await db.$transaction(async (tx) => {
      const deleted = await tx.usageReservation.delete({
        where: { requestId },
        select: { requestId: true, userId: true, reservedUnits: true },
      })
      await tx.auditLog.create({
        data: {
          actorId: authz.context.user.id,
          action: 'ADMIN_RESERVATION_RELEASED',
          targetType: 'usage_reservation',
          targetId: deleted.requestId,
          metadata: { userId: deleted.userId, reservedUnits: deleted.reservedUnits.toString() },
        },
      })
    })
    return jsonNoStore({ released: true, requestId })
  } catch {
    return jsonNoStore({ error: 'Reservation not found or already settled.' }, 404)
  }
}
