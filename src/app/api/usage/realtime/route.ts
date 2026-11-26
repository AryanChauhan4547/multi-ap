import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/current-user'
import { hasPlatformAccess, isOwnerAccount, isPlatformBillingExempt } from '@/lib/access-control'
import { getPrisma } from '@/lib/prisma'
import { isTrustedSameOriginRead } from '@/lib/http-security'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: { 'cache-control': 'no-store' } })
}

export async function GET(request: Request) {
  if (!isTrustedSameOriginRead(request)) return jsonError('Request origin rejected.', 403)

  const user = await getCurrentUser()
  if (!user) return jsonError('Authentication required.', 401)
  if (!hasPlatformAccess(user)) return jsonError('An active subscription or trial is required.', 402)

  const db = getPrisma()

  // Initial snapshot
  const now = new Date()
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
  const nextMonthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1))

  const subscription = user.subscriptions[0]
  const plan = subscription?.plan
  const allowance = isPlatformBillingExempt(user) ? null : (plan?.monthlyTokenAllowance ?? null)

  const [usageAgg, reservationsAgg] = await Promise.all([
    db.usageRecord.aggregate({
      where: { userId: user.id, createdAt: { gte: monthStart, lt: nextMonthStart } },
      _sum: { billableUnits: true },
      _count: { _all: true },
    }),
    db.usageReservation.aggregate({
      where: { userId: user.id, createdAt: { gte: monthStart }, expiresAt: { gt: now } },
      _sum: { reservedUnits: true },
      _count: { _all: true },
    }),
  ])

  const used = usageAgg._sum.billableUnits ?? BigInt(0)
  const reserved = reservationsAgg._sum.reservedUnits ?? BigInt(0)
  const remaining = allowance !== null ? allowance - used - reserved : null
  const percentUsed = allowance !== null && allowance > 0 ? Number(used) / Number(allowance) * 100 : null
  const isOverAllowance = allowance !== null && used + reserved > allowance

  // Set up SSE stream
  const encoder = new TextEncoder()
  let closed = false

  const stream = new ReadableStream({
    async start(controller) {
      // Send initial snapshot
      controller.enqueue(encoder.encode(`data: ${JSON.stringify({
        type: 'snapshot',
        timestamp: now.toISOString(),
        used: used.toString(),
        reserved: reserved.toString(),
        allowance: allowance?.toString() ?? null,
        remaining: remaining?.toString() ?? null,
        percentUsed: percentUsed ?? null,
        isOverAllowance,
        requestCount: usageAgg._count._all,
        reservationCount: reservationsAgg._count._all,
      })}\n\n`))

      // Heartbeat every 30 seconds
      const heartbeatInterval = setInterval(() => {
        if (closed) {
          clearInterval(heartbeatInterval)
          return
        }
        controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'heartbeat', timestamp: new Date().toISOString() })}\n\n`))
      }, 30_000)

      // Poll for changes every 5 seconds
      let lastUsageCount = usageAgg._count._all
      let lastReservationCount = reservationsAgg._count._all
      let lastUsed = used
      let lastReserved = reserved

      const pollInterval = setInterval(async () => {
        if (closed) {
          clearInterval(pollInterval)
          clearInterval(heartbeatInterval)
          return
        }

        try {
          const [newUsageAgg, newReservationsAgg] = await Promise.all([
            db.usageRecord.aggregate({
              where: { userId: user.id, createdAt: { gte: monthStart, lt: nextMonthStart } },
              _sum: { billableUnits: true },
              _count: { _all: true },
            }),
            db.usageReservation.aggregate({
              where: { userId: user.id, createdAt: { gte: monthStart }, expiresAt: { gt: new Date() } },
              _sum: { reservedUnits: true },
              _count: { _all: true },
            }),
          ])

          const newUsed = newUsageAgg._sum.billableUnits ?? BigInt(0)
          const newReserved = newReservationsAgg._sum.reservedUnits ?? BigInt(0)
          const newRemaining = allowance !== null ? allowance - newUsed - newReserved : null
          const newPercentUsed = allowance !== null && allowance > 0 ? Number(newUsed) / Number(allowance) * 100 : null
          const newIsOverAllowance = allowance !== null && newUsed + newReserved > allowance

          // Check if anything changed
          const usageCountChanged = newUsageAgg._count._all !== lastUsageCount
          const reservationCountChanged = newReservationsAgg._count._all !== lastReservationCount
          const usedChanged = newUsed !== lastUsed
          const reservedChanged = newReserved !== lastReserved

          if (usageCountChanged || reservationCountChanged || usedChanged || reservedChanged) {
            lastUsageCount = newUsageAgg._count._all
            lastReservationCount = newReservationsAgg._count._all
            lastUsed = newUsed
            lastReserved = newReserved

            controller.enqueue(encoder.encode(`data: ${JSON.stringify({
              type: 'update',
              timestamp: new Date().toISOString(),
              used: newUsed.toString(),
              reserved: newReserved.toString(),
              allowance: allowance?.toString() ?? null,
              remaining: newRemaining?.toString() ?? null,
              percentUsed: newPercentUsed ?? null,
              isOverAllowance: newIsOverAllowance,
              requestCount: newUsageAgg._count._all,
              reservationCount: newReservationsAgg._count._all,
            })}\n\n`))
          }
        } catch {
          // Ignore polling errors, will retry on next interval
        }
      }, 5_000)

      // Cleanup on close
      request.signal.addEventListener('abort', () => {
        closed = true
        clearInterval(pollInterval)
        clearInterval(heartbeatInterval)
        controller.close()
      })
    },
  })

  return new NextResponse(stream, {
    headers: {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache, no-transform',
      connection: 'keep-alive',
      'x-accel-buffering': 'no',
    },
  })
}