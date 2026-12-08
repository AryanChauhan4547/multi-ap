import { getPrisma } from '../prisma.ts'
import type { Prisma } from '../../generated/prisma/client.ts'

export type TrendingSectionKey =
  | 'trending_now'
  | 'today'
  | 'yesterday'
  | 'last_7_days'
  | 'last_30_days'
  | 'latest_uploads'
  | 'high_res_trending'

export interface TrendingScoreInputs {
  publishedAt: Date | null
  discoveredAt: Date
  engagementScore: number
  searchHits: number
  downloadCount: number
  sourceCredibility: number
  width: number
  height: number
  now?: Date
}

/**
 * Computes a genuine trending score strictly from available real signals.
 * Never fabricates popularity: `hasTrendingSignals` is true ONLY when real
 * engagement, search demand, or download signals exist.
 */
export function computeTrendingScore(input: TrendingScoreInputs): {
  trendingScore: number
  hasTrendingSignals: boolean
} {
  const now = input.now ?? new Date()
  const hasEngagement = input.engagementScore > 0
  const hasDemand = input.searchHits >= 2 || input.downloadCount >= 1
  const hasTrendingSignals = hasEngagement || hasDemand

  const refDate = input.publishedAt ?? input.discoveredAt
  const ageHours = Math.max(0, (now.getTime() - refDate.getTime()) / (3600 * 1000))
  // Half-life ~36 hours for trending velocity
  const recencyDecay = Math.exp(-ageHours / 52)

  const engagementComponent = Math.min(120, Math.max(0, input.engagementScore))
  const demandComponent = Math.min(80, input.searchHits * 4 + input.downloadCount * 12)
  const credibilityComponent = Math.max(0.2, Math.min(1, input.sourceCredibility)) * 15

  const maxDim = Math.max(input.width || 0, input.height || 0)
  const minDim = Math.min(input.width || 0, input.height || 0)
  const hdBonus = maxDim >= 3840 ? 12 : maxDim >= 1920 && minDim >= 1080 ? 8 : maxDim >= 1280 && minDim >= 720 ? 4 : 0

  if (!hasTrendingSignals) {
    // Low baseline score for ordering "Recently Published" without claiming trending status
    const recentScore = Number(((credibilityComponent + hdBonus) * recencyDecay).toFixed(3))
    return { trendingScore: recentScore, hasTrendingSignals: false }
  }

  const raw = (engagementComponent + demandComponent + credibilityComponent + hdBonus) * (0.25 + 0.75 * recencyDecay)
  return {
    trendingScore: Number(raw.toFixed(3)),
    hasTrendingSignals: true,
  }
}

/**
 * Computes UTC start/end Date bounds for "today", "yesterday", "last_7_days", "last_30_days"
 * in the user's local timezone (using JS `getTimezoneOffset()` minutes, where UTC+5:30 = -330).
 */
export function getLocalDayBounds(tzOffsetMinutes = 0, now = new Date()) {
  const clampedOffset = Math.max(-840, Math.min(840, Math.trunc(tzOffsetMinutes)))
  // Shift `now` into user's local wall-clock time as UTC fields
  const localWallMs = now.getTime() - clampedOffset * 60_000
  const localWall = new Date(localWallMs)
  const startOfLocalTodayWallMs = Date.UTC(
    localWall.getUTCFullYear(),
    localWall.getUTCMonth(),
    localWall.getUTCDate(),
    0,
    0,
    0,
    0,
  )
  const startOfTodayUtc = new Date(startOfLocalTodayWallMs + clampedOffset * 60_000)
  const startOfTomorrowUtc = new Date(startOfTodayUtc.getTime() + 24 * 3600 * 1000)
  const startOfYesterdayUtc = new Date(startOfTodayUtc.getTime() - 24 * 3600 * 1000)
  const sevenDaysAgoUtc = new Date(startOfTodayUtc.getTime() - 7 * 24 * 3600 * 1000)
  const thirtyDaysAgoUtc = new Date(startOfTodayUtc.getTime() - 30 * 24 * 3600 * 1000)

  return {
    startOfTodayUtc,
    startOfTomorrowUtc,
    startOfYesterdayUtc,
    sevenDaysAgoUtc,
    thirtyDaysAgoUtc,
  }
}

export async function recomputeAllTrendingScores(): Promise<{ updated: number; trendingCount: number }> {
  const db = getPrisma()
  const now = new Date()
  const recentWindow = new Date(now.getTime() - 45 * 24 * 3600 * 1000)

  const candidates = await db.indexedImage.findMany({
    where: {
      OR: [{ discoveredAt: { gte: recentWindow } }, { publishedAt: { gte: recentWindow } }, { hasTrendingSignals: true }],
    },
    select: {
      id: true,
      publishedAt: true,
      discoveredAt: true,
      engagementScore: true,
      searchHits: true,
      downloadCount: true,
      sourceCredibility: true,
      width: true,
      height: true,
    },
    take: 2000,
  })

  let updated = 0
  let trendingCount = 0

  const updates = candidates.map((img) => {
    const { trendingScore, hasTrendingSignals } = computeTrendingScore({
      ...img,
      now,
    })
    if (hasTrendingSignals) trendingCount++
    return { id: img.id, trendingScore, hasTrendingSignals }
  })

  const BATCH_SIZE = 100
  for (let i = 0; i < updates.length; i += BATCH_SIZE) {
    const chunk = updates.slice(i, i + BATCH_SIZE)
    await db.$transaction(
      chunk.map((item) =>
        db.indexedImage.update({
          where: { id: item.id },
          data: { trendingScore: item.trendingScore, hasTrendingSignals: item.hasTrendingSignals },
        }),
      ),
    )
    updated += chunk.length
  }

  return { updated, trendingCount }
}

export interface TrendingFeedQuery {
  section: TrendingSectionKey
  page?: number
  pageSize?: number
  tzOffsetMinutes?: number
  quality?: 'all' | '720p' | '1080p' | '2k' | '4k' | '8k'
  category?: string
  excludeIds?: string[]
}

export async function queryTrendingFeed(params: TrendingFeedQuery) {
  const db = getPrisma()
  const page = Math.max(1, params.page ?? 1)
  const pageSize = Math.max(1, Math.min(50, params.pageSize ?? 50))
  const bounds = getLocalDayBounds(params.tzOffsetMinutes ?? 0)

  const where: Prisma.IndexedImageWhereInput = {
    isAdult: false,
    isAiGenerated: false,
    isNewsThumbnail: false,
  }

  if (params.category && params.category !== 'all') {
    where.category = params.category
  }

  if (params.excludeIds && params.excludeIds.length > 0) {
    where.id = { notIn: params.excludeIds.slice(0, 500) }
  }

  const andClauses: Prisma.IndexedImageWhereInput[] = []

  // Quality filter using actual stored dimensions (never faked)
  if (params.quality === '720p') {
    andClauses.push({
      OR: [
        { width: { gte: 1280 }, height: { gte: 720 } },
        { width: { gte: 720 }, height: { gte: 1280 } },
      ],
    })
  } else if (params.quality === '1080p') {
    andClauses.push({
      OR: [
        { width: { gte: 1920 }, height: { gte: 1080 } },
        { width: { gte: 1080 }, height: { gte: 1920 } },
      ],
    })
  } else if (params.quality === '2k') {
    andClauses.push({
      OR: [
        { width: { gte: 2560 }, height: { gte: 1080 } },
        { width: { gte: 1080 }, height: { gte: 2560 } },
      ],
    })
  } else if (params.quality === '4k') {
    andClauses.push({
      OR: [
        { width: { gte: 3840 }, height: { gte: 1080 } },
        { width: { gte: 1080 }, height: { gte: 3840 } },
      ],
    })
  } else if (params.quality === '8k') {
    andClauses.push({
      OR: [
        { width: { gte: 7680 }, height: { gte: 1080 } },
        { width: { gte: 1080 }, height: { gte: 7680 } },
      ],
    })
  }

  let orderBy: Prisma.IndexedImageOrderByWithRelationInput[] = [
    { trendingScore: 'desc' },
    { publishedAt: 'desc' },
    { discoveredAt: 'desc' },
  ]

  let sectionLabel = 'Trending Now'
  let requiresTrendingSignals = false

  switch (params.section) {
    case 'trending_now':
      sectionLabel = 'Trending Now'
      requiresTrendingSignals = true
      where.hasTrendingSignals = true
      where.discoveredAt = { gte: bounds.sevenDaysAgoUtc }
      break
    case 'today':
      sectionLabel = 'Today'
      // Strictly filter by genuine publishedAt — NEVER label old photos as Today!
      where.publishedAt = { gte: bounds.startOfTodayUtc, lt: bounds.startOfTomorrowUtc }
      orderBy = [{ publishedAt: 'desc' }, { trendingScore: 'desc' }]
      break
    case 'yesterday':
      sectionLabel = 'Yesterday'
      where.publishedAt = { gte: bounds.startOfYesterdayUtc, lt: bounds.startOfTodayUtc }
      orderBy = [{ publishedAt: 'desc' }, { trendingScore: 'desc' }]
      break
    case 'last_7_days':
      sectionLabel = 'Last 7 Days'
      where.publishedAt = { gte: bounds.sevenDaysAgoUtc }
      orderBy = [{ trendingScore: 'desc' }, { publishedAt: 'desc' }]
      break
    case 'last_30_days':
      sectionLabel = 'Last 30 Days'
      where.publishedAt = { gte: bounds.thirtyDaysAgoUtc }
      orderBy = [{ trendingScore: 'desc' }, { publishedAt: 'desc' }]
      break
    case 'latest_uploads':
      sectionLabel = 'Latest Uploads'
      where.publishedAt = { not: null }
      orderBy = [{ publishedAt: 'desc' }, { discoveredAt: 'desc' }]
      break
    case 'high_res_trending':
      sectionLabel = 'High-Resolution Trending'
      requiresTrendingSignals = true
      where.hasTrendingSignals = true
      andClauses.push({
        OR: [
          { width: { gte: 1920 }, height: { gte: 1080 } },
          { width: { gte: 1080 }, height: { gte: 1920 } },
        ],
      })
      orderBy = [{ trendingScore: 'desc' }, { width: 'desc' }, { publishedAt: 'desc' }]
      break
  }

  if (andClauses.length > 0) {
    where.AND = andClauses
  }

  let [total, rows] = await Promise.all([
    db.indexedImage.count({ where }),
    db.indexedImage.findMany({
      where,
      orderBy,
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ])

  // Truthful fallback: if a trending section has no items with popularity signals yet,
  // explicitly fall back to "Recently Published" and mark `fallbackToRecentlyPublished = true`
  // so the UI NEVER falsely labels them as Trending!
  let fallbackToRecentlyPublished = false
  if (requiresTrendingSignals && total === 0) {
    fallbackToRecentlyPublished = true
    sectionLabel =
      params.section === 'high_res_trending' ? 'High-Resolution Recently Published' : 'Recently Published'
    const recentWhere: Prisma.IndexedImageWhereInput = {
      ...where,
      hasTrendingSignals: undefined,
      discoveredAt: undefined,
      ...(params.section === 'high_res_trending' ? {} : { publishedAt: { not: null } }),
    }
    ;[total, rows] = await Promise.all([
      db.indexedImage.count({ where: recentWhere }),
      db.indexedImage.findMany({
        where: recentWhere,
        orderBy: [{ publishedAt: 'desc' }, { discoveredAt: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ])
  }

  return {
    section: params.section,
    sectionLabel,
    fallbackToRecentlyPublished,
    page,
    pageSize,
    totalAvailable: total,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    hasMore: page * pageSize < total,
    items: rows.map((r) => ({
      id: r.id,
      title: r.title,
      url: r.fullUrl,
      fullUrl: r.fullUrl,
      thumbUrl: r.thumbUrl,
      source: r.sourceUrl,
      domain: r.domain,
      width: r.width,
      height: r.height,
      provider: r.provider,
      category: r.category,
      license: r.license,
      creatorName: r.creatorName,
      publishedAt: r.publishedAt?.toISOString() ?? null,
      publishedAtVerified: r.publishedAtVerified,
      discoveredAt: r.discoveredAt.toISOString(),
      indexedAt: r.indexedAt.toISOString(),
      trendingScore: r.trendingScore,
      hasTrendingSignals: r.hasTrendingSignals,
      badgeLabel: r.hasTrendingSignals ? 'Trending' : 'Recently Published',
      engagementScore: r.engagementScore,
      matchesSubject: true,
      isCleanPhoto: r.isCleanPhoto,
    })),
  }
}
