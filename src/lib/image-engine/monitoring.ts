import { getPrisma } from '../prisma.ts'
import { getVerifiedActiveDomains } from './active-domains-pool.ts'
import { getDomainDiscoveryMetrics, type DomainDiscoveryMetrics } from './domain-discovery.ts'
import { getTruthfulSourceMetrics } from './source-registry.ts'

export interface ImageMonitoringDashboardPayload {
  generatedAt: string
  metrics: {
    configuredSources: number
    activeSources: number
    indexedSources: number
    failingSources: number
    rateLimitedSources: number
    authRequiredSources: number
    blockedSources: number
    unsupportedSources: number
    catalogDomainsCount: number
    lastSuccessfulFetch: string | null
    newlyIndexedToday: number
    totalUniqueIndexedImages: number
    duplicateImagesRejected: number
    imagesIndexedPerHour: number
    avgDiscoveryDelaySec: number | null
    providerRateLimitErrors: number
    lastCompletedDailyRefresh: string | null
  }
  queueStatus: {
    queued: number
    running: number
    retrying: number
    failed: number
    completed24h: number
    recentJobs: Array<{
      id: string
      jobType: string
      targetKey: string | null
      status: string
      attempts: number
      imagesDiscovered: number
      imagesIndexed: number
      duplicatesRejected: number
      rateLimitErrors: number
      errorMessage: string | null
      startedAt: string | null
      completedAt: string | null
      createdAt: string
    }>
  }
  failingSourceDetails: Array<{
    id: string
    domain: string
    name: string
    status: string
    connectorType: string
    failureCount: number
    consecutiveFailures: number
    retryStatus: string
    rateLimitStatus: string
    lastCheckedAt: string | null
    lastError: string | null
    nextCheckAt: string | null
  }>
  sources: Array<{
    id: string
    domain: string
    name: string
    category: string
    connectorType: string
    status: string
    priority: string
    authRequired: boolean
    isVerified: boolean
    uniqueImagesCount: number
    duplicatesRejectedCount: number
    rateLimitErrors: number
    failureCount: number
    lastCheckedAt: string | null
    lastSuccessAt: string | null
    lastPublishedAt: string | null
    nextCheckAt: string | null
    lastError: string | null
  }>
  monitoredCreators: Array<{
    id: string
    name: string
    slug: string
    achievableRefreshDelaySec: number
    platformLimitations: string | null
    lastCheckedAt: string | null
    lastNewImageAt: string | null
    nextCheckAt: string | null
    totalIndexedImages: number
    isActive: boolean
  }>
  topQueries: Array<{
    query: string
    searchCount: number
    recent24hCount: number
    lastSearchedAt: string
  }>
  realtimeProviders: Array<{
    id: string
    name: string
    endpoint: string
    kind: 'Keyless Engine' | 'Local DB Index' | 'API-Key Engine'
    status: 'ACTIVE' | 'AUTH_REQUIRED'
    note: string
  }>
  discoveryMetrics: DomainDiscoveryMetrics
}

export async function getImageMonitoringDashboard(): Promise<ImageMonitoringDashboardPayload> {
  const db = getPrisma()
  const now = new Date()
  const startOfUtcDay = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
  const oneHourAgo = new Date(now.getTime() - 3600 * 1000)
  const twentyFourHoursAgo = new Date(now.getTime() - 24 * 3600 * 1000)

  const [
    sourceMetrics,
    newlyIndexedToday,
    indexedLastHour,
    sourceAgg,
    lastDailyRefresh,
    queueCounts,
    completed24h,
    recentJobs,
    allSources,
    monitoredCreators,
    topQueries,
    discoveryMetrics,
  ] = await Promise.all([
    getTruthfulSourceMetrics(),
    db.indexedImage.count({ where: { indexedAt: { gte: startOfUtcDay } } }),
    db.indexedImage.count({ where: { indexedAt: { gte: oneHourAgo } } }),
    db.imageSource.aggregate({
      _sum: { duplicatesRejectedCount: true, rateLimitErrors: true },
      _avg: { avgDiscoveryDelaySec: true },
    }),
    db.imageIngestionJob.findFirst({
      where: { jobType: 'daily_refresh', status: 'COMPLETED' },
      orderBy: { completedAt: 'desc' },
      select: { completedAt: true },
    }),
    db.imageIngestionJob.groupBy({
      by: ['status'],
      _count: { _all: true },
    }),
    db.imageIngestionJob.count({
      where: { status: 'COMPLETED', completedAt: { gte: twentyFourHoursAgo } },
    }),
    db.imageIngestionJob.findMany({
      orderBy: { createdAt: 'desc' },
      take: 15,
    }),
    db.imageSource.findMany({
      orderBy: [{ status: 'asc' }, { uniqueImagesCount: 'desc' }, { domain: 'asc' }],
      take: 150,
    }),
    db.monitoredCreator.findMany({
      where: { slug: { notIn: ['avneet-kaur', 'virat-kohli'] } },
      orderBy: [{ priority: 'desc' }, { name: 'asc' }],
    }),
    db.imageSearchQueryStat.findMany({
      orderBy: [{ recent24hCount: 'desc' }, { searchCount: 'desc' }],
      take: 12,
    }),
    getDomainDiscoveryMetrics(),
  ])

  const qMap = new Map(queueCounts.map((q) => [q.status, q._count._all]))

  const failingSourceDetails = allSources
    .filter((s) => s.status === 'FAILING' || s.status === 'RATE_LIMITED' || s.status === 'BLOCKED')
    .map((s) => ({
      id: s.id,
      domain: s.domain,
      name: s.name,
      status: s.status,
      connectorType: s.connectorType,
      failureCount: s.failureCount,
      consecutiveFailures: s.consecutiveFailures,
      retryStatus: s.retryStatus,
      rateLimitStatus: s.rateLimitStatus,
      lastCheckedAt: s.lastCheckedAt?.toISOString() ?? null,
      lastError: s.lastError,
      nextCheckAt: s.nextCheckAt?.toISOString() ?? null,
    }))

  return {
    generatedAt: now.toISOString(),
    metrics: {
      configuredSources: sourceMetrics.configuredSources,
      activeSources: sourceMetrics.activeSources,
      indexedSources: sourceMetrics.indexedSources,
      failingSources: sourceMetrics.failingSources,
      rateLimitedSources: sourceMetrics.rateLimitedSources,
      authRequiredSources: sourceMetrics.authRequiredSources,
      blockedSources: sourceMetrics.blockedSources,
      unsupportedSources: sourceMetrics.unsupportedSources,
      catalogDomainsCount: sourceMetrics.catalogDomainsCount,
      lastSuccessfulFetch: sourceMetrics.lastSuccessfulFetch,
      newlyIndexedToday,
      totalUniqueIndexedImages: sourceMetrics.totalUniqueIndexedImages,
      duplicateImagesRejected: sourceAgg._sum.duplicatesRejectedCount ?? 0,
      imagesIndexedPerHour: indexedLastHour,
      avgDiscoveryDelaySec:
        sourceAgg._avg.avgDiscoveryDelaySec !== null ? Math.round(sourceAgg._avg.avgDiscoveryDelaySec) : null,
      providerRateLimitErrors: sourceAgg._sum.rateLimitErrors ?? 0,
      lastCompletedDailyRefresh: lastDailyRefresh?.completedAt?.toISOString() ?? null,
    },
    queueStatus: {
      queued: qMap.get('QUEUED') ?? 0,
      running: qMap.get('RUNNING') ?? 0,
      retrying: qMap.get('RETRYING') ?? 0,
      failed: qMap.get('FAILED') ?? 0,
      completed24h,
      recentJobs: recentJobs.map((j) => ({
        id: j.id,
        jobType: j.jobType,
        targetKey: j.targetKey,
        status: j.status,
        attempts: j.attempts,
        imagesDiscovered: j.imagesDiscovered,
        imagesIndexed: j.imagesIndexed,
        duplicatesRejected: j.duplicatesRejected,
        rateLimitErrors: j.rateLimitErrors,
        errorMessage: j.errorMessage,
        startedAt: j.startedAt?.toISOString() ?? null,
        completedAt: j.completedAt?.toISOString() ?? null,
        createdAt: j.createdAt.toISOString(),
      })),
    },
    failingSourceDetails,
    sources: allSources.map((s) => ({
      id: s.id,
      domain: s.domain,
      name: s.name,
      category: s.category,
      connectorType: s.connectorType,
      status: s.status,
      priority: s.priority,
      authRequired: s.authRequired,
      isVerified: s.isVerified,
      uniqueImagesCount: s.uniqueImagesCount,
      duplicatesRejectedCount: s.duplicatesRejectedCount,
      rateLimitErrors: s.rateLimitErrors,
      failureCount: s.failureCount,
      lastCheckedAt: s.lastCheckedAt?.toISOString() ?? null,
      lastSuccessAt: s.lastSuccessAt?.toISOString() ?? null,
      lastPublishedAt: s.lastPublishedAt?.toISOString() ?? null,
      nextCheckAt: s.nextCheckAt?.toISOString() ?? null,
      lastError: s.lastError,
    })),
    monitoredCreators: monitoredCreators.map((c) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
      achievableRefreshDelaySec: c.achievableRefreshDelaySec,
      platformLimitations: c.platformLimitations,
      lastCheckedAt: c.lastCheckedAt?.toISOString() ?? null,
      lastNewImageAt: c.lastNewImageAt?.toISOString() ?? null,
      nextCheckAt: c.nextCheckAt?.toISOString() ?? null,
      totalIndexedImages: c.totalIndexedImages,
      isActive: c.isActive,
    })),
    topQueries: topQueries.map((q) => ({
      query: q.displayQuery,
      searchCount: q.searchCount,
      recent24hCount: q.recent24hCount,
      lastSearchedAt: q.lastSearchedAt.toISOString(),
    })),
    realtimeProviders: [
      {
        id: 'postgres-index',
        name: 'MAU PostgreSQL Image Index',
        endpoint: 'indexed_images',
        kind: 'Local DB Index',
        status: 'ACTIVE',
        note: `${sourceMetrics.totalUniqueIndexedImages.toLocaleString()} deduplicated images from ${sourceMetrics.indexedSources} indexed sources`,
      },
      {
        id: 'bing-web',
        name: 'Bing Web Image Index',
        endpoint: 'bing.com/images/async',
        kind: 'Keyless Engine',
        status: 'ACTIVE',
        note: 'Primary real-time multi-facet HD search & site:<domain> queries',
      },
      {
        id: 'verified-active-pool',
        name: `Verified Active Web Pool (${getVerifiedActiveDomains().length.toLocaleString()} domains)`,
        endpoint: 'data/source-audit/active-sources.txt',
        kind: 'Keyless Engine',
        status: getVerifiedActiveDomains().length > 0 ? 'ACTIVE' : 'AUTH_REQUIRED',
        note: `${getVerifiedActiveDomains().length.toLocaleString()} public websites verified ACTIVE from 100K audit, rotated live via site: search`,
      },
      {
        id: 'wikimedia',
        name: 'Wikimedia Commons API',
        endpoint: 'commons.wikimedia.org/w/api.php',
        kind: 'Keyless Engine',
        status: 'ACTIVE',
        note: 'Public encyclopedic, celebrity, science & art photography',
      },
      {
        id: 'openverse',
        name: 'Openverse Creative Commons',
        endpoint: 'api.openverse.org/v1/images/',
        kind: 'Keyless Engine',
        status: 'ACTIVE',
        note: 'Licensed CC photography & illustration index',
      },
      {
        id: 'nasa',
        name: 'NASA Images & Media API',
        endpoint: 'images-api.nasa.gov/search',
        kind: 'Keyless Engine',
        status: 'ACTIVE',
        note: 'Public-domain space & astronomy high-res imagery',
      },
      {
        id: 'google-cse',
        name: 'Google Programmable Search (CSE)',
        endpoint: 'customsearch.googleapis.com',
        kind: 'API-Key Engine',
        status: process.env.GOOGLE_CSE_API_KEY ? 'ACTIVE' : 'AUTH_REQUIRED',
        note: process.env.GOOGLE_CSE_API_KEY ? 'API key configured' : 'Needs GOOGLE_CSE_API_KEY in .env.local',
      },
      {
        id: 'brave',
        name: 'Brave Image Search API',
        endpoint: 'api.search.brave.com',
        kind: 'API-Key Engine',
        status: process.env.BRAVE_API_KEY ? 'ACTIVE' : 'AUTH_REQUIRED',
        note: process.env.BRAVE_API_KEY ? 'API key configured' : 'Needs BRAVE_API_KEY in .env.local',
      },
      {
        id: 'serpapi',
        name: 'SerpAPI Google Images',
        endpoint: 'serpapi.com',
        kind: 'API-Key Engine',
        status: process.env.SERPAPI_KEY ? 'ACTIVE' : 'AUTH_REQUIRED',
        note: process.env.SERPAPI_KEY ? 'API key configured' : 'Needs SERPAPI_KEY in .env.local',
      },
      {
        id: 'unsplash',
        name: 'Unsplash Official API',
        endpoint: 'api.unsplash.com',
        kind: 'API-Key Engine',
        status: process.env.UNSPLASH_ACCESS_KEY ? 'ACTIVE' : 'AUTH_REQUIRED',
        note: process.env.UNSPLASH_ACCESS_KEY ? 'API key configured' : 'Needs UNSPLASH_ACCESS_KEY in .env.local',
      },
      {
        id: 'pexels',
        name: 'Pexels Official API',
        endpoint: 'api.pexels.com',
        kind: 'API-Key Engine',
        status: process.env.PEXELS_API_KEY ? 'ACTIVE' : 'AUTH_REQUIRED',
        note: process.env.PEXELS_API_KEY ? 'API key configured' : 'Needs PEXELS_API_KEY in .env.local',
      },
      {
        id: 'pixabay',
        name: 'Pixabay Official API',
        endpoint: 'pixabay.com/api',
        kind: 'API-Key Engine',
        status: process.env.PIXABAY_API_KEY ? 'ACTIVE' : 'AUTH_REQUIRED',
        note: process.env.PIXABAY_API_KEY ? 'API key configured' : 'Needs PIXABAY_API_KEY in .env.local',
      },
    ],
    discoveryMetrics,
  }
}
