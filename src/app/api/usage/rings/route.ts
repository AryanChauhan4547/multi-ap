import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/current-user'
import { hasPlatformAccess } from '@/lib/access-control'
import { getPrisma } from '@/lib/prisma'
import { isTrustedSameOriginRead } from '@/lib/http-security'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const DEFAULT_MONTHLY_ALLOWANCE = BigInt(1_000_000)

function pct(used: bigint, limit: bigint): number {
  if (limit <= BigInt(0)) return 0
  return Math.min(100, Math.round(Number((used * BigInt(1000)) / limit) / 10))
}

/** Combined consumption across every provider/model: daily and monthly token rings. */
export async function GET(request: Request) {
  if (!isTrustedSameOriginRead(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!hasPlatformAccess(user)) return NextResponse.json({ error: 'Subscription required.' }, { status: 402 })

  const db = getPrisma()
  const now = new Date()
  const dayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
  const dayOfWeek = now.getUTCDay()
  const daysSinceMonday = (dayOfWeek + 6) % 7
  const weekStart = new Date(dayStart.getTime() - daysSinceMonday * 86_400_000)
  const nextWeek = new Date(weekStart.getTime() + 7 * 86_400_000)
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
  const nextMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1))
  const daysInMonth = Math.round((nextMonth.getTime() - monthStart.getTime()) / 86_400_000)

  const [day, week, month, adj] = await Promise.all([
    db.usageRecord.aggregate({ where: { userId: user.id, createdAt: { gte: dayStart } }, _sum: { billableUnits: true }, _count: { _all: true } }),
    db.usageRecord.aggregate({ where: { userId: user.id, createdAt: { gte: weekStart, lt: nextWeek } }, _sum: { billableUnits: true }, _count: { _all: true } }),
    db.usageRecord.aggregate({ where: { userId: user.id, createdAt: { gte: monthStart, lt: nextMonth } }, _sum: { billableUnits: true }, _count: { _all: true } }),
    db.creditAdjustment.aggregate({ where: { userId: user.id, periodStart: monthStart }, _sum: { deltaUnits: true } }).catch(() => ({ _sum: { deltaUnits: null as bigint | null } })),
  ])

  const planAllowance = user.subscriptions[0]?.plan.monthlyTokenAllowance ?? null
  const base = planAllowance ?? DEFAULT_MONTHLY_ALLOWANCE
  const monthlyLimit = base + (adj._sum.deltaUnits ?? BigInt(0)) > BigInt(0) ? base + (adj._sum.deltaUnits ?? BigInt(0)) : BigInt(0)
  const dailyLimit = monthlyLimit / BigInt(daysInMonth)
  const weeklyLimit = dailyLimit * BigInt(7)
  const dayUsed = day._sum.billableUnits ?? BigInt(0)
  const weekUsed = week._sum.billableUnits ?? BigInt(0)
  const monthUsed = month._sum.billableUnits ?? BigInt(0)

  return NextResponse.json({
    daily: { used: dayUsed.toString(), limit: dailyLimit.toString(), percent: pct(dayUsed, dailyLimit), requests: day._count._all, resetsAt: new Date(dayStart.getTime() + 86_400_000).toISOString() },
    weekly: { used: weekUsed.toString(), limit: weeklyLimit.toString(), percent: pct(weekUsed, weeklyLimit), requests: week._count._all, resetsAt: nextWeek.toISOString() },
    monthly: { used: monthUsed.toString(), limit: monthlyLimit.toString(), percent: pct(monthUsed, monthlyLimit), requests: month._count._all, resetsAt: nextMonth.toISOString() },
  }, { headers: { 'cache-control': 'no-store' } })
}
