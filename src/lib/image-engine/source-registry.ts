import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { getPrisma } from '../prisma.ts'
import { IMAGE_SOURCE_REGISTRY } from '../image-source-registry.ts'
import type { ImageSourcePriority, ImageSourceStatus } from '../../generated/prisma/client.ts'
import { ENGINE_UA, fetchPublicWebFeedConnector } from './connectors.ts'

export interface SourceConnectorSeed {
  domain: string
  name: string
  category: string
  connectorType: string
  endpointUrl: string | null
  priority: ImageSourcePriority
  authRequired: boolean
  initialStatus: ImageSourceStatus
}

export const IMPLEMENTED_SOURCE_SEEDS: SourceConnectorSeed[] = [
  {
    domain: 'commons.wikimedia.org',
    name: 'Wikimedia Commons',
    category: 'photography',
    connectorType: 'api_wikimedia',
    endpointUrl: 'https://commons.wikimedia.org/w/api.php?action=query&format=json&list=allimages&ailimit=5',
    priority: 'HIGH',
    authRequired: false,
    initialStatus: 'CONFIGURED',
  },
  {
    domain: 'openverse.org',
    name: 'Openverse',
    category: 'photography',
    connectorType: 'api_openverse',
    endpointUrl: 'https://api.openverse.org/v1/images/?q=nature&page_size=5',
    priority: 'HIGH',
    authRequired: false,
    initialStatus: 'CONFIGURED',
  },
  {
    domain: 'images.nasa.gov',
    name: 'NASA Images API',
    category: 'science',
    connectorType: 'api_nasa',
    endpointUrl: 'https://images-api.nasa.gov/search?q=earth&media_type=image&page_size=5',
    priority: 'HIGH',
    authRequired: false,
    initialStatus: 'CONFIGURED',
  },
  {
    domain: 'nasa.gov',
    name: 'NASA Image of the Day RSS',
    category: 'science',
    connectorType: 'rss_feed',
    endpointUrl: 'https://www.nasa.gov/feeds/iotd-feed/',
    priority: 'HIGH',
    authRequired: false,
    initialStatus: 'CONFIGURED',
  },
  {
    domain: 'flickr.com',
    name: 'Flickr Public Photos Feed',
    category: 'photography',
    connectorType: 'api_flickr_feed',
    endpointUrl: 'https://www.flickr.com/services/feeds/photos_public.gne?format=json&nojsoncallback=1',
    priority: 'HIGH',
    authRequired: false,
    initialStatus: 'CONFIGURED',
  },
  {
    domain: 'reddit.com',
    name: 'Reddit Public Photography Feeds',
    category: 'photography',
    connectorType: 'api_reddit',
    endpointUrl: 'https://www.reddit.com/r/EarthPorn/hot.json?limit=5&raw_json=1',
    priority: 'HIGH',
    authRequired: false,
    initialStatus: 'CONFIGURED',
  },
  {
    domain: 'artic.edu',
    name: 'Art Institute of Chicago IIIF',
    category: 'art',
    connectorType: 'api_artic',
    endpointUrl: 'https://api.artic.edu/api/v1/artworks/search?q=landscape&limit=5',
    priority: 'NORMAL',
    authRequired: false,
    initialStatus: 'CONFIGURED',
  },
  {
    domain: 'bing.com',
    name: 'Bing Web Image Index',
    category: 'web',
    connectorType: 'api_bing',
    endpointUrl: 'https://www.bing.com/images/async?q=nature&first=1&count=5',
    priority: 'HIGH',
    authRequired: false,
    initialStatus: 'CONFIGURED',
  },
  {
    domain: 'search.brave.com',
    name: 'Brave Images API',
    category: 'web',
    connectorType: 'api_brave',
    endpointUrl: 'https://api.search.brave.com/res/v1/images/search?q=nature&count=5',
    priority: 'HIGH',
    authRequired: true,
    initialStatus: process.env.BRAVE_SEARCH_API_KEY ? 'CONFIGURED' : 'AUTH_REQUIRED',
  },
  {
    domain: 'google.com',
    name: 'Google Custom Search Images API',
    category: 'web',
    connectorType: 'api_google_cse',
    endpointUrl: 'https://www.googleapis.com/customsearch/v1',
    priority: 'HIGH',
    authRequired: true,
    initialStatus:
      process.env.GOOGLE_CUSTOM_SEARCH_API_KEY && process.env.GOOGLE_CSE_CX ? 'CONFIGURED' : 'AUTH_REQUIRED',
  },
  {
    domain: 'serpapi.com',
    name: 'SerpAPI Google Images',
    category: 'web',
    connectorType: 'api_serpapi',
    endpointUrl: 'https://serpapi.com/search.json',
    priority: 'NORMAL',
    authRequired: true,
    initialStatus: process.env.SERPAPI_KEY ? 'CONFIGURED' : 'AUTH_REQUIRED',
  },
  {
    domain: 'unsplash.com',
    name: 'Unsplash Official API',
    category: 'photography',
    connectorType: 'api_unsplash',
    endpointUrl: 'https://api.unsplash.com/photos',
    priority: 'NORMAL',
    authRequired: true,
    initialStatus: process.env.UNSPLASH_ACCESS_KEY ? 'CONFIGURED' : 'AUTH_REQUIRED',
  },
  {
    domain: 'pexels.com',
    name: 'Pexels Official API',
    category: 'photography',
    connectorType: 'api_pexels',
    endpointUrl: 'https://api.pexels.com/v1/curated',
    priority: 'NORMAL',
    authRequired: true,
    initialStatus: process.env.PEXELS_API_KEY ? 'CONFIGURED' : 'AUTH_REQUIRED',
  },
  {
    domain: 'pixabay.com',
    name: 'Pixabay Official API',
    category: 'photography',
    connectorType: 'api_pixabay',
    endpointUrl: 'https://pixabay.com/api/',
    priority: 'NORMAL',
    authRequired: true,
    initialStatus: process.env.PIXABAY_API_KEY ? 'CONFIGURED' : 'AUTH_REQUIRED',
  },
]

let cachedCatalogDomainCount: number | null = null

export async function getCatalogDomainsCount(): Promise<number> {
  if (cachedCatalogDomainCount !== null) return cachedCatalogDomainCount
  try {
    const filePath = path.join(process.cwd(), 'data', 'image-sources-100k.txt')
    const raw = await readFile(filePath, 'utf8')
    let count = 0
    for (const line of raw.split('\n')) {
      if (line.trim()) count++
    }
    cachedCatalogDomainCount = count
    return count
  } catch {
    return 0
  }
}

const SOURCE_SYNC_TTL_MS = 10 * 60 * 1000
let lastSourceSyncAt = 0
let cachedTotalConfigured = 0
let inFlightSourceSync: Promise<{ inserted: number; totalConfigured: number }> | null = null

/**
 * Ensures PostgreSQL `image_sources` is populated with all implemented specialized connectors
 * plus the curated registry sites wired to the authorized Universal Public Source Connector (`public_web_feed`).
 */
export async function syncSourceRegistryToDb(force = false): Promise<{ inserted: number; totalConfigured: number }> {
  const nowMs = Date.now()
  if (!force && lastSourceSyncAt > 0 && nowMs - lastSourceSyncAt < SOURCE_SYNC_TTL_MS) {
    return { inserted: 0, totalConfigured: cachedTotalConfigured }
  }

  if (!force && inFlightSourceSync) {
    return inFlightSourceSync
  }

  const runSync = async (): Promise<{ inserted: number; totalConfigured: number }> => {
    const db = getPrisma()
    const implementedByDomain = new Map(IMPLEMENTED_SOURCE_SEEDS.map((s) => [s.domain.toLowerCase(), s]))
    let inserted = 0
    const now = new Date()

    // 1. Batch-sync all implemented specialized connectors (single findMany + createMany + transaction updates)
    const seedDomains = IMPLEMENTED_SOURCE_SEEDS.map((s) => s.domain)
    const existingSeeds = await db.imageSource.findMany({
      where: { domain: { in: seedDomains } },
      select: { id: true, domain: true, connectorType: true, endpointUrl: true },
    })
    const existingByDomain = new Map(existingSeeds.map((row) => [row.domain.toLowerCase(), row]))

    const seedsToCreate = IMPLEMENTED_SOURCE_SEEDS.filter((seed) => !existingByDomain.has(seed.domain.toLowerCase()))
    if (seedsToCreate.length > 0) {
      const created = await db.imageSource.createMany({
        data: seedsToCreate.map((seed) => ({
          domain: seed.domain,
          name: seed.name,
          category: seed.category,
          connectorType: seed.connectorType,
          endpointUrl: seed.endpointUrl,
          priority: seed.priority,
          authRequired: seed.authRequired,
          status: seed.initialStatus,
          nextCheckAt: now,
        })),
        skipDuplicates: true,
      })
      inserted += created.count
    }

    const seedsToUpdate = IMPLEMENTED_SOURCE_SEEDS.flatMap((seed) => {
      const existing = existingByDomain.get(seed.domain.toLowerCase())
      if (!existing) return []
      if (existing.connectorType === seed.connectorType && existing.endpointUrl === seed.endpointUrl) return []
      return [{ id: existing.id, seed }]
    })
    if (seedsToUpdate.length > 0) {
      await db.$transaction(
        seedsToUpdate.map(({ id, seed }) =>
          db.imageSource.update({
            where: { id },
            data: {
              connectorType: seed.connectorType,
              endpointUrl: seed.endpointUrl,
              authRequired: seed.authRequired,
              priority: seed.priority,
            },
          }),
        ),
      )
    }

    // 2. Seed remaining curated registry sites with the Universal Public Source Connector (`public_web_feed`)
    const remaining = IMAGE_SOURCE_REGISTRY.filter((s) => !implementedByDomain.has(s.domain.toLowerCase()))
    if (remaining.length > 0) {
      const res = await db.imageSource.createMany({
        data: remaining.map((site) => ({
          domain: site.domain.toLowerCase(),
          name: site.name,
          category: site.category,
          connectorType: 'public_web_feed',
          endpointUrl: `https://${site.domain.toLowerCase()}/`,
          priority: 'NORMAL' as ImageSourcePriority,
          authRequired: false,
          status: 'CONFIGURED' as ImageSourceStatus,
          lastError: null,
          nextCheckAt: now,
        })),
        skipDuplicates: true,
      })
      inserted += res.count

      // Migrate any pre-existing `federated_web_index` / `UNSUPPORTED` rows to `public_web_feed`
      const legacyRows = await db.imageSource.findMany({
        where: {
          domain: { in: remaining.map((s) => s.domain.toLowerCase()) },
          OR: [{ connectorType: 'federated_web_index' }, { connectorType: 'unimplemented' }, { endpointUrl: null }],
        },
        select: { id: true, domain: true, status: true },
      })
      if (legacyRows.length > 0) {
        const LEGACY_BATCH_SIZE = 100
        for (let i = 0; i < legacyRows.length; i += LEGACY_BATCH_SIZE) {
          const chunk = legacyRows.slice(i, i + LEGACY_BATCH_SIZE)
          await db.$transaction(
            chunk.map((row) =>
              db.imageSource.update({
                where: { id: row.id },
                data: {
                  connectorType: 'public_web_feed',
                  endpointUrl: `https://${row.domain.toLowerCase()}/`,
                  priority: 'NORMAL',
                  ...(row.status === 'UNSUPPORTED'
                    ? { status: 'CONFIGURED', lastError: null, nextCheckAt: now }
                    : {}),
                },
              }),
            ),
          )
        }
      }
    }

    const totalConfigured = await db.imageSource.count()
    lastSourceSyncAt = Date.now()
    cachedTotalConfigured = totalConfigured
    return { inserted, totalConfigured }
  }

  if (force) {
    return runSync()
  }

  inFlightSourceSync = runSync().finally(() => {
    inFlightSourceSync = null
  })
  return inFlightSourceSync
}

export interface SourceAuditResult {
  audited: number
  active: number
  failing: number
  blocked: number
  rateLimited: number
  authRequired: number
  unsupported: number
  details: Array<{ domain: string; status: ImageSourceStatus; error?: string | null; latencyMs?: number }>
}

/**
 * Runs a real live HTTP health check against configured sources with safe concurrency (batch size 12),
 * updating PostgreSQL `image_sources` with actual status, timestamps, error details, and backoff.
 */
export async function auditImageSources(options?: {
  onlyDomain?: string
  includeUnsupported?: boolean
}): Promise<SourceAuditResult> {
  await syncSourceRegistryToDb()
  const db = getPrisma()

  const where = options?.onlyDomain
    ? { domain: options.onlyDomain.toLowerCase() }
    : options?.includeUnsupported
      ? {}
      : { connectorType: { not: 'unimplemented' } }

  const sources = await db.imageSource.findMany({ where, orderBy: [{ priority: 'asc' }, { domain: 'asc' }] })

  let active = 0
  let failing = 0
  let blocked = 0
  let rateLimited = 0
  let authRequired = 0
  let unsupported = 0
  const details: SourceAuditResult['details'] = []

  const auditSingleSource = async (src: (typeof sources)[number]) => {
    const now = new Date()

    if (!src.endpointUrl || src.connectorType === 'federated_web_index' || src.connectorType === 'unimplemented') {
      unsupported++
      details.push({ domain: src.domain, status: 'UNSUPPORTED', error: src.lastError })
      return
    }

    // Check required API keys truthfully before making network calls
    if (src.authRequired) {
      const hasKey =
        (src.connectorType === 'api_brave' && Boolean(process.env.BRAVE_SEARCH_API_KEY)) ||
        (src.connectorType === 'api_google_cse' &&
          Boolean(process.env.GOOGLE_CUSTOM_SEARCH_API_KEY && process.env.GOOGLE_CSE_CX)) ||
        (src.connectorType === 'api_serpapi' && Boolean(process.env.SERPAPI_KEY)) ||
        (src.connectorType === 'api_unsplash' && Boolean(process.env.UNSPLASH_ACCESS_KEY)) ||
        (src.connectorType === 'api_pexels' && Boolean(process.env.PEXELS_API_KEY)) ||
        (src.connectorType === 'api_pixabay' && Boolean(process.env.PIXABAY_API_KEY))

      if (!hasKey) {
        authRequired++
        await db.imageSource.update({
          where: { id: src.id },
          data: {
            status: 'AUTH_REQUIRED',
            isVerified: false,
            lastCheckedAt: now,
            lastError: 'API credentials not configured in server environment.',
            nextCheckAt: new Date(now.getTime() + 24 * 3600 * 1000),
          },
        })
        details.push({ domain: src.domain, status: 'AUTH_REQUIRED', error: 'API credentials not configured' })
        return
      }
    }

    const t0 = Date.now()

    // Universal Public Source Connector (`public_web_feed`): RSS/Atom + public HTML + federated `site:` index
    if (src.connectorType === 'public_web_feed') {
      try {
        const res = await fetchPublicWebFeedConnector({
          domain: src.domain,
          providerName: src.name,
          category: src.category,
          limit: 8,
          timeoutMs: 4_000,
          probeOnly: true,
        })
        const latencyMs = Date.now() - t0

        if (res.items.length > 0) {
          active++
          await db.$transaction([
            db.imageSource.update({
              where: { id: src.id },
              data: {
                status: 'ACTIVE',
                isVerified: true,
                lastCheckedAt: now,
                lastSuccessAt: now,
                consecutiveFailures: 0,
                retryStatus: 'idle',
                rateLimitStatus: 'ok',
                lastError: null,
                checkpoint: {
                  discoveryMethod: res.discoveryMethod ?? 'html',
                  ...(res.discoveredFeedUrl ? { discoveredFeedUrl: res.discoveredFeedUrl } : {}),
                  sampleCount: res.items.length,
                },
                nextCheckAt: new Date(now.getTime() + 6 * 3600 * 1000),
              },
            }),
            db.imageSourceCheck.create({
              data: {
                sourceId: src.id,
                domain: src.domain,
                status: res.items.length >= 3 ? 'ACTIVE_VERIFIED' : 'ACTIVE_LOW_VOLUME',
                httpStatus: res.httpStatus ?? 200,
                dnsOk: true,
                tlsOk: true,
                robotsAllowed: true,
                qualifiedImages: res.items.length,
                latencyMs,
              },
            }),
          ])
          details.push({ domain: src.domain, status: 'ACTIVE', latencyMs })
        } else if (res.rateLimited || res.httpStatus === 429) {
          rateLimited++
          const retrySec = Math.max(60, res.retryAfterSec ?? 300)
          const resetAt = new Date(now.getTime() + retrySec * 1000)
          await db.$transaction([
            db.imageSource.update({
              where: { id: src.id },
              data: {
                status: 'RATE_LIMITED',
                lastCheckedAt: now,
                failureCount: { increment: 1 },
                consecutiveFailures: { increment: 1 },
                rateLimitErrors: { increment: 1 },
                rateLimitStatus: 'limited',
                rateLimitResetAt: resetAt,
                retryStatus: 'backoff',
                lastError: (res.error ?? 'HTTP 429 Rate Limited').slice(0, 300),
                nextCheckAt: resetAt,
              },
            }),
            db.imageSourceCheck.create({
              data: {
                sourceId: src.id,
                domain: src.domain,
                status: 'RATE_LIMITED',
                httpStatus: 429,
                dnsOk: true,
                tlsOk: true,
                latencyMs,
                error: (res.error ?? 'HTTP 429 Rate Limited').slice(0, 300),
              },
            }),
          ])
          details.push({ domain: src.domain, status: 'RATE_LIMITED', error: res.error ?? 'HTTP 429', latencyMs })
        } else if (res.httpStatus === 401 || res.httpStatus === 403) {
          const nextStatus: ImageSourceStatus = res.httpStatus === 401 ? 'AUTH_REQUIRED' : 'BLOCKED'
          if (nextStatus === 'AUTH_REQUIRED') authRequired++
          else blocked++
          const nextFailures = src.consecutiveFailures + 1
          await db.$transaction([
            db.imageSource.update({
              where: { id: src.id },
              data: {
                status: nextStatus,
                isVerified: false,
                lastCheckedAt: now,
                failureCount: { increment: 1 },
                consecutiveFailures: { increment: 1 },
                retryStatus: nextFailures >= 8 ? 'dead_letter' : 'backoff',
                lastError: (res.error ?? `HTTP ${res.httpStatus}`).slice(0, 300),
                nextCheckAt: new Date(now.getTime() + (nextFailures >= 8 ? 24 : 6) * 3600 * 1000),
              },
            }),
            db.imageSourceCheck.create({
              data: {
                sourceId: src.id,
                domain: src.domain,
                status: nextStatus,
                httpStatus: res.httpStatus,
                dnsOk: true,
                tlsOk: true,
                latencyMs,
                error: (res.error ?? `HTTP ${res.httpStatus}`).slice(0, 300),
              },
            }),
          ])
          details.push({ domain: src.domain, status: nextStatus, error: res.error, latencyMs })
        } else {
          failing++
          const baseBackoff = Math.min(3600, 60 * Math.pow(2, Math.min(6, src.consecutiveFailures)))
          const backoffSec = Math.round(baseBackoff * (0.85 + Math.random() * 0.3))
          await db.$transaction([
            db.imageSource.update({
              where: { id: src.id },
              data: {
                status: 'FAILING',
                isVerified: false,
                lastCheckedAt: now,
                failureCount: { increment: 1 },
                consecutiveFailures: { increment: 1 },
                retryStatus: src.consecutiveFailures + 1 >= 8 ? 'dead_letter' : 'retrying',
                lastError: (res.error ?? 'No public images discovered').slice(0, 300),
                nextCheckAt: new Date(now.getTime() + backoffSec * 1000),
              },
            }),
            db.imageSourceCheck.create({
              data: {
                sourceId: src.id,
                domain: src.domain,
                status: 'NO_QUALIFIED_IMAGES',
                httpStatus: res.httpStatus ?? null,
                dnsOk: true,
                tlsOk: true,
                latencyMs,
                error: (res.error ?? 'No public images discovered').slice(0, 300),
              },
            }),
          ])
          details.push({ domain: src.domain, status: 'FAILING', error: res.error, latencyMs })
        }
      } catch (err) {
        failing++
        const msg = err instanceof Error ? err.message : 'Public web feed probe error'
        const backoffSec = Math.min(3600, 60 * Math.pow(2, Math.min(6, src.consecutiveFailures)))
        await db.imageSource.update({
          where: { id: src.id },
          data: {
            status: 'FAILING',
            isVerified: false,
            lastCheckedAt: now,
            failureCount: { increment: 1 },
            consecutiveFailures: { increment: 1 },
            retryStatus: 'retrying',
            lastError: msg.slice(0, 300),
            nextCheckAt: new Date(now.getTime() + backoffSec * 1000),
          },
        })
        details.push({ domain: src.domain, status: 'FAILING', error: msg })
      }
      return
    }

    try {
      const headers: Record<string, string> = {
        'user-agent':
          src.connectorType === 'api_artic'
            ? 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
            : ENGINE_UA,
        accept: 'application/json, application/xml, text/html',
      }
      if (src.connectorType === 'api_artic') {
        headers['AIC-User-Agent'] = 'MAU-ImageSearch (contact@mau.local)'
      }
      if (src.connectorType === 'api_brave' && process.env.BRAVE_SEARCH_API_KEY) {
        headers['X-Subscription-Token'] = process.env.BRAVE_SEARCH_API_KEY
      }

      const res = await fetch(src.endpointUrl, {
        method: 'GET',
        signal: AbortSignal.timeout(7_500),
        headers,
      })
      const latencyMs = Date.now() - t0

      if (res.ok) {
        active++
        await db.imageSource.update({
          where: { id: src.id },
          data: {
            status: 'ACTIVE',
            isVerified: true,
            lastCheckedAt: now,
            lastSuccessAt: now,
            consecutiveFailures: 0,
            retryStatus: 'idle',
            rateLimitStatus: 'ok',
            lastError: null,
            nextCheckAt: new Date(now.getTime() + (src.priority === 'HIGH' ? 30 * 60 * 1000 : 6 * 3600 * 1000)),
          },
        })
        details.push({ domain: src.domain, status: 'ACTIVE', latencyMs })
      } else if (res.status === 429) {
        rateLimited++
        const retryAfterSec = Math.min(3600, Math.max(60, Number(res.headers.get('retry-after')) || 300))
        await db.imageSource.update({
          where: { id: src.id },
          data: {
            status: 'RATE_LIMITED',
            lastCheckedAt: now,
            failureCount: { increment: 1 },
            consecutiveFailures: { increment: 1 },
            rateLimitErrors: { increment: 1 },
            rateLimitStatus: 'limited',
            rateLimitResetAt: new Date(now.getTime() + retryAfterSec * 1000),
            retryStatus: 'backoff',
            lastError: `HTTP 429 Rate Limited (retry after ${retryAfterSec}s)`,
            nextCheckAt: new Date(now.getTime() + retryAfterSec * 1000),
          },
        })
        details.push({ domain: src.domain, status: 'RATE_LIMITED', error: `HTTP 429`, latencyMs })
      } else if (res.status === 401 || res.status === 403) {
        const nextStatus: ImageSourceStatus = res.status === 401 ? 'AUTH_REQUIRED' : 'BLOCKED'
        if (nextStatus === 'AUTH_REQUIRED') authRequired++
        else blocked++
        await db.imageSource.update({
          where: { id: src.id },
          data: {
            status: nextStatus,
            isVerified: false,
            lastCheckedAt: now,
            failureCount: { increment: 1 },
            consecutiveFailures: { increment: 1 },
            retryStatus: 'backoff',
            lastError: `HTTP ${res.status} (${res.statusText || 'Access denied'})`,
            nextCheckAt: new Date(now.getTime() + 6 * 3600 * 1000),
          },
        })
        details.push({ domain: src.domain, status: nextStatus, error: `HTTP ${res.status}`, latencyMs })
      } else {
        failing++
        const backoffSec = Math.min(3600, 60 * Math.pow(2, Math.min(6, src.consecutiveFailures)))
        await db.imageSource.update({
          where: { id: src.id },
          data: {
            status: 'FAILING',
            isVerified: false,
            lastCheckedAt: now,
            failureCount: { increment: 1 },
            consecutiveFailures: { increment: 1 },
            retryStatus: 'retrying',
            lastError: `HTTP ${res.status} ${res.statusText}`.trim(),
            nextCheckAt: new Date(now.getTime() + backoffSec * 1000),
          },
        })
        details.push({ domain: src.domain, status: 'FAILING', error: `HTTP ${res.status}`, latencyMs })
      }
    } catch (err) {
      failing++
      const msg = err instanceof Error ? err.message : 'Network error'
      const backoffSec = Math.min(3600, 60 * Math.pow(2, Math.min(6, src.consecutiveFailures)))
      await db.imageSource.update({
        where: { id: src.id },
        data: {
          status: 'FAILING',
          isVerified: false,
          lastCheckedAt: now,
          failureCount: { increment: 1 },
          consecutiveFailures: { increment: 1 },
          retryStatus: 'retrying',
          lastError: msg.slice(0, 300),
          nextCheckAt: new Date(now.getTime() + backoffSec * 1000),
        },
      })
      details.push({ domain: src.domain, status: 'FAILING', error: msg })
    }
  }

  const AUDIT_CONCURRENCY = 12
  for (let i = 0; i < sources.length; i += AUDIT_CONCURRENCY) {
    const chunk = sources.slice(i, i + AUDIT_CONCURRENCY)
    await Promise.all(chunk.map((src) => auditSingleSource(src)))
  }

  return {
    audited: sources.length,
    active,
    failing,
    blocked,
    rateLimited,
    authRequired,
    unsupported,
    details,
  }
}

export interface TruthfulSourceMetrics {
  configuredSources: number
  activeSources: number
  indexedSources: number
  failingSources: number
  rateLimitedSources: number
  authRequiredSources: number
  blockedSources: number
  unsupportedSources: number
  catalogDomainsCount: number
  totalUniqueIndexedImages: number
  lastSuccessfulFetch: string | null
}

/**
 * Queries real PostgreSQL tables for truthful source counts — never hardcoded.
 */
export async function getTruthfulSourceMetrics(): Promise<TruthfulSourceMetrics> {
  const db = getPrisma()
  const [grouped, indexedSources, totalUniqueIndexedImages, latestSuccess, catalogDomainsCount] = await Promise.all([
    db.imageSource.groupBy({
      by: ['status'],
      _count: { _all: true },
    }),
    db.imageSource.count({ where: { uniqueImagesCount: { gt: 0 } } }),
    db.indexedImage.count(),
    db.imageSource.findFirst({
      where: { lastSuccessAt: { not: null } },
      orderBy: { lastSuccessAt: 'desc' },
      select: { lastSuccessAt: true },
    }),
    getCatalogDomainsCount(),
  ])

  const counts = new Map<ImageSourceStatus, number>()
  let configuredSources = 0
  for (const row of grouped) {
    counts.set(row.status, row._count._all)
    configuredSources += row._count._all
  }

  return {
    configuredSources,
    activeSources: counts.get('ACTIVE') ?? 0,
    indexedSources,
    failingSources: counts.get('FAILING') ?? 0,
    rateLimitedSources: counts.get('RATE_LIMITED') ?? 0,
    authRequiredSources: counts.get('AUTH_REQUIRED') ?? 0,
    blockedSources: counts.get('BLOCKED') ?? 0,
    unsupportedSources: counts.get('UNSUPPORTED') ?? 0,
    catalogDomainsCount,
    totalUniqueIndexedImages,
    lastSuccessfulFetch: latestSuccess?.lastSuccessAt?.toISOString() ?? null,
  }
}
