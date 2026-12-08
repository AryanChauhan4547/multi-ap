import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOriginRead } from '@/lib/http-security'
import { getPrisma } from '@/lib/prisma'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOriginRead(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })

  const db = getPrisma()
  const since = new Date(Date.now() - 30 * 86_400_000)

  const [usageRows, ratings] = await Promise.all([
    db.usageRecord.findMany({
      where: { userId: user.id, createdAt: { gte: since } },
      select: { inputTokens: true, outputTokens: true, providerCost: true, createdAt: true },
      take: 500,
    }),
    db.comparisonResult.findMany({
      where: { userRating: { not: null } },
      select: { userRating: true, latencyMs: true, modelName: true, providerName: true },
      take: 300,
    }),
  ])

  const totalTokens30d = usageRows.reduce(
    (s, r) => s + Number(r.inputTokens ?? 0) + Number(r.outputTokens ?? 0),
    0,
  )
  const totalCost30d = usageRows.reduce((s, r) => s + Number(r.providerCost ?? 0), 0)
  const activeDays = Math.max(1, new Set(usageRows.map((r) => r.createdAt.toISOString().slice(0, 10))).size)
  const avgDailyTokens = Math.round(totalTokens30d / activeDays)
  const avgDailyCost = Number((totalCost30d / activeDays).toFixed(4))

  const byModel = new Map<string, { displayName: string; provider: string; samples: number; ratingSum: number; latencySum: number }>()
  for (const r of ratings) {
    if (r.userRating == null) continue
    const cur = byModel.get(r.modelName) ?? {
      displayName: r.modelName,
      provider: r.providerName,
      samples: 0,
      ratingSum: 0,
      latencySum: 0,
    }
    cur.samples += 1
    cur.ratingSum += r.userRating
    cur.latencySum += r.latencyMs ?? 0
    byModel.set(r.modelName, cur)
  }

  const leaderboard = [...byModel.values()]
    .map((m) => ({
      displayName: m.displayName,
      provider: m.provider,
      samples: m.samples,
      avgRating: Number((m.ratingSum / m.samples).toFixed(2)),
      avgLatencyMs: Math.round(m.latencySum / m.samples),
    }))
    .sort((a, b) => b.avgRating - a.avgRating)

  return NextResponse.json({
    forecast: {
      observedRecords: usageRows.length,
      totalTokens30d,
      projectedNext30dTokens: avgDailyTokens * 30,
      confirmedCost30d: Number(totalCost30d.toFixed(4)),
      estimatedNext30dCost: Number((avgDailyCost * 30).toFixed(4)),
      note: 'Estimated projection derived strictly from observed 30-day active usage records; not a confirmed charge.',
    },
    leaderboard,
  }, { headers: { 'cache-control': 'no-store' } })
}
