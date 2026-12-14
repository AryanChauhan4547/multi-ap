import { NextResponse } from 'next/server'
import { jsonNoStore, requireAdminApi } from '@/lib/admin-auth'
import { getPrisma } from '@/lib/prisma'
import { normalizeTelemetryRecord } from '@/lib/user-telemetry'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const authz = await requireAdminApi({
    request,
    permission: 'users.read',
    isRead: true,
    rateLimitScope: 'admin-user-data',
    rateLimitMax: 120,
  })
  if ('response' in authz) return authz.response

  const db = getPrisma()
  const [users, telemetryRows, memoryRows, usageByUser] = await Promise.all([
    db.user.findMany({
      orderBy: { createdAt: 'desc' },
      take: 250,
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        emailVerified: true,
        ageVerified: true,
        createdAt: true,
        subscriptions: {
          where: { status: { in: ['ACTIVE', 'TRIALING'] } },
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: { status: true, plan: { select: { name: true, key: true } } },
        },
        _count: {
          select: {
            conversations: true,
            usageRecords: true,
            supportTickets: true,
          },
        },
      },
    }),
    db.systemSetting.findMany({
      where: { key: { startsWith: 'telemetry:user:' } },
      select: { key: true, value: true },
    }),
    db.systemSetting.findMany({
      where: { key: { startsWith: 'memory:user:' } },
      select: { key: true, value: true },
    }),
    db.usageRecord.groupBy({
      by: ['userId'],
      _sum: { billableUnits: true },
      _count: { _all: true },
    }),
  ])

  const telemetryMap = new Map(
    telemetryRows.map((row) => [row.key.replace(/^telemetry:user:/, ''), normalizeTelemetryRecord(row.value)]),
  )
  const memoryCountMap = new Map<string, number>()
  for (const row of memoryRows) {
    const uid = row.key.replace(/^memory:user:/, '')
    const val = row.value as { items?: unknown[] } | null
    memoryCountMap.set(uid, Array.isArray(val?.items) ? val.items.length : 0)
  }
  const usageMap = new Map(
    usageByUser.map((u) => [
      u.userId,
      {
        requests: typeof u._count === 'number' ? u._count : u._count?._all ?? 0,
        billableUnits: (u._sum?.billableUnits ?? BigInt(0)).toString(),
      },
    ]),
  )

  const routeTotals = new Map<string, number>()
  const interestTotals = new Map<string, number>()
  const deviceTotals = new Map<string, number>()

  let acknowledgedUsers = 0
  let trackingEnabledUsers = 0
  let deviceEnabledUsers = 0
  let adsEnabledUsers = 0
  let profilesWithDetails = 0
  let totalTrackedPageViews = 0
  let totalAdImpressions = 0
  let totalAdClicks = 0

  const records = users.map((u) => {
    const tel = telemetryMap.get(u.id) ?? normalizeTelemetryRecord(null)
    if (tel.consent.acknowledgedAt) acknowledgedUsers += 1
    if (tel.consent.usageAndRouteTracking) trackingEnabledUsers += 1
    if (tel.consent.deviceAndEnvironment) deviceEnabledUsers += 1
    if (tel.consent.personalizedAdsAndPush) adsEnabledUsers += 1
    if (
      tel.profile.phone ||
      tel.profile.city ||
      tel.profile.country ||
      tel.profile.occupation ||
      tel.profile.organization ||
      tel.profile.interests.length > 0
    ) {
      profilesWithDetails += 1
    }

    totalTrackedPageViews += tel.counters.totalPageViews
    totalAdImpressions += tel.counters.adImpressions
    totalAdClicks += tel.counters.adClicks

    for (const [route, count] of Object.entries(tel.counters.routeVisits)) {
      routeTotals.set(route, (routeTotals.get(route) ?? 0) + count)
    }
    for (const interest of tel.profile.interests) {
      interestTotals.set(interest, (interestTotals.get(interest) ?? 0) + 1)
    }
    if (tel.device?.deviceType) {
      deviceTotals.set(tel.device.deviceType, (deviceTotals.get(tel.device.deviceType) ?? 0) + 1)
    }

    const usage = usageMap.get(u.id)
    return {
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      isActive: u.isActive,
      emailVerified: Boolean(u.emailVerified),
      ageVerified: u.ageVerified,
      createdAt: u.createdAt.toISOString(),
      planName: u.subscriptions[0]?.plan.name ?? 'Free',
      conversationsCount: u._count.conversations,
      requestsCount: usage?.requests ?? u._count.usageRecords,
      billableUnits: usage?.billableUnits ?? '0',
      memoriesCount: memoryCountMap.get(u.id) ?? 0,
      consent: tel.consent,
      profile: tel.profile,
      device: tel.device,
      counters: tel.counters,
      recentEvents: tel.events.slice(0, 12),
    }
  })

  const payload = {
    summary: {
      totalUsers: users.length,
      acknowledgedUsers,
      trackingEnabledUsers,
      deviceEnabledUsers,
      adsEnabledUsers,
      profilesWithDetails,
      totalTrackedPageViews,
      totalAdImpressions,
      totalAdClicks,
      topRoutes: [...routeTotals.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 12)
        .map(([path, visits]) => ({ path, visits })),
      interestBreakdown: [...interestTotals.entries()]
        .sort((a, b) => b[1] - a[1])
        .map(([interest, count]) => ({ interest, count })),
      deviceBreakdown: [...deviceTotals.entries()]
        .sort((a, b) => b[1] - a[1])
        .map(([deviceType, count]) => ({ deviceType, count })),
    },
    users: records,
  }

  if (new URL(request.url).searchParams.get('export') === '1') {
    return new NextResponse(JSON.stringify(payload, null, 2), {
      status: 200,
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'content-disposition': 'attachment; filename="omniai-admin-user-data.json"',
        'cache-control': 'no-store',
      },
    })
  }

  return jsonNoStore(payload)
}
