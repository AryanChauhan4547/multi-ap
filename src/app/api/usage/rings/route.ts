import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/current-user'
import { hasPlatformAccess } from '@/lib/access-control'
import { getPrisma } from '@/lib/prisma'
import { isTrustedSameOriginRead } from '@/lib/http-security'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const DEFAULT_MONTHLY_ALLOWANCE = BigInt(150_000)

function pct(used: bigint, limit: bigint): number {
  if (limit <= BigInt(0)) return 0
  return Math.min(100, Math.round(Number((used * BigInt(1000)) / limit) / 10))
}

type BucketCounter = { requests: number; units: string }
type WindowBuckets = { daily: BucketCounter; weekly: BucketCounter; monthly: BucketCounter }

function emptyBuckets(): WindowBuckets {
  return {
    daily: { requests: 0, units: '0' },
    weekly: { requests: 0, units: '0' },
    monthly: { requests: 0, units: '0' },
  }
}

function addBucket(target: BucketCounter, reqs: number, units: bigint) {
  target.requests += reqs
  target.units = (BigInt(target.units) + units).toString()
}

/**
 * Combined AND per-model / per-provider usage counters across daily, weekly,
 * and monthly windows in 3 indexed groupBy queries (zero N+1).
 */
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

  const [dayGroups, weekGroups, monthGroups, adj] = await Promise.all([
    db.usageRecord.groupBy({
      by: ['modelId', 'providerKey'],
      where: { userId: user.id, createdAt: { gte: dayStart } },
      _sum: { billableUnits: true },
      _count: { _all: true },
    }),
    db.usageRecord.groupBy({
      by: ['modelId', 'providerKey'],
      where: { userId: user.id, createdAt: { gte: weekStart, lt: nextWeek } },
      _sum: { billableUnits: true },
      _count: { _all: true },
    }),
    db.usageRecord.groupBy({
      by: ['modelId', 'providerKey'],
      where: { userId: user.id, createdAt: { gte: monthStart, lt: nextMonth } },
      _sum: { billableUnits: true },
      _count: { _all: true },
    }),
    db.creditAdjustment
      .aggregate({ where: { userId: user.id, periodStart: monthStart }, _sum: { deltaUnits: true } })
      .catch(() => ({ _sum: { deltaUnits: null as bigint | null } })),
  ])

  const byModel: Record<string, WindowBuckets> = {}
  const byProvider: Record<string, WindowBuckets> = {}

  let dayUsed = BigInt(0)
  let dayReqs = 0
  let weekUsed = BigInt(0)
  let weekReqs = 0
  let monthUsed = BigInt(0)
  let monthReqs = 0

  const fold = (
    rows: Array<{ modelId: string | null; providerKey: string; _sum: { billableUnits: bigint | null }; _count: { _all: number } }>,
    windowKey: keyof WindowBuckets,
  ) => {
    for (const row of rows) {
      const units = row._sum.billableUnits ?? BigInt(0)
      const reqs = row._count._all
      if (windowKey === 'daily') {
        dayUsed += units
        dayReqs += reqs
      } else if (windowKey === 'weekly') {
        weekUsed += units
        weekReqs += reqs
      } else {
        monthUsed += units
        monthReqs += reqs
      }

      if (row.modelId) {
        if (!byModel[row.modelId]) byModel[row.modelId] = emptyBuckets()
        addBucket(byModel[row.modelId][windowKey], reqs, units)
      }
      if (row.providerKey) {
        if (!byProvider[row.providerKey]) byProvider[row.providerKey] = emptyBuckets()
        addBucket(byProvider[row.providerKey][windowKey], reqs, units)
      }
    }
  }

  fold(dayGroups, 'daily')
  fold(weekGroups, 'weekly')
  fold(monthGroups, 'monthly')

  const activeSub = user.subscriptions[0]
  const planKey = activeSub?.plan.key ?? 'free'
  const planName = planKey === 'ultra' ? 'Ultra' : planKey === 'pro' ? 'Pro' : 'Free'
  const planAllowance = activeSub?.plan.monthlyTokenAllowance ?? null
  const base = planAllowance ?? DEFAULT_MONTHLY_ALLOWANCE
  const monthlyLimit =
    base + (adj._sum.deltaUnits ?? BigInt(0)) > BigInt(0) ? base + (adj._sum.deltaUnits ?? BigInt(0)) : BigInt(0)
  const dailyLimit = monthlyLimit / BigInt(daysInMonth)
  const weeklyLimit = dailyLimit * BigInt(7)

  const resetsAt = {
    daily: new Date(dayStart.getTime() + 86_400_000).toISOString(),
    weekly: nextWeek.toISOString(),
    monthly: nextMonth.toISOString(),
  }

  return NextResponse.json(
    {
      planKey,
      planName,
      daily: { used: dayUsed.toString(), limit: dailyLimit.toString(), percent: pct(dayUsed, dailyLimit), requests: dayReqs, resetsAt: resetsAt.daily },
      weekly: { used: weekUsed.toString(), limit: weeklyLimit.toString(), percent: pct(weekUsed, weeklyLimit), requests: weekReqs, resetsAt: resetsAt.weekly },
      monthly: { used: monthUsed.toString(), limit: monthlyLimit.toString(), percent: pct(monthUsed, monthlyLimit), requests: monthReqs, resetsAt: resetsAt.monthly },
      byModel,
      byProvider,
      resetsAt,
    },
    { headers: { 'cache-control': 'no-store' } },
  )
}
