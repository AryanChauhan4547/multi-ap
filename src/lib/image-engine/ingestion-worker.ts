import { getPrisma } from '../prisma.ts'
import type { Prisma } from '../../generated/prisma/client.ts'
import {
  fetchArticConnector,
  fetchFlickrPublicFeed,
  fetchImageSitemap,
  fetchNasaConnector,
  fetchOpenverseConnector,
  fetchPublicWebFeedConnector,
  fetchRedditPublicImages,
  fetchRssImageFeed,
  fetchWikimediaConnector,
  type DiscoveredImage,
} from './connectors.ts'
import {
  buildDedupSignature,
  isNearDuplicateHash,
  probeImageDimensionsFast,
  probeImageVisualFingerprint,
} from './dedup.ts'
import { auditImageSources, syncSourceRegistryToDb } from './source-registry.ts'
import { computeTrendingScore, recomputeAllTrendingScores } from './trending.ts'

export interface IngestionBatchStats {
  discovered: number
  indexed: number
  upgraded: number
  duplicatesRejected: number
  invalidRejected: number
}

/**
 * Globally deduplicates and indexes a batch of discovered images into PostgreSQL `indexed_images`.
 * - Checks canonicalUrl, cdnKey, filenameStemKey, contentHash, and perceptualHash (dHash <= 8).
 * - Upgrades existing records when a higher-resolution legitimate copy arrives.
 * - Keeps `publishedAt`, `discoveredAt`, and `indexedAt` strictly separate.
 * - Updates source counters (`uniqueImagesCount`, `duplicatesRejectedCount`, `lastPublishedAt`, `avgDiscoveryDelaySec`).
 */
export async function ingestImageBatch(
  items: DiscoveredImage[],
  options?: {
    sourceDomain?: string
    probeMissingDimensions?: boolean
    maxProbes?: number
  },
): Promise<IngestionBatchStats> {
  const db = getPrisma()
  const stats: IngestionBatchStats = {
    discovered: items.length,
    indexed: 0,
    upgraded: 0,
    duplicatesRejected: 0,
    invalidRejected: 0,
  }
  if (items.length === 0) return stats

  const sourceRecord = options?.sourceDomain
    ? await db.imageSource.findUnique({ where: { domain: options.sourceDomain.toLowerCase() } })
    : null

  let probesUsed = 0
  const maxProbes = options?.maxProbes ?? 16
  let newestPublishedAt: Date | null = null
  const discoveryDelays: number[] = []

  // Pre-load recent perceptual hashes in this batch's domains/categories for near-duplicate check
  const recentWithPhash = await db.indexedImage.findMany({
    where: { perceptualHash: { not: null } },
    orderBy: { indexedAt: 'desc' },
    take: 400,
    select: {
      id: true,
      perceptualHash: true,
      width: true,
      height: true,
      engagementScore: true,
      searchHits: true,
      downloadCount: true,
      publishedAt: true,
      discoveredAt: true,
    },
  })

  for (const item of items) {
    if (!item.fullUrl || item.isAiGenerated || item.isNewsThumbnail) {
      stats.invalidRejected++
      continue
    }

    const sig = buildDedupSignature(item.fullUrl)
    let width = item.width || 0
    let height = item.height || 0
    let contentHash: string | null = null
    let perceptualHash: string | null = null
    let fileSizeBytes: number | null = null
    let mimeType: string | null = item.mimeType ?? null

    // 1. Check for existing duplicate by canonicalUrl, cdnKey, or filenameStemKey BEFORE network probing
    const orClauses: Prisma.IndexedImageWhereInput[] = [{ canonicalUrl: sig.canonicalUrl }]
    if (sig.cdnKey) orClauses.push({ cdnKey: sig.cdnKey })
    if (sig.filenameStemKey) orClauses.push({ filenameStemKey: sig.filenameStemKey })

    let existing = await db.indexedImage.findFirst({
      where: { OR: orClauses },
      select: {
        id: true,
        width: true,
        height: true,
        engagementScore: true,
        searchHits: true,
        downloadCount: true,
        publishedAt: true,
        discoveredAt: true,
      },
    })

    // Only probe remote image headers if dimensions are missing AND either the image is new or existing has 0x0
    if (
      options?.probeMissingDimensions &&
      (width === 0 || height === 0) &&
      (!existing || existing.width === 0 || existing.height === 0) &&
      probesUsed < maxProbes
    ) {
      probesUsed++
      const fast = await probeImageDimensionsFast(item.fullUrl)
      if (fast) {
        width = fast.width
        height = fast.height
        fileSizeBytes = fast.fileSizeBytes
        mimeType = fast.mimeType
      } else if (probesUsed <= 3) {
        const probe = await probeImageVisualFingerprint(item.fullUrl)
        if (probe) {
          width = probe.width
          height = probe.height
          contentHash = probe.contentHash
          perceptualHash = probe.perceptualHash
          fileSizeBytes = probe.fileSizeBytes
          mimeType = probe.mimeType
        }
      }
    }

    if (!existing && contentHash) {
      existing = await db.indexedImage.findFirst({
        where: { contentHash },
        select: {
          id: true,
          width: true,
          height: true,
          engagementScore: true,
          searchHits: true,
          downloadCount: true,
          publishedAt: true,
          discoveredAt: true,
        },
      })
    }

    // 2. Perceptual hash near-duplicate check (Hamming distance <= 8)
    if (!existing && perceptualHash) {
      const nearMatch = recentWithPhash.find((row) => isNearDuplicateHash(row.perceptualHash, perceptualHash, 8))
      if (nearMatch) {
        existing = {
          id: nearMatch.id,
          width: nearMatch.width,
          height: nearMatch.height,
          engagementScore: nearMatch.engagementScore,
          searchHits: nearMatch.searchHits,
          downloadCount: nearMatch.downloadCount,
          publishedAt: nearMatch.publishedAt,
          discoveredAt: nearMatch.discoveredAt,
        }
      }
    }

    const now = new Date()
    const incomingPixels = width * height

    if (existing) {
      const existingPixels = existing.width * existing.height
      // Upgrade resolution or engagement/publishedAt metadata if incoming copy is genuinely better
      if (incomingPixels > existingPixels || item.engagementScore > existing.engagementScore) {
        const nextWidth = incomingPixels > existingPixels ? width : existing.width
        const nextHeight = incomingPixels > existingPixels ? height : existing.height
        const nextEngagement = Math.max(existing.engagementScore, item.engagementScore)
        const nextPubAt = existing.publishedAt ?? item.publishedAt
        const { trendingScore, hasTrendingSignals } = computeTrendingScore({
          publishedAt: nextPubAt,
          discoveredAt: existing.discoveredAt,
          engagementScore: nextEngagement,
          searchHits: existing.searchHits,
          downloadCount: existing.downloadCount,
          sourceCredibility: item.sourceCredibility,
          width: nextWidth,
          height: nextHeight,
          now,
        })
        await db.indexedImage.update({
          where: { id: existing.id },
          data: {
            ...(incomingPixels > existingPixels
              ? {
                  fullUrl: item.fullUrl,
                  thumbUrl: item.thumbUrl,
                  width: nextWidth,
                  height: nextHeight,
                  aspectRatio: nextHeight > 0 ? Number((nextWidth / nextHeight).toFixed(4)) : null,
                }
              : {}),
            engagementScore: nextEngagement,
            trendingScore,
            hasTrendingSignals,
            ...(contentHash ? { contentHash } : {}),
            ...(perceptualHash ? { perceptualHash } : {}),
          },
        })
        stats.upgraded++
      }
      stats.duplicatesRejected++
      continue
    }

    const { trendingScore, hasTrendingSignals } = computeTrendingScore({
      publishedAt: item.publishedAt,
      discoveredAt: now,
      engagementScore: item.engagementScore,
      searchHits: 0,
      downloadCount: 0,
      sourceCredibility: item.sourceCredibility,
      width,
      height,
      now,
    })

    try {
      const created = await db.indexedImage.create({
        data: {
          canonicalUrl: sig.canonicalUrl,
          fullUrl: item.fullUrl,
          thumbUrl: item.thumbUrl,
          sourceUrl: item.sourceUrl,
          domain: item.domain,
          sourceId: sourceRecord?.id ?? null,
          title: item.title.slice(0, 500),
          description: item.description?.slice(0, 1000) ?? null,
          creatorName: item.creatorName?.slice(0, 200) ?? null,
          subjectTags: Array.from(new Set(item.subjectTags.filter(Boolean))).slice(0, 15),
          category: item.category,
          provider: item.provider.slice(0, 80),
          width,
          height,
          aspectRatio: width > 0 && height > 0 ? Number((width / height).toFixed(4)) : null,
          fileSizeBytes,
          mimeType,
          license: item.license?.slice(0, 120) ?? null,
          contentHash,
          perceptualHash,
          cdnKey: sig.cdnKey,
          filenameStemKey: sig.filenameStemKey,
          publishedAt: item.publishedAt,
          publishedAtVerified: item.publishedAtVerified,
          discoveredAt: now,
          indexedAt: now,
          isCleanPhoto: item.isCleanPhoto,
          isAiGenerated: item.isAiGenerated,
          isNewsThumbnail: item.isNewsThumbnail,
          isAdult: item.isAdult,
          relevanceConfidence: item.relevanceConfidence,
          engagementScore: item.engagementScore,
          sourceCredibility: item.sourceCredibility,
          trendingScore,
          hasTrendingSignals,
        },
        select: {
          id: true,
          perceptualHash: true,
          width: true,
          height: true,
          engagementScore: true,
          searchHits: true,
          downloadCount: true,
          publishedAt: true,
          discoveredAt: true,
        },
      })

      if (created.perceptualHash) {
        recentWithPhash.unshift(created)
      }
      stats.indexed++

      if (item.publishedAt && item.publishedAtVerified) {
        if (!newestPublishedAt || item.publishedAt > newestPublishedAt) {
          newestPublishedAt = item.publishedAt
        }
        const delaySec = Math.max(0, Math.round((now.getTime() - item.publishedAt.getTime()) / 1000))
        if (delaySec <= 30 * 24 * 3600) {
          discoveryDelays.push(delaySec)
        }
      }
    } catch {
      // Unique constraint race -> count as duplicate rejected
      stats.duplicatesRejected++
    }
  }

  if (sourceRecord) {
    const avgDelay =
      discoveryDelays.length > 0
        ? Math.round(discoveryDelays.reduce((a, b) => a + b, 0) / discoveryDelays.length)
        : sourceRecord.avgDiscoveryDelaySec
    await db.imageSource.update({
      where: { id: sourceRecord.id },
      data: {
        uniqueImagesCount: { increment: stats.indexed },
        duplicatesRejectedCount: { increment: stats.duplicatesRejected },
        ...(newestPublishedAt ? { lastPublishedAt: newestPublishedAt } : {}),
        ...(avgDelay !== null ? { avgDiscoveryDelaySec: avgDelay } : {}),
      },
    })
  }

  return stats
}

/**
 * Cleans up legacy pre-seeded celebrity rows so only admin-added custom topics
 * are monitored on demand.
 */
export async function ensureMonitoredCreatorsSeeded() {
  const db = getPrisma()
  await db.monitoredCreator.deleteMany({
    where: {
      slug: { in: ['avneet-kaur', 'virat-kohli'] },
    },
  })
}

function slugifyTopic(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64)
}

/**
 * Adds or reactivates a custom topic monitor on demand.
 */
export async function addCustomMonitoredTopic(topicName: string) {
  const trimmed = topicName.trim()
  if (!trimmed) throw new Error('Topic name is required.')
  const slug = slugifyTopic(trimmed)
  if (!slug) throw new Error('Topic name must contain alphanumeric characters.')

  const db = getPrisma()
  return db.monitoredCreator.upsert({
    where: { slug },
    create: {
      name: trimmed,
      slug,
      aliases: [trimmed],
      officialSources: [
        { type: 'wikimedia_search', query: trimmed, permitted: true },
        { type: 'flickr_feed', tags: trimmed.toLowerCase(), permitted: true },
        { type: 'openverse_search', query: trimmed, permitted: true },
        { type: 'reddit_search', query: trimmed, permitted: true },
      ],
      achievableRefreshDelaySec: 1800,
      platformLimitations:
        'Monitored on demand via permitted public APIs and feeds (Wikimedia Commons, Openverse, Flickr public feed, Reddit public JSON).',
      priority: 80,
      isActive: true,
      nextCheckAt: new Date(),
    },
    update: {
      name: trimmed,
      isActive: true,
      nextCheckAt: new Date(),
    },
  })
}

/**
 * Removes a custom topic monitor by slug.
 */
export async function removeCustomMonitoredTopic(slug: string) {
  const db = getPrisma()
  await db.monitoredCreator.deleteMany({ where: { slug } })
}

/**
 * Runs a creator-specific public-source check (e.g. Avneet Kaur), strictly filtering
 * for subject relevance and authenticity, deduplicating, and recording genuine timestamps.
 */
export async function syncMonitoredCreator(slug: string): Promise<IngestionBatchStats & { creatorName: string }> {
  await ensureMonitoredCreatorsSeeded()
  const db = getPrisma()
  const creator = await db.monitoredCreator.findUnique({ where: { slug } })
  if (!creator) throw new Error(`Monitored creator "${slug}" not found.`)

  const job = await db.imageIngestionJob.create({
    data: {
      jobType: 'creator_watch',
      targetKey: creator.name,
      status: 'RUNNING',
      priority: creator.priority,
      attempts: 1,
      startedAt: new Date(),
    },
  })

  try {
    const [wikiRes, flickrRes, openverseRes, redditRes] = await Promise.all([
      fetchWikimediaConnector({ query: creator.name, mode: 'search', limit: 20 }),
      fetchFlickrPublicFeed({ tags: creator.name }),
      fetchOpenverseConnector({ query: creator.name, limit: 20 }),
      fetchRedditPublicImages({ query: creator.name, sort: 'new', limit: 15 }),
    ])

    // Strict relevance filter: only keep images genuinely matching the creator and clean photo rules
    const combined = [...wikiRes.items, ...flickrRes.items, ...openverseRes.items, ...redditRes.items]
      .filter((img) => img.matchesSubject && img.isCleanPhoto && !img.isAiGenerated && !img.isNewsThumbnail)
      .map((img) => ({
        ...img,
        creatorName: creator.name,
        category: 'entertainment',
        subjectTags: Array.from(new Set([creator.name.toLowerCase(), ...img.subjectTags])),
      }))

    const stats = await ingestImageBatch(combined, { probeMissingDimensions: true, maxProbes: 6 })
    const now = new Date()

    await db.monitoredCreator.update({
      where: { id: creator.id },
      data: {
        lastCheckedAt: now,
        ...(stats.indexed > 0 ? { lastNewImageAt: now } : {}),
        nextCheckAt: new Date(now.getTime() + creator.achievableRefreshDelaySec * 1000),
        totalIndexedImages: { increment: stats.indexed },
      },
    })

    await db.imageIngestionJob.update({
      where: { id: job.id },
      data: {
        status: 'COMPLETED',
        imagesDiscovered: stats.discovered,
        imagesIndexed: stats.indexed,
        duplicatesRejected: stats.duplicatesRejected,
        completedAt: new Date(),
      },
    })

    return { creatorName: creator.name, ...stats }
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Creator sync failed'
    await db.imageIngestionJob.update({
      where: { id: job.id },
      data: {
        status: 'RETRYING',
        errorMessage: msg.slice(0, 400),
        nextRetryAt: new Date(Date.now() + 120_000),
      },
    })
    throw err
  }
}

/**
 * Executes a single continuous ingestion cycle across all active public connectors
 * (Wikimedia recent uploads, NASA IOTD RSS, NASA API, Flickr public feed,
 * Reddit public photography/wallpaper feeds, Openverse, Art Institute of Chicago).
 */
export async function runContinuousIngestionCycle(options?: {
  onlyDomain?: string
  probeMissingDimensions?: boolean
}): Promise<{
  jobId: string
  discovered: number
  indexed: number
  duplicatesRejected: number
  rateLimitErrors: number
  sourcesProcessed: number
}> {
  await syncSourceRegistryToDb()
  await ensureMonitoredCreatorsSeeded()
  const db = getPrisma()

  const job = await db.imageIngestionJob.create({
    data: {
      jobType: options?.onlyDomain ? 'source_ingest' : 'continuous_ingest',
      targetKey: options?.onlyDomain ?? 'all_active_sources',
      status: 'RUNNING',
      priority: 80,
      attempts: 1,
      startedAt: new Date(),
    },
  })

  let totalDiscovered = 0
  let totalIndexed = 0
  let totalDups = 0
  let totalRateLimits = 0
  let sourcesProcessed = 0

  const tasks: Array<{ domain: string; run: () => Promise<Awaited<ReturnType<typeof fetchWikimediaConnector>>> }> = [
    {
      domain: 'commons.wikimedia.org',
      run: () => fetchWikimediaConnector({ mode: 'recent', limit: 30 }),
    },
    {
      domain: 'nasa.gov',
      run: () =>
        fetchRssImageFeed({
          feedUrl: 'https://www.nasa.gov/feeds/iotd-feed/',
          providerName: 'NASA Image of the Day',
          category: 'science',
        }),
    },
    {
      domain: 'images.nasa.gov',
      run: () => fetchNasaConnector({ query: 'earth space nebula', limit: 20 }),
    },
    {
      domain: 'flickr.com',
      run: () => fetchFlickrPublicFeed({ tags: 'landscape,architecture,nature' }),
    },
    {
      domain: 'reddit.com',
      run: async () => {
        const [earth, pics, wall] = await Promise.all([
          fetchRedditPublicImages({ subreddit: 'EarthPorn', sort: 'hot', limit: 20 }),
          fetchRedditPublicImages({ subreddit: 'itookapicture', sort: 'hot', limit: 20 }),
          fetchRedditPublicImages({ subreddit: 'wallpaper', sort: 'hot', limit: 15 }),
        ])
        return {
          items: [...earth.items, ...pics.items, ...wall.items],
          rateLimited: Boolean(earth.rateLimited || pics.rateLimited || wall.rateLimited),
          error: earth.error || pics.error || wall.error,
        }
      },
    },
    {
      domain: 'openverse.org',
      run: () => fetchOpenverseConnector({ query: 'mountain landscape architecture', limit: 20 }),
    },
    {
      domain: 'artic.edu',
      run: () => fetchArticConnector({ query: 'impressionism landscape', limit: 15 }),
    },
  ]

  const filteredTasks = options?.onlyDomain
    ? tasks.filter((t) => t.domain === options.onlyDomain?.toLowerCase())
    : tasks

  // Also wire a prioritized slice of ACTIVE `public_web_feed` sources so curated web sources
  // continuously contribute real unique indexed images to PostgreSQL (rotating least-indexed first).
  const publicFeedSources = options?.onlyDomain
    ? filteredTasks.length === 0
      ? await db.imageSource.findMany({
          where: {
            domain: options.onlyDomain.toLowerCase(),
            connectorType: 'public_web_feed',
          },
          take: 1,
        })
      : []
    : await db.imageSource.findMany({
        where: {
          connectorType: 'public_web_feed',
          status: 'ACTIVE',
        },
        orderBy: [{ uniqueImagesCount: 'asc' }, { lastSuccessAt: 'asc' }, { domain: 'asc' }],
        take: 12,
      })

  const publicFeedTasks: Array<{
    domain: string
    run: () => Promise<Awaited<ReturnType<typeof fetchPublicWebFeedConnector>>>
  }> = publicFeedSources.map((src) => ({
    domain: src.domain,
    run: () =>
      fetchPublicWebFeedConnector({
        domain: src.domain,
        providerName: src.name,
        category: src.category,
        limit: 10,
        timeoutMs: 4_000,
        probeOnly: false,
      }),
  }))

  const executeSourceTask = async (
    task: { domain: string; run: () => Promise<Awaited<ReturnType<typeof fetchWikimediaConnector>>> },
    maxProbes: number,
  ) => {
    sourcesProcessed++
    const now = new Date()
    const sourceRow = await db.imageSource.findUnique({ where: { domain: task.domain } })
    try {
      const res = await task.run()
      if (res.rateLimited) {
        totalRateLimits++
        if (sourceRow) {
          await db.imageSource.update({
            where: { id: sourceRow.id },
            data: {
              status: 'RATE_LIMITED',
              lastCheckedAt: now,
              rateLimitErrors: { increment: 1 },
              rateLimitStatus: 'limited',
              rateLimitResetAt: new Date(now.getTime() + 300_000),
              lastError: res.error ?? 'Rate limited (429)',
              nextCheckAt: new Date(now.getTime() + 300_000),
            },
          })
        }
        return
      }

      if (res.items.length > 0) {
        const batchStats = await ingestImageBatch(res.items, {
          sourceDomain: task.domain,
          probeMissingDimensions: options?.probeMissingDimensions ?? true,
          maxProbes,
        })
        totalDiscovered += batchStats.discovered
        totalIndexed += batchStats.indexed
        totalDups += batchStats.duplicatesRejected
        if (sourceRow) {
          await db.imageSource.update({
            where: { id: sourceRow.id },
            data: {
              status: 'ACTIVE',
              isVerified: true,
              lastCheckedAt: now,
              lastSuccessAt: now,
              consecutiveFailures: 0,
              retryStatus: 'idle',
              rateLimitStatus: 'ok',
              lastError: null,
              ...(res.checkpoint ? { checkpoint: res.checkpoint as Prisma.InputJsonValue } : {}),
              nextCheckAt: new Date(now.getTime() + (sourceRow.priority === 'HIGH' ? 30 * 60 * 1000 : 6 * 3600 * 1000)),
            },
          })
        }
      } else if (res.error && sourceRow) {
        const nextStatus = res.httpStatus === 403 ? 'BLOCKED' : res.httpStatus === 401 ? 'AUTH_REQUIRED' : 'FAILING'
        await db.imageSource.update({
          where: { id: sourceRow.id },
          data: {
            status: nextStatus,
            lastCheckedAt: now,
            failureCount: { increment: 1 },
            consecutiveFailures: { increment: 1 },
            retryStatus: nextStatus === 'FAILING' ? 'retrying' : 'backoff',
            lastError: res.error.slice(0, 300),
            nextCheckAt: new Date(now.getTime() + Math.min(3600, 60 * Math.pow(2, sourceRow.consecutiveFailures)) * 1000),
          },
        })
      }
    } catch (err) {
      if (sourceRow) {
        await db.imageSource.update({
          where: { id: sourceRow.id },
          data: {
            status: 'FAILING',
            lastCheckedAt: now,
            failureCount: { increment: 1 },
            consecutiveFailures: { increment: 1 },
            retryStatus: 'retrying',
            lastError: err instanceof Error ? err.message.slice(0, 300) : 'Ingestion error',
            nextCheckAt: new Date(now.getTime() + Math.min(3600, 60 * Math.pow(2, sourceRow.consecutiveFailures)) * 1000),
          },
        })
      }
    }
  }

  for (const task of filteredTasks) {
    await executeSourceTask(task, 16)
  }

  const PUBLIC_FEED_CONCURRENCY = 4
  for (let i = 0; i < publicFeedTasks.length; i += PUBLIC_FEED_CONCURRENCY) {
    const chunk = publicFeedTasks.slice(i, i + PUBLIC_FEED_CONCURRENCY)
    await Promise.all(chunk.map((task) => executeSourceTask(task, 6)))
  }

  // Recompute trending scores from real signals after ingestion
  await recomputeAllTrendingScores()

  await db.imageIngestionJob.update({
    where: { id: job.id },
    data: {
      status: 'COMPLETED',
      imagesDiscovered: totalDiscovered,
      imagesIndexed: totalIndexed,
      duplicatesRejected: totalDups,
      rateLimitErrors: totalRateLimits,
      completedAt: new Date(),
    },
  })

  return {
    jobId: job.id,
    discovered: totalDiscovered,
    indexed: totalIndexed,
    duplicatesRejected: totalDups,
    rateLimitErrors: totalRateLimits,
    sourcesProcessed,
  }
}

/**
 * Full daily refresh job:
 * 1. Audits all configured sources (health check)
 * 2. Runs continuous ingestion across all active connectors
 * 3. Syncs monitored creators (including Avneet Kaur)
 * 4. Recomputes trending scores
 * 5. Records a `daily_refresh` job row so the Admin Monitoring Dashboard shows the exact last completed timestamp.
 */
export async function runDailyRefreshJob() {
  const db = getPrisma()
  const job = await db.imageIngestionJob.create({
    data: {
      jobType: 'daily_refresh',
      targetKey: 'daily_full_refresh',
      status: 'RUNNING',
      priority: 100,
      attempts: 1,
      startedAt: new Date(),
    },
  })

  try {
    const audit = await auditImageSources()
    const ingestion = await runContinuousIngestionCycle({ probeMissingDimensions: true })
    const backfill = await backfillMissingDimensions(30)
    const creators = await db.monitoredCreator.findMany({ where: { isActive: true } })

    let creatorDiscovered = 0
    let creatorIndexed = 0
    let creatorDups = 0
    for (const c of creators) {
      try {
        const res = await syncMonitoredCreator(c.slug)
        creatorDiscovered += res.discovered
        creatorIndexed += res.indexed
        creatorDups += res.duplicatesRejected
      } catch {
        // Individual creator failure is logged on its own job; don't abort daily refresh
      }
    }

    const trending = await recomputeAllTrendingScores()

    await db.imageIngestionJob.update({
      where: { id: job.id },
      data: {
        status: 'COMPLETED',
        imagesDiscovered: ingestion.discovered + creatorDiscovered,
        imagesIndexed: ingestion.indexed + creatorIndexed,
        duplicatesRejected: ingestion.duplicatesRejected + creatorDups,
        rateLimitErrors: ingestion.rateLimitErrors,
        completedAt: new Date(),
      },
    })

    return {
      jobId: job.id,
      audit,
      ingestion,
      backfill,
      trending,
      creatorsSynced: creators.length,
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Daily refresh failed'
    await db.imageIngestionJob.update({
      where: { id: job.id },
      data: {
        status: 'FAILED',
        errorMessage: msg.slice(0, 400),
        completedAt: new Date(),
      },
    })
    throw err
  }
}

/**
 * Safely retries failed/retrying ingestion jobs with exponential backoff.
 */
export async function retryFailedJobs(): Promise<{ retried: number; succeeded: number; failed: number }> {
  const db = getPrisma()
  const now = new Date()
  const retryable = await db.imageIngestionJob.findMany({
    where: {
      status: { in: ['FAILED', 'RETRYING'] },
      attempts: { lt: 5 },
      OR: [{ nextRetryAt: null }, { nextRetryAt: { lte: now } }],
    },
    orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }],
    take: 10,
  })

  let succeeded = 0
  let failed = 0

  for (const job of retryable) {
    const nextAttempt = job.attempts + 1
    await db.imageIngestionJob.update({
      where: { id: job.id },
      data: { status: 'RUNNING', attempts: nextAttempt, startedAt: new Date(), errorMessage: null },
    })
    try {
      if (job.jobType === 'creator_watch' && job.targetKey) {
        const slug = job.targetKey.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
        await syncMonitoredCreator(slug)
      } else {
        await runContinuousIngestionCycle({ onlyDomain: job.targetKey && job.targetKey.includes('.') ? job.targetKey : undefined })
      }
      await db.imageIngestionJob.update({
        where: { id: job.id },
        data: { status: 'COMPLETED', completedAt: new Date() },
      })
      succeeded++
    } catch (err) {
      const backoffSec = Math.min(3600, 30 * Math.pow(2, nextAttempt))
      await db.imageIngestionJob.update({
        where: { id: job.id },
        data: {
          status: nextAttempt >= job.maxAttempts ? 'FAILED' : 'RETRYING',
          errorMessage: err instanceof Error ? err.message.slice(0, 400) : 'Retry failed',
          nextRetryAt: new Date(Date.now() + backoffSec * 1000),
        },
      })
      failed++
    }
  }

  return { retried: retryable.length, succeeded, failed }
}

/**
 * Backfills genuine pixel dimensions for indexed images currently stored with width=0 or height=0
 * (e.g. from RSS/Flickr feeds that omit dimensions) using fast HTTP Range header probing.
 */
export async function backfillMissingDimensions(limit = 60): Promise<{ checked: number; updated: number }> {
  const db = getPrisma()
  const rows = await db.indexedImage.findMany({
    where: { OR: [{ width: 0 }, { height: 0 }] },
    orderBy: { indexedAt: 'desc' },
    take: limit,
    select: { id: true, fullUrl: true, thumbUrl: true },
  })
  if (rows.length === 0) return { checked: 0, updated: 0 }

  let updated = 0
  const CONCURRENCY = 10
  for (let i = 0; i < rows.length; i += CONCURRENCY) {
    const chunk = rows.slice(i, i + CONCURRENCY)
    await Promise.all(
      chunk.map(async (row) => {
        const fast = await probeImageDimensionsFast(row.fullUrl)
        if (fast && fast.width > 0 && fast.height > 0) {
          await db.indexedImage.update({
            where: { id: row.id },
            data: {
              width: fast.width,
              height: fast.height,
              aspectRatio: Number((fast.width / fast.height).toFixed(4)),
              ...(fast.fileSizeBytes ? { fileSizeBytes: fast.fileSizeBytes } : {}),
              ...(fast.mimeType ? { mimeType: fast.mimeType } : {}),
            },
          })
          updated++
        }
      }),
    )
  }

  return { checked: rows.length, updated }
}

/**
 * Helper for sitemap ingestion from an admin or scheduled job.
 */
export async function ingestFromSitemap(sitemapUrl: string, providerName: string, category = 'web') {
  const res = await fetchImageSitemap({ sitemapUrl, providerName, category })
  if (res.items.length === 0) return { ...res, stats: { discovered: 0, indexed: 0, upgraded: 0, duplicatesRejected: 0, invalidRejected: 0 } }
  const stats = await ingestImageBatch(res.items, { probeMissingDimensions: true, maxProbes: 5 })
  return { ...res, stats }
}
