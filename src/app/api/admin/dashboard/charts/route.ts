import { NextResponse } from 'next/server'
import { requireAdminDelegatedAccess } from '@/lib/admin-guard'
import { getPrisma } from '@/lib/prisma'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const authz = await requireAdminDelegatedAccess(request, 'analytics.read', 'admin-dashboard-charts')
  if (!authz.ok) return authz.response

  const db = getPrisma()
  const now = new Date()
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)

  try {
    const dateLabels: string[] = []
    for (let i = 29; i >= 0; i--) {
      const date = new Date(now.getTime() - i * 24 * 60 * 60 * 1000)
      dateLabels.push(date.toISOString().split('T')[0])
    }

    const [dailySignupsRaw, dailyUsageRaw, dailyRevenueRaw, providerLatency] = await Promise.all([
      db.$queryRaw<Array<{ day: string; count: bigint }>>`
        SELECT TO_CHAR(DATE_TRUNC('day', "created_at" AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS day,
               COUNT(*)::bigint AS count
        FROM "users"
        WHERE "created_at" >= ${thirtyDaysAgo}
        GROUP BY 1
        ORDER BY 1 ASC
      `,
      db.$queryRaw<Array<{ day: string; tokens: bigint }>>`
        SELECT TO_CHAR(DATE_TRUNC('day', "created_at" AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS day,
               (COALESCE(SUM("input_tokens"), 0) + COALESCE(SUM("output_tokens"), 0))::bigint AS tokens
        FROM "usage_records"
        WHERE "created_at" >= ${thirtyDaysAgo}
        GROUP BY 1
        ORDER BY 1 ASC
      `,
      db.$queryRaw<Array<{ day: string; amount: bigint }>>`
        SELECT TO_CHAR(DATE_TRUNC('day', s."created_at" AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS day,
               COALESCE(SUM(CASE WHEN s."billing_interval" = 'YEARLY' THEN COALESCE(p."yearly_price_minor", 0) ELSE COALESCE(p."monthly_price_minor", 0) END), 0)::bigint AS amount
        FROM "subscriptions" s
        LEFT JOIN "subscription_plans" p ON p."id" = s."plan_id"
        WHERE s."created_at" >= ${thirtyDaysAgo}
        GROUP BY 1
        ORDER BY 1 ASC
      `,
      db.usageRecord.groupBy({
        by: ['providerKey'],
        where: { createdAt: { gte: thirtyDaysAgo }, latencyMs: { not: null } },
        _avg: { latencyMs: true },
      }),
    ])

    const signupsByDay = new Map(dailySignupsRaw.map((r) => [r.day, Number(r.count)]))
    const tokensByDay = new Map(dailyUsageRaw.map((r) => [r.day, Number(r.tokens)]))
    const revenueByDay = new Map(dailyRevenueRaw.map((r) => [r.day, Number(r.amount)]))

    const dailyActiveUsers = dateLabels.map((date) => ({
      date,
      count: signupsByDay.get(date) ?? 0,
    }))

    const usageVolume = dateLabels.map((date) => ({
      date,
      tokens: tokensByDay.get(date) ?? 0,
    }))

    const revenue = dateLabels.map((date) => ({
      date,
      amount: revenueByDay.get(date) ?? 0,
    }))

    const providerLatencyData = providerLatency.map((p) => ({
      provider: p.providerKey,
      avgLatency: Math.round(Number(p._avg.latencyMs ?? 0)),
    }))

    return NextResponse.json(
      {
        dailyActiveUsers,
        usageVolume,
        revenue,
        providerLatency: providerLatencyData,
      },
      { headers: { 'cache-control': 'no-store' } },
    )
  } catch {
    return NextResponse.json(
      { error: 'Could not compute dashboard charts.' },
      { status: 503, headers: { 'cache-control': 'no-store' } },
    )
  }
}
