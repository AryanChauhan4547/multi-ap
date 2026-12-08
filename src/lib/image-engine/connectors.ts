import {
  imageIdentity,
  isAlwaysBlockedImage,
  isCleanStandalonePhoto,
  isTrustedPhotoDomain,
  matchesResolutionFilter,
  matchesSearchedSubject,
  webImage,
  type ResolutionFilter,
} from '../image-gallery.ts'
import { canonicalizeImageUrl } from './dedup.ts'

export interface DiscoveredImage {
  canonicalUrl: string
  fullUrl: string
  thumbUrl: string
  sourceUrl: string
  domain: string
  title: string
  description?: string
  creatorName?: string
  subjectTags: string[]
  category: string
  provider: string
  width: number
  height: number
  mimeType?: string
  license?: string
  publishedAt: Date | null
  publishedAtVerified: boolean
  engagementScore: number
  sourceCredibility: number
  isCleanPhoto: boolean
  isAiGenerated: boolean
  isNewsThumbnail: boolean
  isAdult: boolean
  matchesSubject: boolean
  relevanceConfidence: number
}

export interface ConnectorFetchResult {
  items: DiscoveredImage[]
  rateLimited?: boolean
  retryAfterSec?: number
  error?: string
  httpStatus?: number
  checkpoint?: Record<string, unknown>
  discoveryMethod?: 'api' | 'rss' | 'html' | 'bing_site_index'
  discoveredFeedUrl?: string
}

const ENGINE_UA = 'MAU-ImageSearch/2.0 (+https://mau.local/bot; public-image-indexing)'
const BROWSER_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

const AI_DETECT_RE =
  /\b(?:ai[- ]?generated|midjourney|dall[- ]?e|stable\s*diffusion|ai\s+art|ai\s+photo|ai\s+image|lexica\.art|civitai|prompthero|nightcafe|playgroundai|deepai|comfyui|flux\.?1|made\s+with\s+ai)\b/i

const NEWS_DETECT_RE =
  /\b(?:breaking\s+news|latest\s+news|bollywood\s+news|news18|ndtv|timesofindia|hindustantimes|indiatoday|republicworld|zeenews|abplive|aajtak|dnaindia|indianexpress|press\s+conference|box\s+office|dating\s+rumou?rs|plastic\s+surgery|trolled|netizens|reacts\s+to)\b/i

function extractDomain(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./i, '').toLowerCase()
  } catch {
    return 'web'
  }
}

export function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_, code: string) => {
      const n = Number(code)
      return Number.isFinite(n) && n > 0 && n < 0x10ffff ? String.fromCodePoint(n) : ''
    })
}

export function parseSafeDate(raw: unknown): Date | null {
  if (raw instanceof Date) return Number.isFinite(raw.getTime()) ? raw : null
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const ms = raw < 1e12 ? raw * 1000 : raw
    const d = new Date(ms)
    if (Number.isFinite(d.getTime()) && d.getUTCFullYear() >= 1990 && d.getTime() <= Date.now() + 86_400_000) {
      return d
    }
    return null
  }
  if (typeof raw !== 'string' || !raw.trim()) return null
  const d = new Date(raw.trim())
  if (Number.isFinite(d.getTime()) && d.getUTCFullYear() >= 1990 && d.getTime() <= Date.now() + 86_400_000) {
    return d
  }
  return null
}

function classifyImageMeta(title: string, fullUrl: string, sourceUrl: string, query?: string) {
  const haystack = `${title} ${fullUrl} ${sourceUrl}`
  const isAiGenerated = AI_DETECT_RE.test(haystack)
  const isNewsThumbnail = NEWS_DETECT_RE.test(haystack)
  const blocked = isAlwaysBlockedImage(title, fullUrl, sourceUrl)
  const matchesSubject = query ? matchesSearchedSubject(title, query, sourceUrl) : true
  const isCleanPhoto = query
    ? !blocked && !isAiGenerated && isCleanStandalonePhoto(title, query, fullUrl, sourceUrl)
    : !blocked && !isAiGenerated && !isNewsThumbnail
  const domain = extractDomain(sourceUrl || fullUrl)
  const sourceCredibility = isTrustedPhotoDomain(domain) ? 0.9 : 0.6
  const relevanceConfidence = query
    ? (matchesSubject ? 0.6 : 0.15) + (isCleanPhoto ? 0.3 : 0) + (sourceCredibility >= 0.9 ? 0.1 : 0)
    : isCleanPhoto
      ? 0.85
      : 0.35

  return {
    domain,
    isAiGenerated,
    isNewsThumbnail,
    blocked,
    matchesSubject,
    isCleanPhoto,
    sourceCredibility,
    relevanceConfidence: Number(Math.min(1, relevanceConfidence).toFixed(2)),
  }
}

// ---------------------------------------------------------------------------
// 1. Wikimedia Commons API (Search + Recent Uploads)
// ---------------------------------------------------------------------------
export async function fetchWikimediaConnector(options: {
  query?: string
  page?: number
  limit?: number
  mode?: 'search' | 'recent'
  quality?: ResolutionFilter
  signal?: AbortSignal
}): Promise<ConnectorFetchResult> {
  const { query = '', page = 1, limit = 25, mode = query ? 'search' : 'recent', quality = 'all', signal } = options
  try {
    const params = new URLSearchParams({
      action: 'query',
      format: 'json',
      formatversion: '2',
      prop: 'imageinfo',
      iiprop: 'url|mime|size|timestamp|extmetadata',
      iiurlwidth: '800',
    })

    if (mode === 'recent' || !query.trim()) {
      params.set('generator', 'allimages')
      params.set('gaisort', 'timestamp')
      params.set('gaidir', 'descending')
      params.set('gailimit', String(Math.min(50, limit)))
    } else {
      const offset = (Math.max(1, page) - 1) * limit
      params.set('generator', 'search')
      params.set('gsrnamespace', '6')
      params.set('gsrlimit', String(Math.min(50, limit)))
      params.set('gsrsearch', `${query} filetype:bitmap`)
      if (offset > 0) params.set('gsroffset', String(offset))
    }

    const res = await fetch(`https://commons.wikimedia.org/w/api.php?${params.toString()}`, {
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(7_000)]) : AbortSignal.timeout(7_000),
      headers: { 'user-agent': ENGINE_UA, accept: 'application/json' },
    })

    if (res.status === 429) return { items: [], rateLimited: true, httpStatus: 429, error: 'Wikimedia rate limited (429)' }
    if (!res.ok) return { items: [], httpStatus: res.status, error: `Wikimedia HTTP ${res.status}` }

    const data = (await res.json()) as {
      query?: {
        pages?: Array<{
          title?: string
          imageinfo?: Array<{
            url?: string
            thumburl?: string
            descriptionurl?: string
            mime?: string
            width?: number
            height?: number
            timestamp?: string
            extmetadata?: {
              LicenseShortName?: { value?: string }
              Artist?: { value?: string }
              ImageDescription?: { value?: string }
              DateTimeOriginal?: { value?: string }
            }
          }>
        }>
      }
    }

    const items: DiscoveredImage[] = []
    for (const p of data.query?.pages ?? []) {
      const info = p.imageinfo?.[0]
      if (!info?.url || !info.mime || !['image/jpeg', 'image/png', 'image/webp'].includes(info.mime)) continue
      const fullUrl = webImage(info.url)
      const sourceUrl = webImage(info.descriptionurl) ?? fullUrl
      if (!fullUrl || !sourceUrl) continue

      const width = Number(info.width) || 0
      const height = Number(info.height) || 0
      if (!matchesResolutionFilter(width, height, quality)) continue

      const title = (p.title ?? query ?? 'Wikimedia Image')
        .replace(/^File:/i, '')
        .replace(/\.[^.]+$/, '')
        .replace(/_/g, ' ')
        .trim()

      const meta = classifyImageMeta(title, fullUrl, sourceUrl, query || undefined)
      if (meta.blocked) continue

      // Prefer original capture/publication timestamp; fall back to Wikimedia upload timestamp
      const origDate = parseSafeDate(info.extmetadata?.DateTimeOriginal?.value)
      const uploadDate = parseSafeDate(info.timestamp)
      const publishedAt = origDate ?? uploadDate

      const license = info.extmetadata?.LicenseShortName?.value?.replace(/<[^>]+>/g, '').trim()
      const creatorName = info.extmetadata?.Artist?.value?.replace(/<[^>]+>/g, '').trim().slice(0, 180)
      const description = info.extmetadata?.ImageDescription?.value?.replace(/<[^>]+>/g, '').trim().slice(0, 500)

      items.push({
        canonicalUrl: canonicalizeImageUrl(fullUrl),
        fullUrl,
        thumbUrl: webImage(info.thumburl) ?? fullUrl,
        sourceUrl,
        domain: 'commons.wikimedia.org',
        title,
        description: description || undefined,
        creatorName: creatorName || undefined,
        subjectTags: query ? [query.toLowerCase()] : ['wikimedia', 'photography'],
        category: 'photography',
        provider: 'Wikimedia Commons',
        width,
        height,
        mimeType: info.mime,
        license: license || 'CC / Public Domain',
        publishedAt,
        publishedAtVerified: Boolean(publishedAt),
        engagementScore: 0,
        sourceCredibility: 0.95,
        isCleanPhoto: meta.isCleanPhoto,
        isAiGenerated: meta.isAiGenerated,
        isNewsThumbnail: meta.isNewsThumbnail,
        isAdult: false,
        matchesSubject: meta.matchesSubject,
        relevanceConfidence: meta.relevanceConfidence,
      })
    }

    return { items, httpStatus: res.status }
  } catch (err) {
    return { items: [], error: err instanceof Error ? err.message : 'Wikimedia fetch failed' }
  }
}

// ---------------------------------------------------------------------------
// 2. Openverse Official API
// ---------------------------------------------------------------------------
export async function fetchOpenverseConnector(options: {
  query: string
  page?: number
  limit?: number
  quality?: ResolutionFilter
  allowAdult?: boolean
  signal?: AbortSignal
}): Promise<ConnectorFetchResult> {
  const { query, page = 1, limit = 20, quality = 'all', allowAdult = false, signal } = options
  try {
    const params = new URLSearchParams({
      q: query,
      page: String(Math.max(1, page)),
      page_size: String(Math.min(50, limit)),
      mature: allowAdult ? 'true' : 'false',
      filter_dead: 'true',
    })
    const res = await fetch(`https://api.openverse.org/v1/images/?${params.toString()}`, {
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(7_000)]) : AbortSignal.timeout(7_000),
      headers: { 'user-agent': ENGINE_UA, accept: 'application/json' },
    })

    if (res.status === 429) return { items: [], rateLimited: true, httpStatus: 429, error: 'Openverse rate limited (429)' }
    if (!res.ok) return { items: [], httpStatus: res.status, error: `Openverse HTTP ${res.status}` }

    const data = (await res.json()) as {
      results?: Array<{
        url?: string
        thumbnail?: string
        foreign_landing_url?: string
        title?: string
        creator?: string
        license?: string
        width?: number
        height?: number
        tags?: Array<{ name?: string }>
        indexed_on?: string
      }>
    }

    const items: DiscoveredImage[] = []
    for (const r of data.results ?? []) {
      const fullUrl = webImage(r.url)
      const sourceUrl = webImage(r.foreign_landing_url) ?? fullUrl
      if (!fullUrl || !sourceUrl) continue
      const width = Number(r.width) || 0
      const height = Number(r.height) || 0
      if (!matchesResolutionFilter(width, height, quality)) continue

      const title = (r.title ?? query).trim()
      const meta = classifyImageMeta(title, fullUrl, sourceUrl, query)
      if (meta.blocked) continue

      // Openverse indexed_on is when Openverse indexed it, NOT necessarily original publish date
      // so we keep publishedAt null unless genuinely known.
      items.push({
        canonicalUrl: canonicalizeImageUrl(fullUrl),
        fullUrl,
        thumbUrl: webImage(r.thumbnail) ?? fullUrl,
        sourceUrl,
        domain: meta.domain,
        title,
        creatorName: r.creator?.trim().slice(0, 180) || undefined,
        subjectTags: [
          query.toLowerCase(),
          ...(r.tags ?? []).map((t) => t.name?.toLowerCase() ?? '').filter(Boolean).slice(0, 8),
        ],
        category: 'photography',
        provider: 'Openverse',
        width,
        height,
        license: r.license?.toUpperCase() || undefined,
        publishedAt: null,
        publishedAtVerified: false,
        engagementScore: 0,
        sourceCredibility: 0.9,
        isCleanPhoto: meta.isCleanPhoto,
        isAiGenerated: meta.isAiGenerated,
        isNewsThumbnail: meta.isNewsThumbnail,
        isAdult: false,
        matchesSubject: meta.matchesSubject,
        relevanceConfidence: meta.relevanceConfidence,
      })
    }

    return { items, httpStatus: res.status }
  } catch (err) {
    return { items: [], error: err instanceof Error ? err.message : 'Openverse fetch failed' }
  }
}

// ---------------------------------------------------------------------------
// 3. NASA Images API + NASA Image of the Day RSS Feed
// ---------------------------------------------------------------------------
export async function fetchNasaConnector(options: {
  query?: string
  page?: number
  limit?: number
  signal?: AbortSignal
}): Promise<ConnectorFetchResult> {
  const { query = 'nebula', page = 1, limit = 20, signal } = options
  try {
    const params = new URLSearchParams({
      q: query,
      media_type: 'image',
      page: String(Math.max(1, page)),
      page_size: String(Math.min(50, limit)),
    })
    const res = await fetch(`https://images-api.nasa.gov/search?${params.toString()}`, {
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(7_000)]) : AbortSignal.timeout(7_000),
      headers: { 'user-agent': ENGINE_UA, accept: 'application/json' },
    })

    if (res.status === 429) return { items: [], rateLimited: true, httpStatus: 429, error: 'NASA API rate limited' }
    if (!res.ok) return { items: [], httpStatus: res.status, error: `NASA HTTP ${res.status}` }

    const data = (await res.json()) as {
      collection?: {
        items?: Array<{
          data?: Array<{ title?: string; nasa_id?: string; description?: string; date_created?: string; keywords?: string[] }>
          links?: Array<{ rel?: string; href?: string; width?: number; height?: number }>
        }>
      }
    }

    const items: DiscoveredImage[] = []
    for (const entry of data.collection?.items ?? []) {
      const previewLink = entry.links?.find((l) => l.rel === 'preview')
      const preview = webImage(previewLink?.href)
      const d = entry.data?.[0]
      if (!preview || !d?.nasa_id) continue
      const title = d.title?.trim() || query
      const sourceUrl = `https://images.nasa.gov/details/${encodeURIComponent(d.nasa_id)}`
      const publishedAt = parseSafeDate(d.date_created)
      const meta = classifyImageMeta(title, preview, sourceUrl, query)

      items.push({
        canonicalUrl: canonicalizeImageUrl(preview),
        fullUrl: preview,
        thumbUrl: preview,
        sourceUrl,
        domain: 'images.nasa.gov',
        title,
        description: d.description?.slice(0, 500),
        subjectTags: (d.keywords ?? [query]).map((k) => k.toLowerCase()).slice(0, 8),
        category: 'science',
        provider: 'NASA',
        width: Number(previewLink?.width) || 0,
        height: Number(previewLink?.height) || 0,
        license: 'Public Domain (NASA)',
        publishedAt,
        publishedAtVerified: Boolean(publishedAt),
        engagementScore: 0,
        sourceCredibility: 0.98,
        isCleanPhoto: true,
        isAiGenerated: false,
        isNewsThumbnail: false,
        isAdult: false,
        matchesSubject: meta.matchesSubject,
        relevanceConfidence: meta.relevanceConfidence,
      })
    }

    return { items, httpStatus: res.status }
  } catch (err) {
    return { items: [], error: err instanceof Error ? err.message : 'NASA fetch failed' }
  }
}

// ---------------------------------------------------------------------------
// 4. Flickr Official Public Photos Feed (JSON/Atom, real published timestamps)
// ---------------------------------------------------------------------------
export async function fetchFlickrPublicFeed(options: {
  tags?: string
  signal?: AbortSignal
}): Promise<ConnectorFetchResult> {
  const { tags = '', signal } = options
  try {
    const params = new URLSearchParams({
      format: 'json',
      nojsoncallback: '1',
    })
    if (tags.trim()) params.set('tags', tags.trim())
    const res = await fetch(`https://www.flickr.com/services/feeds/photos_public.gne?${params.toString()}`, {
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(7_000)]) : AbortSignal.timeout(7_000),
      headers: { 'user-agent': ENGINE_UA, accept: 'application/json' },
    })

    if (res.status === 429) return { items: [], rateLimited: true, httpStatus: 429, error: 'Flickr feed rate limited' }
    if (!res.ok) return { items: [], httpStatus: res.status, error: `Flickr HTTP ${res.status}` }

    const rawText = await res.text()
    // Flickr occasionally emits unescaped single quotes in JSONP-derived JSON
    const data = JSON.parse(rawText.replace(/\\'/g, "'")) as {
      items?: Array<{
        title?: string
        link?: string
        media?: { m?: string }
        date_taken?: string
        published?: string
        author?: string
        tags?: string
      }>
    }

    const items: DiscoveredImage[] = []
    for (const entry of data.items ?? []) {
      const mUrl = webImage(entry.media?.m)
      const sourceUrl = webImage(entry.link) ?? mUrl
      if (!mUrl || !sourceUrl) continue

      // Flickr _m.jpg (240px) -> _b.jpg (1024px+) large version
      const largeUrl = mUrl.replace(/_m\.([a-z0-9]+)$/i, '_b.$1')
      const title = (entry.title?.trim() || tags || 'Flickr Public Photo').slice(0, 400)
      const meta = classifyImageMeta(title, largeUrl, sourceUrl, tags || undefined)
      if (meta.blocked) continue

      const publishedAt = parseSafeDate(entry.published) ?? parseSafeDate(entry.date_taken)
      const authorMatch = /\("([^"]+)"\)/.exec(entry.author ?? '')
      const creatorName = authorMatch ? authorMatch[1] : entry.author?.slice(0, 120)

      items.push({
        canonicalUrl: canonicalizeImageUrl(largeUrl),
        fullUrl: largeUrl,
        thumbUrl: mUrl,
        sourceUrl,
        domain: 'flickr.com',
        title,
        creatorName: creatorName || undefined,
        subjectTags: (entry.tags ?? '')
          .split(/\s+/)
          .map((t) => t.toLowerCase())
          .filter(Boolean)
          .slice(0, 10),
        category: 'photography',
        provider: 'Flickr Public Feed',
        width: 0,
        height: 0,
        publishedAt,
        publishedAtVerified: Boolean(publishedAt),
        engagementScore: 0,
        sourceCredibility: 0.9,
        isCleanPhoto: meta.isCleanPhoto,
        isAiGenerated: meta.isAiGenerated,
        isNewsThumbnail: meta.isNewsThumbnail,
        isAdult: false,
        matchesSubject: meta.matchesSubject,
        relevanceConfidence: meta.relevanceConfidence,
      })
    }

    return { items, httpStatus: res.status }
  } catch (err) {
    return { items: [], error: err instanceof Error ? err.message : 'Flickr public feed failed' }
  }
}

// ---------------------------------------------------------------------------
// 5. Reddit Public JSON API (genuine created_utc + genuine upvote engagement!)
// ---------------------------------------------------------------------------
export async function fetchRedditPublicImages(options: {
  subreddit?: string
  query?: string
  sort?: 'hot' | 'new' | 'top' | 'relevance'
  limit?: number
  quality?: ResolutionFilter
  signal?: AbortSignal
}): Promise<ConnectorFetchResult> {
  const { subreddit = 'EarthPorn', query, sort = 'hot', limit = 25, quality = 'all', signal } = options
  try {
    const endpoint = query
      ? `https://www.reddit.com/search.json?${new URLSearchParams({
          q: query,
          sort: sort === 'new' ? 'new' : 'relevance',
          limit: String(Math.min(50, limit)),
          raw_json: '1',
        }).toString()}`
      : `https://www.reddit.com/r/${encodeURIComponent(subreddit)}/${sort}.json?${new URLSearchParams({
          limit: String(Math.min(50, limit)),
          raw_json: '1',
        }).toString()}`

    const res = await fetch(endpoint, {
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(7_000)]) : AbortSignal.timeout(7_000),
      headers: { 'user-agent': ENGINE_UA, accept: 'application/json' },
    })

    if (res.status === 429) return { items: [], rateLimited: true, httpStatus: 429, error: 'Reddit rate limited (429)' }
    if (!res.ok) return { items: [], httpStatus: res.status, error: `Reddit HTTP ${res.status}` }

    const data = (await res.json()) as {
      data?: {
        children?: Array<{
          data?: {
            title?: string
            url?: string
            url_overridden_by_dest?: string
            permalink?: string
            subreddit?: string
            author?: string
            score?: number
            ups?: number
            num_comments?: number
            created_utc?: number
            over_18?: boolean
            is_video?: boolean
            post_hint?: string
            preview?: {
              images?: Array<{
                source?: { url?: string; width?: number; height?: number }
                resolutions?: Array<{ url?: string; width?: number; height?: number }>
              }>
            }
          }
        }>
      }
    }

    const items: DiscoveredImage[] = []
    for (const child of data.data?.children ?? []) {
      const p = child.data
      if (!p || p.over_18 || p.is_video) continue
      const candidateUrl = webImage(p.url_overridden_by_dest) ?? webImage(p.url)
      const previewSource = p.preview?.images?.[0]?.source
      const isDirectImage = Boolean(candidateUrl && /\.(?:jpe?g|png|webp)(?:\?|$)/i.test(candidateUrl))
      const fullUrl = isDirectImage ? candidateUrl : webImage(previewSource?.url)
      if (!fullUrl) continue

      const width = Number(previewSource?.width) || 0
      const height = Number(previewSource?.height) || 0
      if (!matchesResolutionFilter(width, height, quality)) continue

      const resolutions = p.preview?.images?.[0]?.resolutions ?? []
      const mediumThumb = resolutions.find((r) => (r.width ?? 0) >= 600) ?? resolutions[resolutions.length - 1]
      const thumbUrl = webImage(mediumThumb?.url) ?? fullUrl
      const sourceUrl = p.permalink ? `https://www.reddit.com${p.permalink}` : fullUrl
      const title = (p.title ?? query ?? subreddit).trim().slice(0, 450)
      const meta = classifyImageMeta(title, fullUrl, sourceUrl, query)
      if (meta.blocked) continue

      const publishedAt = parseSafeDate(p.created_utc)
      const ups = Math.max(0, Number(p.score ?? p.ups) || 0)
      const comments = Math.max(0, Number(p.num_comments) || 0)
      // Real engagement signal derived directly from Reddit score & comments
      const engagementScore = Number((Math.log10(ups + 1) * 25 + Math.log10(comments + 1) * 10).toFixed(2))

      items.push({
        canonicalUrl: canonicalizeImageUrl(fullUrl),
        fullUrl,
        thumbUrl,
        sourceUrl,
        domain: extractDomain(fullUrl),
        title,
        creatorName: p.author && p.author !== '[deleted]' ? `u/${p.author}` : undefined,
        subjectTags: [p.subreddit?.toLowerCase() ?? subreddit.toLowerCase(), ...(query ? [query.toLowerCase()] : [])],
        category: /wallpaper/i.test(p.subreddit ?? subreddit)
          ? 'wallpapers'
          : /space/i.test(p.subreddit ?? subreddit)
            ? 'science'
            : /arch/i.test(p.subreddit ?? subreddit)
              ? 'design'
              : 'photography',
        provider: `Reddit r/${p.subreddit ?? subreddit}`,
        width,
        height,
        publishedAt,
        publishedAtVerified: Boolean(publishedAt),
        engagementScore,
        sourceCredibility: 0.8,
        isCleanPhoto: meta.isCleanPhoto,
        isAiGenerated: meta.isAiGenerated,
        isNewsThumbnail: meta.isNewsThumbnail,
        isAdult: false,
        matchesSubject: meta.matchesSubject,
        relevanceConfidence: meta.relevanceConfidence,
      })
    }

    return { items, httpStatus: res.status }
  } catch (err) {
    return { items: [], error: err instanceof Error ? err.message : 'Reddit fetch failed' }
  }
}

// ---------------------------------------------------------------------------
// 6. Art Institute of Chicago Official IIIF API
// ---------------------------------------------------------------------------
export async function fetchArticConnector(options: {
  query?: string
  page?: number
  limit?: number
  signal?: AbortSignal
}): Promise<ConnectorFetchResult> {
  const { query = 'landscape', page = 1, limit = 15, signal } = options
  try {
    const params = new URLSearchParams({
      q: query,
      page: String(Math.max(1, page)),
      limit: String(Math.min(30, limit)),
      fields: 'id,title,image_id,artist_title,date_display,thumbnail,timestamp',
    })
    const res = await fetch(`https://api.artic.edu/api/v1/artworks/search?${params.toString()}`, {
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(7_000)]) : AbortSignal.timeout(7_000),
      headers: {
        'AIC-User-Agent': 'MAU-ImageSearch (contact@mau.local)',
        'user-agent': BROWSER_UA,
        accept: 'application/json',
      },
    })
    if (res.status === 429) return { items: [], rateLimited: true, httpStatus: 429, error: 'ARTIC rate limited' }
    if (!res.ok) return { items: [], httpStatus: res.status, error: `ARTIC HTTP ${res.status}` }

    const data = (await res.json()) as {
      config?: { iiif_url?: string }
      data?: Array<{
        id?: number
        title?: string
        image_id?: string
        artist_title?: string
        thumbnail?: { width?: number; height?: number }
      }>
    }
    const iiif = data.config?.iiif_url || 'https://www.artic.edu/iiif/2'
    const items: DiscoveredImage[] = []
    for (const art of data.data ?? []) {
      if (!art.image_id || !art.id) continue
      const fullUrl = `${iiif}/${art.image_id}/full/1686,/0/default.jpg`
      const thumbUrl = `${iiif}/${art.image_id}/full/600,/0/default.jpg`
      const sourceUrl = `https://www.artic.edu/artworks/${art.id}`
      const title = (art.title ?? query).trim()
      const meta = classifyImageMeta(title, fullUrl, sourceUrl, query)

      const rawW = Number(art.thumbnail?.width) || 0
      const rawH = Number(art.thumbnail?.height) || 0
      const width = rawW > 0 ? Math.min(rawW, 1686) : 1686
      const height = rawW > 0 && rawH > 0 ? Math.round((rawH / rawW) * width) : 1200

      items.push({
        canonicalUrl: canonicalizeImageUrl(fullUrl),
        fullUrl,
        thumbUrl,
        sourceUrl,
        domain: 'artic.edu',
        title,
        creatorName: art.artist_title?.trim() || undefined,
        subjectTags: [query.toLowerCase(), 'museum', 'art'],
        category: 'art',
        provider: 'Art Institute of Chicago',
        width,
        height,
        license: 'CC0 Public Domain',
        publishedAt: null,
        publishedAtVerified: false,
        engagementScore: 0,
        sourceCredibility: 0.96,
        isCleanPhoto: true,
        isAiGenerated: false,
        isNewsThumbnail: false,
        isAdult: false,
        matchesSubject: meta.matchesSubject,
        relevanceConfidence: meta.relevanceConfidence,
      })
    }
    return { items, httpStatus: res.status }
  } catch (err) {
    return { items: [], error: err instanceof Error ? err.message : 'ARTIC fetch failed' }
  }
}

// ---------------------------------------------------------------------------
// 7. Generic RSS / Atom Image Feed Parser (e.g., NASA IOTD, Wikimedia POTD, etc.)
// ---------------------------------------------------------------------------
export async function fetchRssImageFeed(options: {
  feedUrl: string
  providerName: string
  category?: string
  sinceDate?: Date | null
  signal?: AbortSignal
}): Promise<ConnectorFetchResult> {
  const { feedUrl, providerName, category = 'photography', sinceDate, signal } = options
  try {
    const res = await fetch(feedUrl, {
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(8_000)]) : AbortSignal.timeout(8_000),
      headers: {
        'user-agent': ENGINE_UA,
        accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9',
      },
    })
    if (res.status === 429) return { items: [], rateLimited: true, httpStatus: 429, error: `${providerName} rate limited` }
    if (!res.ok) return { items: [], httpStatus: res.status, error: `${providerName} HTTP ${res.status}` }

    const xml = await res.text()
    const blocks = [...xml.matchAll(/<(?:item|entry)\b[^>]*>([\s\S]*?)<\/(?:item|entry)>/gi)].map((m) => m[1])
    const items: DiscoveredImage[] = []
    let latestDate: Date | null = null

    for (const block of blocks.slice(0, 40)) {
      const rawTitle = /<title[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i.exec(block)?.[1] ?? ''
      const title = decodeHtmlEntities(rawTitle.replace(/<[^>]+>/g, '').trim()).slice(0, 400)
      const rawLink =
        /<link[^>]*href="([^"]+)"/i.exec(block)?.[1] ??
        /<link[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/link>/i.exec(block)?.[1] ??
        ''
      const rawDate =
        /<(?:pubDate|published|updated|dc:date)[^>]*>([\s\S]*?)<\/(?:pubDate|published|updated|dc:date)>/i.exec(block)?.[1] ??
        ''
      const publishedAt = parseSafeDate(rawDate)

      if (publishedAt && (!latestDate || publishedAt > latestDate)) {
        latestDate = publishedAt
      }
      if (sinceDate && publishedAt && publishedAt <= sinceDate) continue

      const enclosureUrl =
        /<(?:enclosure|media:content|media:thumbnail)\b[^>]*\burl="([^"]+)"[^>]*>/i.exec(block)?.[1] ??
        /<img\b[^>]*\bsrc="([^"]+)"/i.exec(decodeHtmlEntities(block))?.[1]

      const fullUrl = webImage(enclosureUrl ? decodeHtmlEntities(enclosureUrl) : undefined)
      if (!fullUrl) continue
      const sourceUrl = webImage(rawLink.trim()) ?? fullUrl
      const meta = classifyImageMeta(title || providerName, fullUrl, sourceUrl)
      if (meta.blocked) continue

      const widthAttr = /\bwidth="(\d{2,5})"/i.exec(block)
      const heightAttr = /\bheight="(\d{2,5})"/i.exec(block)

      items.push({
        canonicalUrl: canonicalizeImageUrl(fullUrl),
        fullUrl,
        thumbUrl: fullUrl,
        sourceUrl,
        domain: meta.domain,
        title: title || providerName,
        subjectTags: [category, providerName.toLowerCase()],
        category,
        provider: providerName,
        width: widthAttr ? Number(widthAttr[1]) : 0,
        height: heightAttr ? Number(heightAttr[1]) : 0,
        publishedAt,
        publishedAtVerified: Boolean(publishedAt),
        engagementScore: 0,
        sourceCredibility: meta.sourceCredibility,
        isCleanPhoto: meta.isCleanPhoto,
        isAiGenerated: meta.isAiGenerated,
        isNewsThumbnail: meta.isNewsThumbnail,
        isAdult: false,
        matchesSubject: true,
        relevanceConfidence: meta.relevanceConfidence,
      })
    }

    return {
      items,
      httpStatus: res.status,
      checkpoint: latestDate ? { lastPublishedIso: latestDate.toISOString() } : undefined,
    }
  } catch (err) {
    return { items: [], error: err instanceof Error ? err.message : 'RSS feed fetch failed' }
  }
}

// ---------------------------------------------------------------------------
// 8. XML Sitemap & Image Sitemap Connector (with lastmod checkpointing)
// ---------------------------------------------------------------------------
export async function fetchImageSitemap(options: {
  sitemapUrl: string
  providerName: string
  category?: string
  lastCheckpointIso?: string | null
  maxItems?: number
  signal?: AbortSignal
}): Promise<ConnectorFetchResult> {
  const { sitemapUrl, providerName, category = 'web', lastCheckpointIso, maxItems = 40, signal } = options
  const sinceDate = parseSafeDate(lastCheckpointIso)
  try {
    const res = await fetch(sitemapUrl, {
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(8_000)]) : AbortSignal.timeout(8_000),
      headers: { 'user-agent': ENGINE_UA, accept: 'application/xml, text/xml;q=0.9' },
    })
    if (res.status === 429) return { items: [], rateLimited: true, httpStatus: 429, error: 'Sitemap rate limited' }
    if (!res.ok) return { items: [], httpStatus: res.status, error: `Sitemap HTTP ${res.status}` }

    const xml = await res.text()
    const urlBlocks = [...xml.matchAll(/<url\b[^>]*>([\s\S]*?)<\/url>/gi)].map((m) => m[1])
    const items: DiscoveredImage[] = []
    let newestLastMod: Date | null = sinceDate

    for (const block of urlBlocks) {
      if (items.length >= maxItems) break
      const pageLoc = /<loc>([\s\S]*?)<\/loc>/i.exec(block)?.[1]?.trim()
      const lastmodRaw = /<lastmod>([\s\S]*?)<\/lastmod>/i.exec(block)?.[1]?.trim()
      const lastmod = parseSafeDate(lastmodRaw)
      if (sinceDate && lastmod && lastmod <= sinceDate) continue
      if (lastmod && (!newestLastMod || lastmod > newestLastMod)) {
        newestLastMod = lastmod
      }

      const imageBlocks = [...block.matchAll(/<image:image\b[^>]*>([\s\S]*?)<\/image:image>/gi)].map((m) => m[1])
      for (const imgBlock of imageBlocks) {
        if (items.length >= maxItems) break
        const imgLoc = /<image:loc>([\s\S]*?)<\/image:loc>/i.exec(imgBlock)?.[1]?.trim()
        const imgTitle =
          /<image:title>([\s\S]*?)<\/image:title>/i.exec(imgBlock)?.[1]?.trim() ??
          /<image:caption>([\s\S]*?)<\/image:caption>/i.exec(imgBlock)?.[1]?.trim() ??
          ''
        const fullUrl = webImage(imgLoc ? decodeHtmlEntities(imgLoc) : undefined)
        if (!fullUrl) continue
        const sourceUrl = webImage(pageLoc) ?? fullUrl
        const title = decodeHtmlEntities(imgTitle).slice(0, 400) || extractDomain(sourceUrl)
        const meta = classifyImageMeta(title, fullUrl, sourceUrl)
        if (meta.blocked) continue

        items.push({
          canonicalUrl: canonicalizeImageUrl(fullUrl),
          fullUrl,
          thumbUrl: fullUrl,
          sourceUrl,
          domain: meta.domain,
          title,
          subjectTags: [category, 'sitemap'],
          category,
          provider: `${providerName} Sitemap`,
          width: 0,
          height: 0,
          publishedAt: lastmod,
          publishedAtVerified: Boolean(lastmod),
          engagementScore: 0,
          sourceCredibility: meta.sourceCredibility,
          isCleanPhoto: meta.isCleanPhoto,
          isAiGenerated: meta.isAiGenerated,
          isNewsThumbnail: meta.isNewsThumbnail,
          isAdult: false,
          matchesSubject: true,
          relevanceConfidence: meta.relevanceConfidence,
        })
      }
    }

    return {
      items,
      httpStatus: res.status,
      checkpoint: newestLastMod ? { lastmodIso: newestLastMod.toISOString() } : undefined,
    }
  } catch (err) {
    return { items: [], error: err instanceof Error ? err.message : 'Sitemap fetch failed' }
  }
}

// ---------------------------------------------------------------------------
// 9. Authorized Keyed Search Providers (Brave Images API if BRAVE_SEARCH_API_KEY set)
// ---------------------------------------------------------------------------
export async function fetchBraveImagesConnector(options: {
  query: string
  limit?: number
  quality?: ResolutionFilter
  signal?: AbortSignal
}): Promise<ConnectorFetchResult> {
  const apiKey = process.env.BRAVE_SEARCH_API_KEY?.trim()
  if (!apiKey) return { items: [], error: 'BRAVE_SEARCH_API_KEY not configured' }

  const { query, limit = 25, quality = 'all', signal } = options
  try {
    const params = new URLSearchParams({
      q: query,
      count: String(Math.min(100, limit)),
      safesearch: 'strict',
    })
    const res = await fetch(`https://api.search.brave.com/res/v1/images/search?${params.toString()}`, {
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(6_000)]) : AbortSignal.timeout(6_000),
      headers: {
        'X-Subscription-Token': apiKey,
        accept: 'application/json',
      },
    })
    if (res.status === 429) return { items: [], rateLimited: true, httpStatus: 429, error: 'Brave API rate limited' }
    if (!res.ok) return { items: [], httpStatus: res.status, error: `Brave HTTP ${res.status}` }

    const data = (await res.json()) as {
      results?: Array<{
        title?: string
        url?: string
        properties?: { url?: string; width?: number; height?: number }
        thumbnail?: { src?: string }
        page_fetched?: string
      }>
    }

    const items: DiscoveredImage[] = []
    for (const r of data.results ?? []) {
      const fullUrl = webImage(r.properties?.url)
      const sourceUrl = webImage(r.url) ?? fullUrl
      if (!fullUrl || !sourceUrl) continue
      const width = Number(r.properties?.width) || 0
      const height = Number(r.properties?.height) || 0
      if (!matchesResolutionFilter(width, height, quality)) continue

      const title = (r.title ?? query).trim()
      const meta = classifyImageMeta(title, fullUrl, sourceUrl, query)
      if (meta.blocked) continue

      items.push({
        canonicalUrl: canonicalizeImageUrl(fullUrl),
        fullUrl,
        thumbUrl: webImage(r.thumbnail?.src) ?? fullUrl,
        sourceUrl,
        domain: meta.domain,
        title,
        subjectTags: [query.toLowerCase()],
        category: 'web',
        provider: 'Brave Images',
        width,
        height,
        publishedAt: null,
        publishedAtVerified: false,
        engagementScore: 0,
        sourceCredibility: meta.sourceCredibility,
        isCleanPhoto: meta.isCleanPhoto,
        isAiGenerated: meta.isAiGenerated,
        isNewsThumbnail: meta.isNewsThumbnail,
        isAdult: false,
        matchesSubject: meta.matchesSubject,
        relevanceConfidence: meta.relevanceConfidence,
      })
    }
    return { items, httpStatus: res.status }
  } catch (err) {
    return { items: [], error: err instanceof Error ? err.message : 'Brave Images fetch failed' }
  }
}

// ---------------------------------------------------------------------------
// 9b. Bing Web Image Index Connector (Federated Public Index)
// ---------------------------------------------------------------------------
const LOOKASIDE_URL_RE = /lookaside\.(?:fbsbx|instagram)\.com/i

export async function fetchBingConnector(options: {
  query: string
  first?: number
  limit?: number
  quality?: ResolutionFilter
  category?: string
  providerName?: string
  requireDomain?: string
  timeoutMs?: number
  signal?: AbortSignal
}): Promise<ConnectorFetchResult> {
  const {
    query,
    first = 1,
    limit = 20,
    quality = 'all',
    category = 'web',
    providerName = 'Bing Web Image Index',
    requireDomain,
    timeoutMs = 4_000,
    signal,
  } = options
  if (!query.trim()) return { items: [], error: 'Empty Bing query' }

  const normalizedTarget = requireDomain?.replace(/^www\./i, '').toLowerCase()

  try {
    const params = new URLSearchParams({
      q: query.trim(),
      first: String(Math.max(1, first)),
      count: String(Math.min(35, Math.max(1, limit))),
      adlt: 'moderate',
    })
    const url = `https://www.bing.com/images/async?${params.toString()}`
    const res = await fetch(url, {
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]) : AbortSignal.timeout(timeoutMs),
      headers: {
        'user-agent': BROWSER_UA,
        'accept-language': 'en-US,en;q=0.9',
        accept: 'text/html,application/xhtml+xml',
      },
    })

    if (res.status === 429) {
      return { items: [], rateLimited: true, httpStatus: 429, error: 'Bing Web Image Index rate limited (429)' }
    }
    if (!res.ok) {
      return { items: [], httpStatus: res.status, error: `Bing HTTP ${res.status}` }
    }

    const html = await res.text()
    const items: DiscoveredImage[] = []
    const seenCanonical = new Set<string>()
    const metadataRegex = /m="(\{[^"]+\})"/g

    for (const match of html.matchAll(metadataRegex)) {
      if (items.length >= limit) break
      let parsed: Record<string, unknown>
      try {
        parsed = JSON.parse(decodeHtmlEntities(match[1])) as Record<string, unknown>
      } catch {
        continue
      }

      const fullUrl = webImage(parsed.murl)
      const thumbUrl = webImage(parsed.turl) ?? fullUrl
      const sourceUrl = webImage(parsed.purl) ?? fullUrl
      if (!fullUrl || !thumbUrl || !sourceUrl) continue
      if (LOOKASIDE_URL_RE.test(fullUrl)) continue

      const sourceDomain = extractDomain(sourceUrl)
      const imageDomain = extractDomain(fullUrl)
      if (normalizedTarget) {
        const matchesSource = sourceDomain === normalizedTarget || sourceDomain.endsWith(`.${normalizedTarget}`)
        const matchesImage = imageDomain === normalizedTarget || imageDomain.endsWith(`.${normalizedTarget}`)
        if (!matchesSource && !matchesImage) continue
      }

      const rawTitle = typeof parsed.t === 'string' && parsed.t.trim() ? parsed.t.trim() : query
      const title = decodeHtmlEntities(rawTitle).replace(/\s+/g, ' ').trim().slice(0, 400)
      const meta = classifyImageMeta(title, fullUrl, sourceUrl)
      if (meta.blocked) continue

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

      const canonicalUrl = canonicalizeImageUrl(fullUrl)
      if (seenCanonical.has(canonicalUrl)) continue
      seenCanonical.add(canonicalUrl)

      items.push({
        canonicalUrl,
        fullUrl,
        thumbUrl,
        sourceUrl,
        domain: normalizedTarget ?? meta.domain,
        title: title || providerName,
        subjectTags: [category, normalizedTarget ?? meta.domain].filter(Boolean),
        category,
        provider: providerName,
        width,
        height,
        publishedAt: null,
        publishedAtVerified: false,
        engagementScore: 0,
        sourceCredibility: meta.sourceCredibility,
        isCleanPhoto: meta.isCleanPhoto,
        isAiGenerated: meta.isAiGenerated,
        isNewsThumbnail: meta.isNewsThumbnail,
        isAdult: false,
        matchesSubject: true,
        relevanceConfidence: meta.relevanceConfidence,
      })
    }

    return { items, httpStatus: res.status, discoveryMethod: 'bing_site_index' }
  } catch (err) {
    return { items: [], error: err instanceof Error ? err.message : 'Bing Web Image Index fetch failed' }
  }
}

export const fetchBingImageSearch = fetchBingConnector

// ---------------------------------------------------------------------------
// 9c. Universal Public Source Connector (`public_web_feed`)
//     Authorized public RSS/Atom + public HTML metadata/<img> + federated `site:` index
//     Never bypasses logins, paywalls, or anti-bot challenges; never fakes status.
// ---------------------------------------------------------------------------
const NON_CONTENT_IMAGE_RE =
  /(?:favicon|sprite|pixel|tracking|spacer|blank\.|1x1|loader|spinner|emoji|badge|icon[-_.]|logo[-_.\/]|\.(?:svg|ico|gif)(?:\?|$)|^data:)/i

const BOT_CHALLENGE_RE =
  /(?:<title>\s*(?:Just a moment\.\.\.|Attention Required!\s*\|\s*Cloudflare|Access Denied|Are you a robot|Verify you are human)\s*<\/title>|cf-browser-verification|challenges\.cloudflare\.com\/turnstile|g-recaptcha|hcaptcha\.com)/i

function resolvePublicImageUrl(raw: string | undefined | null, baseUrl: string): string | null {
  if (!raw) return null
  const cleaned = decodeHtmlEntities(raw.trim())
  if (!cleaned || cleaned.startsWith('data:') || cleaned.startsWith('javascript:')) return null
  try {
    const resolved = new URL(cleaned, baseUrl).href
    if (NON_CONTENT_IMAGE_RE.test(resolved)) return null
    return webImage(resolved) ?? null
  } catch {
    return null
  }
}

function extractJsonLdImageUrls(node: unknown, out: Array<{ url: string; title?: string }>, depth = 0): void {
  if (!node || depth > 5 || out.length >= 25) return
  if (typeof node === 'string') return
  if (Array.isArray(node)) {
    for (const entry of node) extractJsonLdImageUrls(entry, out, depth + 1)
    return
  }
  if (typeof node !== 'object') return
  const obj = node as Record<string, unknown>
  const title = typeof obj.headline === 'string' ? obj.headline : typeof obj.name === 'string' ? obj.name : undefined

  for (const key of ['image', 'thumbnailUrl', 'contentUrl']) {
    const val = obj[key]
    if (typeof val === 'string') {
      out.push({ url: val, title })
    } else if (Array.isArray(val)) {
      for (const item of val) {
        if (typeof item === 'string') out.push({ url: item, title })
        else if (item && typeof item === 'object' && typeof (item as Record<string, unknown>).url === 'string') {
          out.push({ url: (item as Record<string, unknown>).url as string, title })
        }
      }
    } else if (val && typeof val === 'object' && typeof (val as Record<string, unknown>).url === 'string') {
      out.push({ url: (val as Record<string, unknown>).url as string, title })
    }
  }

  for (const key of ['@graph', 'itemListElement', 'mainEntity', 'item']) {
    if (obj[key]) extractJsonLdImageUrls(obj[key], out, depth + 1)
  }
}

function extractRssAlternateUrl(html: string, baseUrl: string): string | null {
  const linkRe = /<link\b[^>]*>/gi
  for (const match of html.matchAll(linkRe)) {
    const tag = match[0]
    if (!/\brel=["'][^"']*alternate[^"']*["']/i.test(tag)) continue
    if (!/\btype=["']application\/(?:rss|atom)\+xml["']/i.test(tag)) continue
    const href = /\bhref=["']([^"']+)["']/i.exec(tag)?.[1]
    if (!href) continue
    try {
      const resolved = new URL(decodeHtmlEntities(href.trim()), baseUrl).href
      if (/^https?:\/\//i.test(resolved)) return resolved
    } catch {
      // ignore invalid URL
    }
  }
  return null
}

function extractPublicImagesFromHtml(
  html: string,
  baseUrl: string,
  domain: string,
  providerName: string,
  category: string,
  limit: number,
): DiscoveredImage[] {
  const pageTitleRaw = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? ''
  const pageTitle = decodeHtmlEntities(pageTitleRaw.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()).slice(0, 300)

  const candidates: Array<{ url: string; title: string; width: number; height: number }> = []

  // 1. OpenGraph & Twitter Card meta images
  const metaRe = /<meta\b[^>]*>/gi
  for (const match of html.matchAll(metaRe)) {
    const tag = match[0]
    const prop = /\b(?:property|name)=["']([^"']+)["']/i.exec(tag)?.[1]?.toLowerCase()
    if (prop !== 'og:image' && prop !== 'og:image:secure_url' && prop !== 'twitter:image' && prop !== 'twitter:image:src') {
      continue
    }
    const content = /\bcontent=["']([^"']+)["']/i.exec(tag)?.[1]
    const resolved = resolvePublicImageUrl(content, baseUrl)
    if (resolved) {
      candidates.push({ url: resolved, title: pageTitle || providerName, width: 0, height: 0 })
    }
  }

  // 2. JSON-LD structured data images
  const jsonLdRe = /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi
  for (const match of html.matchAll(jsonLdRe)) {
    try {
      const parsed: unknown = JSON.parse(match[1].trim())
      const extracted: Array<{ url: string; title?: string }> = []
      extractJsonLdImageUrls(parsed, extracted)
      for (const entry of extracted) {
        const resolved = resolvePublicImageUrl(entry.url, baseUrl)
        if (resolved) {
          candidates.push({
            url: resolved,
            title: decodeHtmlEntities(entry.title || pageTitle || providerName).slice(0, 300),
            width: 0,
            height: 0,
          })
        }
      }
    } catch {
      // ignore malformed JSON-LD blocks
    }
  }

  // 3. Public <img> tags (skipping tiny icons/logos)
  const imgRe = /<img\b[^>]*>/gi
  for (const match of html.matchAll(imgRe)) {
    if (candidates.length >= limit * 3) break
    const tag = match[0]
    const wAttr = Number(/\bwidth=["']?(\d{1,5})["']?/i.exec(tag)?.[1] ?? 0)
    const hAttr = Number(/\bheight=["']?(\d{1,5})["']?/i.exec(tag)?.[1] ?? 0)
    if ((wAttr > 0 && wAttr < 120) || (hAttr > 0 && hAttr < 120)) continue

    const rawSrc =
      /\b(?:src|data-src|data-original|data-lazy-src)=["']([^"']+)["']/i.exec(tag)?.[1] ??
      /\bsrcset=["']([^"'\s,]+)/i.exec(tag)?.[1]
    const resolved = resolvePublicImageUrl(rawSrc, baseUrl)
    if (!resolved) continue

    const alt = decodeHtmlEntities(/\balt=["']([^"']+)["']/i.exec(tag)?.[1] ?? '')
      .replace(/\s+/g, ' ')
      .trim()
    candidates.push({
      url: resolved,
      title: (alt && alt.length >= 4 ? alt : pageTitle || providerName).slice(0, 300),
      width: wAttr >= 120 ? wAttr : 0,
      height: hAttr >= 120 ? hAttr : 0,
    })
  }

  const items: DiscoveredImage[] = []
  const seen = new Set<string>()
  for (const c of candidates) {
    if (items.length >= limit) break
    const canonicalUrl = canonicalizeImageUrl(c.url)
    if (seen.has(canonicalUrl)) continue
    const meta = classifyImageMeta(c.title, c.url, baseUrl)
    if (meta.blocked) continue
    seen.add(canonicalUrl)

    items.push({
      canonicalUrl,
      fullUrl: c.url,
      thumbUrl: c.url,
      sourceUrl: baseUrl,
      domain,
      title: c.title,
      subjectTags: [category, domain],
      category,
      provider: providerName,
      width: c.width,
      height: c.height,
      publishedAt: null,
      publishedAtVerified: false,
      engagementScore: 0,
      sourceCredibility: meta.sourceCredibility,
      isCleanPhoto: meta.isCleanPhoto,
      isAiGenerated: meta.isAiGenerated,
      isNewsThumbnail: meta.isNewsThumbnail,
      isAdult: false,
      matchesSubject: true,
      relevanceConfidence: meta.relevanceConfidence,
    })
  }

  return items
}

export function parseRetryAfterSeconds(header: string | null): number | undefined {
  if (!header) return undefined
  const num = Number(header.trim())
  if (Number.isFinite(num) && num > 0) return Math.min(86_400, Math.ceil(num))
  const dateMs = Date.parse(header)
  if (Number.isFinite(dateMs)) {
    const diff = Math.ceil((dateMs - Date.now()) / 1000)
    if (diff > 0) return Math.min(86_400, diff)
  }
  return undefined
}

const KNOWN_PUBLIC_RSS_FEEDS: Record<string, string[]> = {
  'theguardian.com': ['https://www.theguardian.com/international/rss'],
  'timesofindia.indiatimes.com': ['https://timesofindia.indiatimes.com/rssfeedstopstories.cms'],
  'indiatoday.in': ['https://www.indiatoday.in/rss/home'],
  'wired.com': ['https://www.wired.com/feed/rss'],
  'architecturaldigest.com': ['https://www.architecturaldigest.com/feed/rss'],
  'ndtv.com': ['https://feeds.feedburner.com/ndtvnews-top-stories'],
  'forbes.com': ['https://www.forbes.com/real-time/feed2/'],
  'espncricinfo.com': ['https://www.espncricinfo.com/rss/content/story/feeds/0.xml'],
  'cnn.com': ['http://rss.cnn.com/rss/edition.rss'],
  'nationalgeographic.com': ['https://www.nationalgeographic.com/pages/topic/latest-stories'],
  'autocarindia.com': ['https://www.autocarindia.com/rss/news'],
}

export async function fetchPublicWebFeedConnector(options: {
  domain: string
  providerName?: string
  category?: string
  limit?: number
  timeoutMs?: number
  probeOnly?: boolean
  signal?: AbortSignal
}): Promise<ConnectorFetchResult> {
  const domain = options.domain.replace(/^www\./i, '').toLowerCase()
  const providerName = options.providerName ?? domain
  const category = options.category ?? 'web'
  const limit = options.limit ?? 12
  const timeoutMs = options.timeoutMs ?? 5_500
  const probeOnly = options.probeOnly ?? false
  const signal = options.signal

  let directHttpStatus: number | undefined
  let directError: string | undefined
  let directRateLimited = false
  let retryAfterSec: number | undefined
  let htmlItems: DiscoveredImage[] = []
  let rssAlternateUrl: string | null = null

  // Phase A0: Known official public RSS feeds for major publications
  const knownFeeds = KNOWN_PUBLIC_RSS_FEEDS[domain]
  if (knownFeeds && knownFeeds.length > 0) {
    for (const feedUrl of knownFeeds) {
      const rssRes = await fetchRssImageFeed({
        feedUrl,
        providerName,
        category,
        signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(4_000)]) : AbortSignal.timeout(4_000),
      })
      if (rssRes.items.length > 0) {
        return {
          items: rssRes.items.slice(0, limit).map((it) => ({ ...it, domain })),
          httpStatus: 200,
          discoveryMethod: 'rss',
          discoveredFeedUrl: feedUrl,
        }
      }
    }
  }

  // Official Met Museum Open Access API (no API key required)
  if (domain === 'metmuseum.org') {
    try {
      const searchRes = await fetch(
        'https://collectionapi.metmuseum.org/public/collection/v1/search?hasImages=true&q=painting',
        { signal: AbortSignal.timeout(4_500), headers: { 'user-agent': ENGINE_UA } },
      )
      if (searchRes.ok) {
        const sJson = (await searchRes.json()) as { objectIDs?: number[] }
        const ids = (sJson.objectIDs ?? []).slice(0, 6)
        const objs = await Promise.all(
          ids.map(async (id) => {
            const r = await fetch(`https://collectionapi.metmuseum.org/public/collection/v1/objects/${id}`, {
              signal: AbortSignal.timeout(3_500),
            })
            return r.ok ? ((await r.json()) as { primaryImage?: string; primaryImageSmall?: string; title?: string; objectURL?: string; artistDisplayName?: string }) : null
          }),
        )
        const metItems: DiscoveredImage[] = objs
          .filter((o): o is NonNullable<typeof o> => Boolean(o?.primaryImage))
          .map((o) => ({
            canonicalUrl: canonicalizeImageUrl(o.primaryImage!),
            fullUrl: o.primaryImage!,
            thumbUrl: o.primaryImageSmall || o.primaryImage!,
            sourceUrl: o.objectURL || 'https://www.metmuseum.org/art/collection',
            domain: 'metmuseum.org',
            title: o.title || 'Met Museum Artwork',
            creatorName: o.artistDisplayName || undefined,
            subjectTags: ['art', 'museum', 'metmuseum'],
            category: 'art',
            provider: providerName,
            width: 1200,
            height: 900,
            license: 'CC0 Public Domain',
            publishedAt: null,
            publishedAtVerified: false,
            engagementScore: 10,
            sourceCredibility: 0.95,
            isCleanPhoto: true,
            isAiGenerated: false,
            isNewsThumbnail: false,
            isAdult: false,
            matchesSubject: true,
            relevanceConfidence: 0.95,
          }))
        if (metItems.length > 0) {
          return { items: metItems, httpStatus: 200, discoveryMethod: 'api' }
        }
      }
    } catch {
      // fall through
    }
  }

  // Phase A: Direct authorized public homepage HTML / RSS discovery (try bare + www fallback)
  for (const homepageUrl of [`https://${domain}/`, `https://www.${domain}/`]) {
    try {
      const res = await fetch(homepageUrl, {
        method: 'GET',
        redirect: 'follow',
        signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]) : AbortSignal.timeout(timeoutMs),
        headers: {
          'user-agent': ENGINE_UA,
          accept: 'text/html,application/xhtml+xml,application/rss+xml,application/xml;q=0.9,*/*;q=0.8',
          'accept-language': 'en-US,en;q=0.9',
        },
      })
      directHttpStatus = res.status

      if (res.status === 429) {
        directRateLimited = true
        retryAfterSec = parseRetryAfterSeconds(res.headers.get('retry-after'))
        directError = `Origin HTTP 429 Rate Limited`
        break
      } else if (res.status === 401 || res.status === 403) {
        directError = `Origin HTTP ${res.status} (${res.statusText || 'Access denied'})`
        continue
      } else if (!res.ok) {
        directError = `Origin HTTP ${res.status}`
        continue
      } else {
        const contentType = res.headers.get('content-type') ?? ''
        const body = (await res.text()).slice(0, 350_000)
        const finalUrl = res.url || homepageUrl

        if (res.headers.get('cf-mitigated') === 'challenge' || BOT_CHALLENGE_RE.test(body.slice(0, 12_000))) {
          directHttpStatus = 403
          directError = 'Origin presented anti-bot challenge (not bypassed)'
          break
        } else if (/xml|rss|atom/i.test(contentType) || /^\s*<\?xml/i.test(body)) {
          const rssRes = await fetchRssImageFeed({ feedUrl: finalUrl, providerName, category, signal })
          if (rssRes.items.length > 0) {
            return {
              items: rssRes.items.slice(0, limit).map((it) => ({ ...it, domain })),
              httpStatus: 200,
              discoveryMethod: 'rss',
              discoveredFeedUrl: finalUrl,
            }
          }
        } else {
          rssAlternateUrl = extractRssAlternateUrl(body, finalUrl)
          htmlItems = extractPublicImagesFromHtml(body, finalUrl, domain, providerName, category, limit)
          directError = undefined
          break
        }
      }
    } catch (err) {
      directError = err instanceof Error ? err.message : 'Direct homepage probe failed'
    }
  }

  // If HTML discovered an official RSS/Atom link, prefer/augment with it during full ingestion
  // or when homepage HTML yielded 0 images.
  if (rssAlternateUrl && (!probeOnly || htmlItems.length === 0)) {
    const rssRes = await fetchRssImageFeed({
      feedUrl: rssAlternateUrl,
      providerName,
      category,
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]) : AbortSignal.timeout(timeoutMs),
    })
    if (rssRes.items.length > 0) {
      const merged = [...rssRes.items.map((it) => ({ ...it, domain })), ...htmlItems].slice(0, limit)
      return {
        items: merged,
        httpStatus: 200,
        discoveryMethod: 'rss',
        discoveredFeedUrl: rssAlternateUrl,
      }
    }
  }

  if (htmlItems.length > 0) {
    return {
      items: htmlItems.slice(0, limit),
      httpStatus: 200,
      discoveryMethod: 'html',
    }
  }

  // Try standard public RSS endpoints when homepage had 0 images, returned 405 (e.g. Ars Technica), or timed out
  if (!directRateLimited && directHttpStatus !== 401 && !rssAlternateUrl && (directHttpStatus === 200 || directHttpStatus === 405 || directHttpStatus === undefined || (directHttpStatus >= 500))) {
    const feedPaths = probeOnly ? ['/feed', '/rss.xml', '/rss'] : ['/feed', '/rss.xml', '/rss', '/atom.xml']
    const rssResults = await Promise.all(
      feedPaths.map(async (feedPath) => {
        const feedUrl = `https://${domain}${feedPath}`
        const rssRes = await fetchRssImageFeed({
          feedUrl,
          providerName,
          category,
          signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(2_500)]) : AbortSignal.timeout(2_500),
        })
        return { feedUrl, rssRes }
      }),
    )
    const firstValid = rssResults.find((r) => r.rssRes.items.length > 0)
    if (firstValid) {
      return {
        items: firstValid.rssRes.items.slice(0, limit).map((it) => ({ ...it, domain })),
        httpStatus: 200,
        discoveryMethod: 'rss',
        discoveredFeedUrl: firstValid.feedUrl,
      }
    }
  }

  // Phase B: Federated `site:<domain>` query via Bing Web Image Index
  // Verifies whether real public images are retrievable for this domain without bypassing origin controls.
  const CATEGORY_KEYWORDS: Record<string, string> = {
    photography: 'photo',
    entertainment: 'photo',
    news: 'photo',
    wallpapers: 'wallpaper',
    design: 'design',
    art: 'art',
    science: 'image',
    sports: 'photo',
    web: 'photo',
  }
  const keyword = CATEGORY_KEYWORDS[category] ?? 'photo'
  let bingRes = await fetchBingConnector({
    query: `site:${domain} ${keyword}`,
    requireDomain: domain,
    limit: probeOnly ? Math.min(8, limit) : limit,
    category,
    providerName,
    timeoutMs,
    signal,
  })

  if (bingRes.items.length === 0) {
    bingRes = await fetchBingConnector({
      query: `site:${domain}`,
      requireDomain: domain,
      limit: probeOnly ? Math.min(8, limit) : limit,
      category,
      providerName,
      timeoutMs,
      signal,
    })
  }

  if (bingRes.items.length > 0) {
    return {
      items: bingRes.items,
      httpStatus: 200,
      discoveryMethod: 'bing_site_index',
    }
  }

  return {
    items: [],
    rateLimited: directRateLimited || bingRes.rateLimited,
    httpStatus: directHttpStatus ?? bingRes.httpStatus,
    error: directError
      ? `${directError}; federated site:${domain} returned 0 images`
      : bingRes.error || `No public images found via direct probe or site:${domain}`,
  }
}

// ---------------------------------------------------------------------------
// 10. Dynamic Facet Generator (removes artificial 40-facet / Page 23 ceiling!)
// ---------------------------------------------------------------------------
const BASE_FACETS = [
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

const EXTENDED_MODIFIERS = [
  'latest 2026',
  'new look 2026',
  'hd images',
  'ultra crisp',
  'outdoor shoot',
  'indoor studio',
  'fashion week',
  'award show',
  'press portrait',
  'backstage',
  'resort wear',
  'denim look',
  'pastel outfit',
  'black outfit',
  'white dress',
  'floral style',
  'western wear',
  'indian ethnic',
  'saree look',
  'lehenga shoot',
  'jacket style',
  'sunglasses look',
  'beach shoot',
  'city night',
  'coffee shop',
  'sunset portrait',
  'mirror selfie',
  'magazine cover',
  'beauty closeup',
  'hairstyle look',
  'makeup editorial',
  'spring collection',
  'autumn fashion',
  'monsoon look',
  'party wear',
  'cocktail dress',
  'luxury fashion',
  'designer wear',
  'streetwear',
  'athleisure',
  'travel diary',
  'airport look',
  'event appearance',
  'brand campaign',
  'commercial shoot',
  'bw portrait',
  'film grain',
  'bokeh portrait',
  'wide angle',
  'vertical wallpaper',
] as const

const DYNAMIC_YEAR_TAGS = ['2026', '2025', 'hd', '4k', 'raw', 'original'] as const

/**
 * Generates an unbounded sequence of distinct search facets so users can paginate
 * far beyond Page 23 without hitting an artificial 40-facet stop wall.
 */
export function getDynamicSearchFacet(index: number): string {
  if (index < BASE_FACETS.length) return BASE_FACETS[index]
  const extIdx = index - BASE_FACETS.length
  if (extIdx < EXTENDED_MODIFIERS.length) return EXTENDED_MODIFIERS[extIdx]
  const comboIdx = extIdx - EXTENDED_MODIFIERS.length
  const mod = EXTENDED_MODIFIERS[comboIdx % EXTENDED_MODIFIERS.length]
  const tag = DYNAMIC_YEAR_TAGS[Math.floor(comboIdx / EXTENDED_MODIFIERS.length) % DYNAMIC_YEAR_TAGS.length]
  return `${mod} ${tag}`
}

export { BROWSER_UA, ENGINE_UA }
