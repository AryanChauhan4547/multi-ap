import { NextResponse } from 'next/server'
import { hasPlatformAccess, isOwnerAccount } from '@/lib/access-control'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOriginRead } from '@/lib/http-security'
import {
  cdnResizeKey,
  GALLERY_PAGE_SIZE,
  imageFilenameStemKey,
  imageIdentity,
  imageSubjectWords,
  isAlwaysBlockedImage,
  isCleanStandalonePhoto,
  isStrictlyRecentPhoto,
  matchesResolutionFilter,
  matchesSearchedSubject,
  normalizeResolutionFilter,
  sortGallery,
  webImage,
  type ImageSort,
  type ResolutionFilter,
} from '@/lib/image-gallery'
import {
  buildCategorySiteFilter,
  IMAGE_SOURCE_REGISTRY,
  type SourceCategoryKey,
} from '@/lib/image-source-registry'
import {
  buildVerifiedActiveSiteBatchFilter,
  getVerifiedActiveDomains,
} from '@/lib/image-engine/active-domains-pool'
import { getPrisma } from '@/lib/prisma'
import {
  fetchArticConnector,
  fetchBraveImagesConnector,
  fetchFlickrPublicFeed,
  fetchPublicWebFeedConnector,
  getDynamicSearchFacet,
  type DiscoveredImage,
} from '@/lib/image-engine/connectors'
import { canonicalizeImageUrl } from '@/lib/image-engine/dedup'
import { ingestImageBatch } from '@/lib/image-engine/ingestion-worker'
import { getTruthfulSourceMetrics } from '@/lib/image-engine/source-registry'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export type FreshnessOption = 'week' | 'month' | 'year' | 'all'
export type SizeOption = ResolutionFilter
export type OrientationOption = 'all' | 'landscape' | 'portrait' | 'square'

export interface ImageSearchItem {
  id: string
  title: string
  url: string
  fullUrl: string
  thumbUrl: string
  source: string
  domain: string
  width: number
  height: number
  provider: string
  matchesSubject: boolean
  isCleanPhoto: boolean
  publishedAt?: string | null
  publishedAtVerified?: boolean
  discoveredAt?: string
  indexedAt?: string
  trendingScore?: number
  hasTrendingSignals?: boolean
  license?: string | null
  creatorName?: string | null
}

const BROWSER_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

const LOOKASIDE_RE = /^https?:\/\/lookaside\.(?:instagram\.com|fbsbx\.com)\//i

const DEEP_PHOTO_FACETS = [
  '',
  'photoshoot',
  'hd portrait',
  'wallpaper 4k',
  'aesthetic',
  'fashion look',
  'studio shoot',
  'glam',
  'candid',
  'close up',
  'outfit',
  'editorial',
  'pinterest',
  'gallery hd',
  'style',
  'lookbook',
  'ethnic look',
  'dress',
  'casual look',
  'street style',
  'evening look',
  'red carpet',
  'magazine',
  'high resolution',
  'portrait photography',
  'natural light',
  'monochrome',
  'golden hour',
  'vacation',
  'travel',
  'summer look',
  'winter style',
  'festive',
  'traditional',
  'modern',
  'minimal',
  'cinematic',
  'full hd',
  'ultra hd',
  'new photos',
] as const

const GLAMOUR_PHOTO_FACETS = [
  'glamour photoshoot hd',
  'hot photoshoot 4k',
  'editorial fashion portrait hd',
  'luxury studio photoshoot',
  'instagram lookbook hd',
  'bold outfit photoshoot',
  'beach bikini photoshoot hd',
  'evening gown red carpet hd',
  'saree glamour photoshoot hd',
  'high resolution model portrait',
  'magazine cover photoshoot hd',
  'summer glam photoshoot 4k',
  'close up beauty portrait hd',
  'street style fashion hd',
  'fitness glam photoshoot hd',
  'party dress photoshoot hd',
  'golden hour portrait 4k',
  'monochrome editorial hd',
  'designer outfit photoshoot',
  'latest glamour photos hd',
] as const

const PAGE_SIZE = GALLERY_PAGE_SIZE // 50
const MAX_TOTAL_PAGES = 500
const MAX_DYNAMIC_FACETS = 360
const CACHE_TTL_MS = 5 * 60 * 1000
const MAX_POOL_ENTRIES = 120

interface IndexedSearchPool {
  expiresAt: number
  items: ImageSearchItem[]
  keyToIndex: Map<string, number>
  activeDomains: Set<string>
  nextBatchIndex: number
  consecutiveEmptyBatches: number
  exhausted: boolean
  prefetching: Promise<void> | null
}

const globalForImageSearch = globalThis as typeof globalThis & {
  __omniImageSearchPoolCache?: Map<string, IndexedSearchPool>
}
const searchPoolCache =
  globalForImageSearch.__omniImageSearchPoolCache ??
  (globalForImageSearch.__omniImageSearchPoolCache = new Map<string, IndexedSearchPool>())

function getSearchPool(key: string): IndexedSearchPool | null {
  const hit = searchPoolCache.get(key)
  if (!hit) return null
  if (Date.now() > hit.expiresAt) {
    searchPoolCache.delete(key)
    return null
  }
  // LRU touch
  searchPoolCache.delete(key)
  searchPoolCache.set(key, hit)
  return hit
}

function createSearchPool(): IndexedSearchPool {
  return {
    expiresAt: Date.now() + CACHE_TTL_MS,
    items: [],
    keyToIndex: new Map<string, number>(),
    activeDomains: new Set<string>(),
    nextBatchIndex: 0,
    consecutiveEmptyBatches: 0,
    exhausted: false,
    prefetching: null,
  }
}

function setSearchPool(key: string, pool: IndexedSearchPool) {
  if (searchPoolCache.has(key)) {
    searchPoolCache.delete(key)
  } else if (searchPoolCache.size >= MAX_POOL_ENTRIES) {
    const oldestKey = searchPoolCache.keys().next().value
    if (oldestKey) searchPoolCache.delete(oldestKey)
  }
  pool.expiresAt = Date.now() + CACHE_TTL_MS
  searchPoolCache.set(key, pool)
}

function itemDedupKeys(item: ImageSearchItem): string[] {
  const keys: string[] = [item.id, canonicalizeImageUrl(item.fullUrl)]
  try {
    const u = new URL(item.fullUrl)
    keys.push(`path:${u.origin.toLowerCase()}${u.pathname.toLowerCase()}`)
  } catch {
    // ignore malformed URL
  }
  const cdnKey = cdnResizeKey(item.fullUrl)
  if (cdnKey) keys.push(cdnKey)
  const stemKey = imageFilenameStemKey(item.fullUrl)
  if (stemKey) keys.push(stemKey)
  const normTitle = imageSubjectWords(item.title)
  if (normTitle.length >= 16) {
    keys.push(`dt:${item.domain}::${normTitle}`)
  }
  return keys
}

function itemPixels(item: ImageSearchItem): number {
  return (item.width || 0) * (item.height || 0)
}

/**
 * Globally deduplicates incoming items against the pool (canonical URL + Pinterest/CDN
 * resize key + domain+normalizedTitle + filename/hash stem), upgrading existing entries
 * when a higher-resolution duplicate arrives, and appends sorted newly-discovered items
 * without shifting previously committed pages.
 */
function mergeIntoPool(pool: IndexedSearchPool, incoming: ImageSearchItem[], sort: ImageSort): number {
  const batchFresh: ImageSearchItem[] = []
  const batchKeyToLocalIndex = new Map<string, number>()

  for (const item of incoming) {
    const keys = itemDedupKeys(item)

    // 1. Check against already-committed pool items
    let existingPoolIdx: number | undefined
    for (const k of keys) {
      const idx = pool.keyToIndex.get(k)
      if (idx !== undefined) {
        existingPoolIdx = idx
        break
      }
    }
    if (existingPoolIdx !== undefined) {
      const existing = pool.items[existingPoolIdx]
      if (itemPixels(item) > itemPixels(existing)) {
        pool.items[existingPoolIdx] = item
        pool.activeDomains.add(item.domain)
      }
      for (const k of keys) {
        if (!pool.keyToIndex.has(k)) pool.keyToIndex.set(k, existingPoolIdx)
      }
      continue
    }

    // 2. Check against items within the same incoming batch
    let localIdx: number | undefined
    for (const k of keys) {
      const idx = batchKeyToLocalIndex.get(k)
      if (idx !== undefined) {
        localIdx = idx
        break
      }
    }
    if (localIdx !== undefined) {
      if (itemPixels(item) > itemPixels(batchFresh[localIdx])) {
        batchFresh[localIdx] = item
      }
      for (const k of keys) {
        if (!batchKeyToLocalIndex.has(k)) batchKeyToLocalIndex.set(k, localIdx)
      }
      continue
    }

    const newLocalIdx = batchFresh.length
    batchFresh.push(item)
    for (const k of keys) {
      batchKeyToLocalIndex.set(k, newLocalIdx)
    }
  }

  if (batchFresh.length === 0) return 0

  const sortedFresh = sortGallery(batchFresh, sort)
  for (const item of sortedFresh) {
    const committedIdx = pool.items.length
    pool.items.push(item)
    pool.activeDomains.add(item.domain)
    for (const k of itemDedupKeys(item)) {
      pool.keyToIndex.set(k, committedIdx)
    }
  }

  return sortedFresh.length
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
}

function buildBingQft(
  freshness: FreshnessOption,
  quality: ResolutionFilter,
  orientation: OrientationOption,
  useWallpaperBucket = true,
  relaxYearAgeFilter = false,
): string {
  const filters: string[] = []
  if (
    quality === '1080p' ||
    quality === '2k' ||
    quality === '4k' ||
    quality === '8k' ||
    quality === 'wallpaper' ||
    quality === 'original'
  ) {
    filters.push('+filterui:imagesize-wallpaper')
  } else if (quality === '720p' || quality === 'large') {
    // Bing's imagesize-large returns mostly 500-900px photos that fail 720p/1280px filtering;
    // imagesize-wallpaper yields 2-3x more >=1280x720 HD photos while keeping large on a subset
    // captures tall portrait HD photos.
    filters.push(useWallpaperBucket ? '+filterui:imagesize-wallpaper' : '+filterui:imagesize-large')
  }

  if (freshness === 'week') filters.push('+filterui:age-lt10080')
  else if (freshness === 'month') filters.push('+filterui:age-lt43200')
  else if (freshness === 'year' && !relaxYearAgeFilter) filters.push('+filterui:age-lt525600')

  if (orientation === 'landscape') filters.push('+filterui:aspect-wide')
  else if (orientation === 'portrait') filters.push('+filterui:aspect-tall')
  else if (orientation === 'square') filters.push('+filterui:aspect-square')

  return filters.join('')
}

function extractDomain(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./i, '')
  } catch {
    return 'web'
  }
}

async function fetchBingPage(
  baseQuery: string,
  effectiveQuery: string,
  first: number,
  count: number,
  freshness: FreshnessOption,
  quality: ResolutionFilter,
  orientation: OrientationOption,
  cleanOnly: boolean,
  category: SourceCategoryKey,
  allowAdult: boolean,
  signal: AbortSignal,
  useWallpaperBucket = true,
  relaxYearAgeFilter = false,
): Promise<ImageSearchItem[]> {
  try {
    const params = new URLSearchParams({
      q: effectiveQuery,
      first: String(first),
      count: String(count),
      adlt: allowAdult ? 'off' : 'moderate',
    })
    const qft = buildBingQft(freshness, quality, orientation, useWallpaperBucket, relaxYearAgeFilter)
    if (qft) params.set('qft', qft)

    const url = `https://www.bing.com/images/async?${params.toString()}`
    const response = await fetch(url, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(3_500)]),
      headers: {
        'user-agent': BROWSER_UA,
        'accept-language': 'en-US,en;q=0.9',
        accept: 'text/html,application/xhtml+xml',
      },
    })

    if (!response.ok) return []
    const html = await response.text()

    const items: ImageSearchItem[] = []
    const metadataRegex = /m="(\{[^"]+\})"/g

    for (const match of html.matchAll(metadataRegex)) {
      let parsed: Record<string, unknown>
      try {
        parsed = JSON.parse(decodeHtmlEntities(match[1])) as Record<string, unknown>
      } catch {
        continue
      }

      const fullUrl = webImage(parsed.murl)
      const thumbUrl = webImage(parsed.turl) ?? fullUrl
      const source = webImage(parsed.purl) ?? fullUrl
      if (!fullUrl || !thumbUrl || !source) continue
      if (LOOKASIDE_RE.test(fullUrl)) continue

      const rawTitle = typeof parsed.t === 'string' && parsed.t.trim() ? parsed.t.trim() : baseQuery
      const title = decodeHtmlEntities(rawTitle).replace(/\s+/g, ' ').trim()

      if (isAlwaysBlockedImage(title, fullUrl, source)) continue

      if (freshness !== 'all') {
        const recentCheck = isStrictlyRecentPhoto({
          titleNoFormatting: title,
          url: fullUrl,
          contextUrl: source,
        })
        if (!recentCheck) continue
      }

      const isCleanPhoto = isCleanStandalonePhoto(title, baseQuery, fullUrl, source)
      if (cleanOnly && category !== 'news' && !isCleanPhoto) continue

      // Bing exposes real pixel dimensions only in the result caption ("1280 x 1920")
      const caption = html.slice(match.index ?? 0, (match.index ?? 0) + 4000)
      const dims = /(\d{3,5}) x (\d{3,5})/.exec(caption)
      let width = dims ? Number(dims[1]) : Number(parsed.w) || 0
      let height = dims ? Number(dims[2]) : Number(parsed.h) || 0
      if (!width || !height) {
        const hint = /(\d{3,4})x(\d{3,4})/.exec(fullUrl)
        if (hint) {
          width = Number(hint[1])
          height = Number(hint[2])
        }
      }

      if (!matchesResolutionFilter(width, height, quality)) continue

      // Reject common mobile app UI screenshots (e.g. 720x1280 Instagram phone screenshots)
      if (width === 720 && height === 1280 && /\b(?:instagram|story|post|follow|reel)\b/i.test(title)) {
        continue
      }

      // Fast, sharp grid thumbnail: Bing CDN resizes on the fly (~20KB instead of multi-MB originals)
      const fastThumb =
        /\.mm\.bing\.net\//.test(thumbUrl) && width > 0 && height > 0
          ? `${thumbUrl}&w=720&h=${Math.max(240, Math.min(1400, Math.round((720 * height) / width)))}&c=7`
          : thumbUrl

      items.push({
        id: imageIdentity(fullUrl),
        title,
        url: fullUrl,
        fullUrl,
        thumbUrl: fastThumb,
        source,
        domain: extractDomain(source),
        width: Number.isFinite(width) && width > 0 ? width : 0,
        height: Number.isFinite(height) && height > 0 ? height : 0,
        provider: 'Web Index',
        matchesSubject: matchesSearchedSubject(title, baseQuery, source),
        isCleanPhoto,
      })
    }

    return items
  } catch {
    return []
  }
}

async function fetchWikimediaCommons(
  query: string,
  page: number,
  freshness: FreshnessOption,
  quality: ResolutionFilter,
  cleanOnly: boolean,
  signal: AbortSignal,
): Promise<ImageSearchItem[]> {
  try {
    const offset = (page - 1) * 15
    const params = new URLSearchParams({
      action: 'query',
      format: 'json',
      formatversion: '2',
      generator: 'search',
      gsrlimit: '15',
      gsrnamespace: '6',
      gsrsearch: `${query} filetype:bitmap`,
      prop: 'imageinfo',
      iiprop: 'url|mime|size',
      iiurlwidth: '800',
    })
    if (offset > 0) params.set('gsroffset', String(offset))

    const response = await fetch(`https://commons.wikimedia.org/w/api.php?${params.toString()}`, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(4_500)]),
      headers: { 'user-agent': 'OmniAI-Studio/1.0 (image search)' },
    })
    if (!response.ok) return []
    const data = (await response.json()) as {
      query?: { pages?: Array<{ title?: string; imageinfo?: Array<{ url?: string; thumburl?: string; descriptionurl?: string; mime?: string; width?: number; height?: number }> }> }
    }

    const items: ImageSearchItem[] = []
    for (const p of data.query?.pages ?? []) {
      const info = p.imageinfo?.[0]
      if (!info?.url || !info.mime || !['image/jpeg', 'image/png', 'image/webp'].includes(info.mime)) continue
      const fullUrl = webImage(info.url)
      const source = webImage(info.descriptionurl) ?? fullUrl
      if (!fullUrl || !source) continue
      const title = (p.title ?? query).replace(/^File:/i, '').replace(/\.[^.]+$/, '').replace(/_/g, ' ').trim()
      if (isAlwaysBlockedImage(title, fullUrl, source)) continue
      if (freshness !== 'all' && !isStrictlyRecentPhoto({ titleNoFormatting: title, url: fullUrl, contextUrl: source })) {
        continue
      }
      const isCleanPhoto = isCleanStandalonePhoto(title, query, fullUrl, source)
      if (cleanOnly && !isCleanPhoto) continue

      const width = Number(info.width) || 0
      const height = Number(info.height) || 0
      if (!matchesResolutionFilter(width, height, quality)) continue

      items.push({
        id: imageIdentity(fullUrl),
        title,
        url: fullUrl,
        fullUrl,
        thumbUrl: webImage(info.thumburl) ?? fullUrl,
        source,
        domain: 'commons.wikimedia.org',
        width,
        height,
        provider: 'Wikimedia Commons',
        matchesSubject: matchesSearchedSubject(title, query, source),
        isCleanPhoto,
      })
    }
    return items
  } catch {
    return []
  }
}

async function fetchOpenverse(
  query: string,
  page: number,
  freshness: FreshnessOption,
  quality: ResolutionFilter,
  cleanOnly: boolean,
  allowAdult: boolean,
  signal: AbortSignal,
): Promise<ImageSearchItem[]> {
  try {
    const params = new URLSearchParams({
      q: query,
      page: String(page),
      page_size: '20',
      mature: allowAdult ? 'true' : 'false',
      filter_dead: 'true',
    })
    const response = await fetch(`https://api.openverse.org/v1/images/?${params.toString()}`, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(4_500)]),
      headers: { accept: 'application/json' },
    })
    if (!response.ok) return []
    const data = (await response.json()) as {
      results?: Array<{ url?: string; thumbnail?: string; foreign_landing_url?: string; title?: string; width?: number; height?: number }>
    }

    const items: ImageSearchItem[] = []
    for (const r of data.results ?? []) {
      const fullUrl = webImage(r.url)
      const source = webImage(r.foreign_landing_url) ?? fullUrl
      if (!fullUrl || !source) continue
      const title = (r.title ?? query).trim()
      if (isAlwaysBlockedImage(title, fullUrl, source)) continue
      if (freshness !== 'all' && !isStrictlyRecentPhoto({ titleNoFormatting: title, url: fullUrl, contextUrl: source })) {
        continue
      }
      const isCleanPhoto = isCleanStandalonePhoto(title, query, fullUrl, source)
      if (cleanOnly && !isCleanPhoto) continue

      const width = Number(r.width) || 0
      const height = Number(r.height) || 0
      if (!matchesResolutionFilter(width, height, quality)) continue

      items.push({
        id: imageIdentity(fullUrl),
        title,
        url: fullUrl,
        fullUrl,
        thumbUrl: webImage(r.thumbnail) ?? fullUrl,
        source,
        domain: extractDomain(source),
        width,
        height,
        provider: 'Openverse',
        matchesSubject: matchesSearchedSubject(title, query, source),
        isCleanPhoto,
      })
    }
    return items
  } catch {
    return []
  }
}

async function fetchNasa(
  query: string,
  page: number,
  quality: ResolutionFilter,
  signal: AbortSignal,
): Promise<ImageSearchItem[]> {
  if (quality !== 'all') return []
  try {
    const params = new URLSearchParams({ q: query, media_type: 'image', page: String(page), page_size: '12' })
    const response = await fetch(`https://images-api.nasa.gov/search?${params.toString()}`, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(4_500)]),
      headers: { accept: 'application/json' },
    })
    if (!response.ok) return []
    const data = (await response.json()) as {
      collection?: { items?: Array<{ data?: Array<{ title?: string; nasa_id?: string }>; links?: Array<{ rel?: string; href?: string }> }> }
    }
    const items: ImageSearchItem[] = []
    for (const entry of data.collection?.items ?? []) {
      const preview = webImage(entry.links?.find((l) => l.rel === 'preview')?.href)
      const nasaId = entry.data?.[0]?.nasa_id
      if (!preview || !nasaId) continue
      const title = entry.data?.[0]?.title?.trim() || query
      const source = `https://images.nasa.gov/details/${encodeURIComponent(nasaId)}`
      items.push({
        id: imageIdentity(preview),
        title,
        url: preview,
        fullUrl: preview,
        thumbUrl: preview,
        source,
        domain: 'images.nasa.gov',
        width: 0,
        height: 0,
        provider: 'NASA',
        matchesSubject: matchesSearchedSubject(title, query, source),
        isCleanPhoto: true,
      })
    }
    return items
  } catch {
    return []
  }
}

interface BatchFetchContext {
  q: string
  mode: 'standard' | 'glamour'
  freshness: FreshnessOption
  quality: ResolutionFilter
  orientation: OrientationOption
  category: SourceCategoryKey
  cleanOnly: boolean
  targetSite: string
  allowAdult: boolean
  sort: ImageSort
}

function mapDiscoveredToSearchItem(item: DiscoveredImage, query: string): ImageSearchItem {
  return {
    id: imageIdentity(item.fullUrl),
    title: item.title,
    url: item.fullUrl,
    fullUrl: item.fullUrl,
    thumbUrl: item.thumbUrl,
    source: item.sourceUrl,
    domain: item.domain,
    width: item.width,
    height: item.height,
    provider: item.provider,
    matchesSubject: matchesSearchedSubject(item.title, query, item.sourceUrl),
    isCleanPhoto: item.isCleanPhoto,
    publishedAt: item.publishedAt?.toISOString() ?? null,
    publishedAtVerified: item.publishedAtVerified,
    trendingScore: item.engagementScore,
    hasTrendingSignals: item.engagementScore > 0,
    license: item.license ?? null,
    creatorName: item.creatorName ?? null,
  }
}

async function fetchLocalIndexedImages(ctx: BatchFetchContext): Promise<ImageSearchItem[]> {
  try {
    const db = getPrisma()
    const terms = ctx.q
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length >= 2)
      .slice(0, 4)
    if (terms.length === 0) return []

    const rows = await db.indexedImage.findMany({
      where: {
        isAdult: ctx.allowAdult ? undefined : false,
        isAiGenerated: ctx.cleanOnly ? false : undefined,
        isNewsThumbnail: ctx.cleanOnly && ctx.category !== 'news' ? false : undefined,
        ...(ctx.category !== 'all' ? { category: ctx.category } : {}),
        ...(ctx.targetSite ? { domain: { contains: ctx.targetSite, mode: 'insensitive' } } : {}),
        AND: terms.map((term) => ({
          OR: [
            { title: { contains: term, mode: 'insensitive' } },
            { creatorName: { contains: term, mode: 'insensitive' } },
            { subjectTags: { has: term } },
          ],
        })),
      },
      orderBy:
        ctx.sort === 'newest' || ctx.sort === 'recent'
          ? [{ publishedAt: 'desc' }, { discoveredAt: 'desc' }]
          : ctx.sort === 'resolution' || ctx.sort === 'dimensions'
            ? [{ width: 'desc' }, { height: 'desc' }]
            : [{ trendingScore: 'desc' }, { publishedAt: 'desc' }],
      take: 60,
    })

    if (rows.length > 0) {
      // Fire-and-forget searchHits increment for genuine trending demand signals
      const ids = rows.slice(0, 25).map((r) => r.id)
      void db.indexedImage
        .updateMany({
          where: { id: { in: ids } },
          data: { searchHits: { increment: 1 } },
        })
        .catch(() => {})
    }

    const items: ImageSearchItem[] = []
    for (const r of rows) {
      if (!matchesResolutionFilter(r.width, r.height, ctx.quality)) continue
      if (ctx.orientation === 'landscape' && r.width > 0 && r.height > 0 && r.width <= r.height) continue
      if (ctx.orientation === 'portrait' && r.width > 0 && r.height > 0 && r.height <= r.width) continue
      if (ctx.orientation === 'square' && r.width > 0 && r.height > 0 && Math.abs(r.width - r.height) / Math.max(r.width, r.height) > 0.2) continue
      items.push({
        id: imageIdentity(r.fullUrl),
        title: r.title,
        url: r.fullUrl,
        fullUrl: r.fullUrl,
        thumbUrl: r.thumbUrl,
        source: r.sourceUrl,
        domain: r.domain,
        width: r.width,
        height: r.height,
        provider: `${r.provider} (Indexed)`,
        matchesSubject: matchesSearchedSubject(r.title, ctx.q, r.sourceUrl),
        isCleanPhoto: r.isCleanPhoto,
        publishedAt: r.publishedAt?.toISOString() ?? null,
        publishedAtVerified: r.publishedAtVerified,
        discoveredAt: r.discoveredAt.toISOString(),
        indexedAt: r.indexedAt.toISOString(),
        trendingScore: r.trendingScore,
        hasTrendingSignals: r.hasTrendingSignals,
        license: r.license,
        creatorName: r.creatorName,
      })
    }
    return items
  } catch {
    return []
  }
}

function recordQueryAndPersistDiscovered(q: string, category: string, items: ImageSearchItem[]) {
  const norm = q.trim().toLowerCase().slice(0, 180)
  if (norm) {
    void getPrisma()
      .imageSearchQueryStat.upsert({
        where: { queryNormalized: norm },
        create: { queryNormalized: norm, displayQuery: q.trim().slice(0, 180), searchCount: 1, recent24hCount: 1 },
        update: { searchCount: { increment: 1 }, recent24hCount: { increment: 1 }, lastSearchedAt: new Date() },
      })
      .catch(() => {})
  }

  // Persist a bounded sample of clean, high-res discovered images into PostgreSQL index
  // without blocking search latency so Latest/Trending stay continuously enriched
  const toIndex: DiscoveredImage[] = items
    .filter(
      (it) =>
        it.isCleanPhoto &&
        it.matchesSubject &&
        matchesResolutionFilter(it.width, it.height, '720p') &&
        !it.provider.includes('(Indexed)'),
    )
    .slice(0, 18)
    .map((it) => ({
      canonicalUrl: canonicalizeImageUrl(it.fullUrl),
      fullUrl: it.fullUrl,
      thumbUrl: it.thumbUrl,
      sourceUrl: it.source,
      domain: it.domain,
      title: it.title,
      creatorName: it.creatorName ?? undefined,
      subjectTags: [norm],
      category: category === 'all' ? 'web' : category,
      provider: it.provider,
      width: it.width,
      height: it.height,
      license: it.license ?? undefined,
      publishedAt: it.publishedAt ? new Date(it.publishedAt) : null,
      publishedAtVerified: Boolean(it.publishedAtVerified),
      engagementScore: it.trendingScore ?? 0,
      sourceCredibility: 0.75,
      isCleanPhoto: it.isCleanPhoto,
      isAiGenerated: false,
      isNewsThumbnail: false,
      isAdult: false,
      matchesSubject: it.matchesSubject,
      relevanceConfidence: 0.85,
    }))

  if (toIndex.length > 0) {
    void ingestImageBatch(toIndex, { probeMissingDimensions: false }).catch(() => {})
  }
}

async function fetchAndMergeBatch(
  pool: IndexedSearchPool,
  ctx: BatchFetchContext,
  signal: AbortSignal,
  facetsPerRound = 2,
  offsets: readonly number[] = [1, 36, 71],
): Promise<number> {
  const totalFacets = ctx.mode === 'glamour' ? GLAMOUR_PHOTO_FACETS.length : MAX_DYNAMIC_FACETS
  if (pool.nextBatchIndex >= totalFacets || pool.consecutiveEmptyBatches >= 4) {
    pool.exhausted = true
    return 0
  }

  const startFacet = pool.nextBatchIndex
  const endFacet = Math.min(totalFacets, startFacet + facetsPerRound)
  pool.nextBatchIndex = endFacet

  const qualityHint =
    ctx.quality === '8k'
      ? ' 8k ultra hd'
      : ctx.quality === '4k'
        ? ' 4k uhd'
        : ctx.quality === '2k'
          ? ' 2k qhd'
          : ''

  const tasks: Promise<ImageSearchItem[]>[] = []

  // On the very first batch, pull fast local PostgreSQL indexed images first!
  if (startFacet === 0) {
    tasks.push(fetchLocalIndexedImages(ctx))
  }

  for (let facetIdx = startFacet; facetIdx < endFacet; facetIdx++) {
    const facetSuffix =
      ctx.mode === 'glamour'
        ? GLAMOUR_PHOTO_FACETS[facetIdx]
        : getDynamicSearchFacet(facetIdx)
    const facetedQuery = facetSuffix ? `${ctx.q} ${facetSuffix}` : ctx.q
    const siteFilter = ctx.targetSite ? `site:${ctx.targetSite}` : buildCategorySiteFilter(ctx.category, facetIdx)
    const effectiveQuery = siteFilter ? `${facetedQuery} ${siteFilter}` : facetedQuery
    const queryWithHint = qualityHint ? `${effectiveQuery}${qualityHint}` : effectiveQuery

    for (const first of offsets) {
      tasks.push(
        fetchBingPage(
          ctx.q,
          queryWithHint,
          first,
          35,
          ctx.freshness,
          ctx.quality,
          ctx.orientation,
          ctx.cleanOnly,
          ctx.category,
          ctx.allowAdult,
          signal,
          facetIdx % 3 !== 2,
          facetIdx >= 12,
        ),
      )
    }

    // Rotate across the 39,131+ verified ACTIVE audit domains in real time
    if (!ctx.targetSite && ctx.category === 'all' && facetIdx === startFacet) {
      const verifiedBatchFilter = buildVerifiedActiveSiteBatchFilter(facetIdx, 6)
      if (verifiedBatchFilter) {
        tasks.push(
          fetchBingPage(
            ctx.q,
            `${ctx.q} ${verifiedBatchFilter}`,
            1,
            35,
            ctx.freshness,
            ctx.quality,
            ctx.orientation,
            ctx.cleanOnly,
            ctx.category,
            ctx.allowAdult,
            signal,
            false,
            true,
          ),
        )
      }
    }
  }

  // When user filters to a specific `site:<domain>`, query that site directly via public_web_feed too
  if (ctx.targetSite && startFacet === 0) {
    tasks.push(
      fetchPublicWebFeedConnector({ domain: ctx.targetSite, limit: 25, timeoutMs: 4500, signal }).then((res) =>
        res.items
          .filter((it) => (!ctx.cleanOnly || it.isCleanPhoto) && matchesResolutionFilter(it.width, it.height, ctx.quality))
          .map((it) => mapDiscoveredToSearchItem(it, ctx.q)),
      ),
    )
  }

  // Federated multi-engine providers with tight live-search budget (1.8s) so slow APIs never stall search
  const auxSignal = AbortSignal.any([signal, AbortSignal.timeout(1_800)])
  const apiPage = Math.floor(startFacet / Math.max(1, facetsPerRound)) + 1
  if (!ctx.targetSite && apiPage <= 12 && ctx.mode === 'standard') {
    if (ctx.category === 'all' || ctx.category === 'photography' || ctx.category === 'art' || ctx.category === 'entertainment') {
      tasks.push(fetchWikimediaCommons(ctx.q, apiPage, ctx.freshness, ctx.quality, ctx.cleanOnly, auxSignal))
      tasks.push(fetchOpenverse(ctx.q, apiPage, ctx.freshness, ctx.quality, ctx.cleanOnly, ctx.allowAdult, auxSignal))
    }
    if (apiPage === 1 && (ctx.category === 'all' || ctx.category === 'photography' || ctx.category === 'entertainment')) {
      tasks.push(
        fetchFlickrPublicFeed({ tags: ctx.q, signal: auxSignal }).then((res) =>
          res.items
            .filter((it) => (!ctx.cleanOnly || it.isCleanPhoto) && matchesResolutionFilter(it.width, it.height, ctx.quality))
            .map((it) => mapDiscoveredToSearchItem(it, ctx.q)),
        ),
      )
    }
    if (apiPage <= 8 && ctx.category === 'art') {
      tasks.push(
        fetchArticConnector({ query: ctx.q, page: apiPage, limit: 15, signal: auxSignal }).then((res) =>
          res.items
            .filter((it) => matchesResolutionFilter(it.width, it.height, ctx.quality))
            .map((it) => mapDiscoveredToSearchItem(it, ctx.q)),
        ),
      )
    }
    if (apiPage <= 8 && ctx.category === 'science') {
      tasks.push(fetchNasa(ctx.q, apiPage, ctx.quality, auxSignal))
    }
    if (apiPage === 1 && process.env.BRAVE_SEARCH_API_KEY) {
      tasks.push(
        fetchBraveImagesConnector({ query: ctx.q, limit: 25, quality: ctx.quality, signal: auxSignal }).then((res) =>
          res.items
            .filter((it) => !ctx.cleanOnly || it.isCleanPhoto)
            .map((it) => mapDiscoveredToSearchItem(it, ctx.q)),
        ),
      )
    }
  }

  const slices = await Promise.all(tasks)
  const flattened = slices.flat()
  const added = mergeIntoPool(pool, flattened, ctx.sort)
  if (added === 0) {
    pool.consecutiveEmptyBatches++
  } else {
    pool.consecutiveEmptyBatches = 0
    if (startFacet === 0 && !ctx.allowAdult) {
      recordQueryAndPersistDiscovered(ctx.q, ctx.category, flattened)
    }
  }

  if (pool.nextBatchIndex >= totalFacets || pool.consecutiveEmptyBatches >= 4) {
    pool.exhausted = true
  }

  return added
}

function triggerBackgroundPrefetch(pool: IndexedSearchPool, ctx: BatchFetchContext) {
  if (pool.exhausted || pool.prefetching) return
  const bgController = new AbortController()
  pool.prefetching = fetchAndMergeBatch(pool, ctx, bgController.signal, 4, [1, 36])
    .then(() => undefined)
    .catch(() => {
      // Ignore background prefetch errors
    })
    .finally(() => {
      pool.prefetching = null
    })
}

const VALID_CATEGORIES = new Set<SourceCategoryKey>([
  'all',
  'photography',
  'entertainment',
  'news',
  'wallpapers',
  'design',
  'art',
  'science',
  'sports',
])

const VALID_SORTS = new Set<ImageSort>([
  'relevance',
  'recent',
  'newest',
  'oldest',
  'resolution',
  'dimensions',
  'trusted',
])

let cachedSourceMetrics: { expiresAt: number; data: Awaited<ReturnType<typeof getTruthfulSourceMetrics>> } | null = null

async function getCachedTruthfulSourceMetrics() {
  if (cachedSourceMetrics && Date.now() < cachedSourceMetrics.expiresAt) {
    return cachedSourceMetrics.data
  }
  try {
    const data = await getTruthfulSourceMetrics()
    cachedSourceMetrics = { expiresAt: Date.now() + 30_000, data }
    return data
  } catch {
    return null
  }
}

export async function GET(request: Request) {
  if (!isTrustedSameOriginRead(request)) {
    return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  }

  const startedAt = Date.now()
  const { searchParams } = new URL(request.url)
  const q = (searchParams.get('q') ?? '').trim().slice(0, 140)
  if (!q) {
    return NextResponse.json({ error: 'Search query is required.' }, { status: 400 })
  }

  const page = Math.max(1, Math.min(MAX_TOTAL_PAGES, Number(searchParams.get('page') ?? 1) || 1))
  const freshnessRaw = searchParams.get('freshness')
  const freshness: FreshnessOption =
    freshnessRaw === 'week' || freshnessRaw === 'month' || freshnessRaw === 'year' || freshnessRaw === 'all'
      ? freshnessRaw
      : 'year'
  const quality = normalizeResolutionFilter(searchParams.get('quality') ?? searchParams.get('size'))
  const orientationRaw = searchParams.get('orientation')
  const orientation: OrientationOption =
    orientationRaw === 'all' || orientationRaw === 'landscape' || orientationRaw === 'portrait' || orientationRaw === 'square'
      ? orientationRaw
      : 'all'
  const categoryRaw = (searchParams.get('category') ?? 'all') as SourceCategoryKey
  const category: SourceCategoryKey = VALID_CATEGORIES.has(categoryRaw) ? categoryRaw : 'all'
  const sortRaw = (searchParams.get('sort') ?? 'relevance').trim().toLowerCase() as ImageSort
  const sort: ImageSort = VALID_SORTS.has(sortRaw) ? sortRaw : 'relevance'
  const cleanOnly = searchParams.get('cleanOnly') !== '0'
  const mode = searchParams.get('mode') === 'glamour' ? 'glamour' : 'standard'
  const rawSite = (searchParams.get('site') ?? '').trim().toLowerCase().replace(/^www\./, '')
  const targetSite = /^[a-z0-9.-]+\.[a-z]{2,}$/.test(rawSite) ? rawSite : ''
  const requestedAdult = searchParams.get('safeSearch') === 'off'
  let allowAdult = false
  if (requestedAdult) {
    const user = await getCurrentUser()
    allowAdult = Boolean(
      user && hasPlatformAccess(user) && (isOwnerAccount(user) || user.role === 'ADMIN') && user.ageConsentGiven,
    )
  }

  const ctx: BatchFetchContext = {
    q,
    mode,
    freshness,
    quality,
    orientation,
    category,
    cleanOnly,
    targetSite,
    allowAdult,
    sort,
  }

  const poolKey = `v4|${q.toLowerCase()}|m=${mode}|f=${freshness}|q=${quality}|o=${orientation}|c=${category}|so=${sort}|cl=${cleanOnly ? 1 : 0}|st=${targetSite}|a=${allowAdult ? 1 : 0}`
  let pool = allowAdult ? null : getSearchPool(poolKey)
  const hadPool = Boolean(pool)
  if (!pool) {
    pool = createSearchPool()
    if (!allowAdult) setSearchPool(poolKey, pool)
  }

  try {
    const pageStart = (page - 1) * PAGE_SIZE
    const neededCount = page * PAGE_SIZE
    let servedFromCache = hadPool && pool.items.length >= neededCount
    let fetchesThisRequest = 0
    let addedThisRequest = 0

    if (pool.items.length < neededCount && !pool.exhausted) {
      if (pool.prefetching) {
        await pool.prefetching
      }
      const availablePagesBefore = Math.max(0, Math.ceil(pool.items.length / PAGE_SIZE))
      const advancingToNewPage = page > availablePagesBefore
      const fetchDeadline = startedAt + 9_000
      const baseMaxRounds = advancingToNewPage ? 3 : 2
      const hardMaxRounds = advancingToNewPage ? 12 : 3

      while (
        pool.items.length < neededCount &&
        !pool.exhausted &&
        fetchesThisRequest < hardMaxRounds &&
        (fetchesThisRequest === 0 || Date.now() < fetchDeadline)
      ) {
        // Once we've completed the standard rounds AND populated at least 20 items on
        // the requested page, stop so we return promptly with a rich page.
        if (fetchesThisRequest >= baseMaxRounds && pool.items.length >= pageStart + 20) {
          break
        }
        const needNewPage = pool.items.length <= pageStart
        const remainingDeficit = neededCount - pool.items.length
        const batchFacets =
          needNewPage && remainingDeficit > 120
            ? 8
            : needNewPage || page > 1 || remainingDeficit > 60
              ? 6
              : 3
        const batchOffsets = batchFacets >= 6 ? ([1, 36] as const) : ([1, 36, 71] as const)
        addedThisRequest += await fetchAndMergeBatch(pool, ctx, request.signal, batchFacets, batchOffsets)
        fetchesThisRequest++
      }
      servedFromCache = false
    }

    // If we actively searched fresh facets to reach a new page and found 0 new unique images,
    // mark the pool exhausted so the UI never displays a dead Next button or phantom page.
    if (fetchesThisRequest > 0 && addedThisRequest === 0 && pool.items.length <= pageStart) {
      pool.exhausted = true
    }

    const totalAvailable = pool.items.length
    const availablePages = Math.max(1, Math.ceil(totalAvailable / PAGE_SIZE))
    // Never return an empty phantom page when a direct page jump outruns the per-request fetch deadline:
    // clamp to the last populated page while keeping hasMore=true only if more facets remain.
    const effectivePage = totalAvailable > 0 ? Math.min(page, availablePages) : 1
    const start = (effectivePage - 1) * PAGE_SIZE
    const images = pool.items.slice(start, start + PAGE_SIZE)
    const hasMore = (!pool.exhausted || totalAvailable > effectivePage * PAGE_SIZE) && effectivePage < MAX_TOTAL_PAGES
    const totalPages = pool.exhausted
      ? availablePages
      : Math.min(
          MAX_TOTAL_PAGES,
          Math.max(availablePages, hasMore ? availablePages + 1 : availablePages),
        )

    // Non-blocking background prefetch when pool is near the end so Page 2+ responds in <10ms
    if (!allowAdult && !pool.exhausted && totalAvailable < (effectivePage + 2) * PAGE_SIZE) {
      triggerBackgroundPrefetch(pool, ctx)
    }

    const sourceMetrics = await getCachedTruthfulSourceMetrics()
    const elapsedMs = Date.now() - startedAt
    const payload = {
      images,
      page: effectivePage,
      requestedPage: page,
      pageSize: PAGE_SIZE,
      totalAvailable,
      totalPages,
      maxPages: MAX_TOTAL_PAGES,
      hasMore,
      elapsedMs,
      cached: servedFromCache,
      query: q,
      category,
      sort,
      quality,
      adultModeActive: allowAdult,
      totalConfiguredSites: sourceMetrics?.configuredSources ?? IMAGE_SOURCE_REGISTRY.length,
      verifiedActivePoolCount: getVerifiedActiveDomains().length,
      activeDomainsCount: pool.activeDomains.size,
      sourceMetrics,
    }

    return NextResponse.json(payload, {
      headers: { 'Cache-Control': allowAdult ? 'private, no-store' : 'private, max-age=120' },
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Image search failed.'
    return NextResponse.json({ error: message }, { status: 502 })
  }
}
