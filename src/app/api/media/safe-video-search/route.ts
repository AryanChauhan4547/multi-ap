import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOriginRead } from '@/lib/http-security'
import { consumeRateLimit, isRateLimitAllowed } from '@/lib/rate-limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export type SafeVideoDuration = 'all' | 'short' | 'medium' | 'long'

export interface SafeVideoItem {
  id: string
  title: string
  videoUrl: string
  posterUrl: string
  source: 'Internet Archive' | 'Wikimedia Commons'
  durationLabel: string
  author: string
  pageUrl: string
  width: number
  height: number
}

const NSFW_BLOCK_RE =
  /\b(nsfw|porn|xxx|erotic|erotica|hentai|nude|nudity|naked|sex|adult|18\+|onlyfans|playboy|boudoir|fetish|bdsm|strip|lingerie|bikini|escort|camgirl|hardcore|softcore)\b/i

const USER_AGENT = 'MultiAppSafeMediaSearch/1.0 (https://archive.org; family-safe-search)'

function parseDurationFilter(raw: string | null): SafeVideoDuration {
  if (raw === 'short' || raw === 'medium' || raw === 'long') return raw
  return 'all'
}

function parsePage(raw: string | null): number {
  const n = Number.parseInt(raw ?? '1', 10)
  if (!Number.isFinite(n) || n < 1) return 1
  return Math.min(10, n)
}

function parseDurationSeconds(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return Math.round(value)
  }
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (!trimmed) return null
  if (/^\d+(\.\d+)?$/.test(trimmed)) {
    const secs = Math.round(Number.parseFloat(trimmed))
    return secs > 0 ? secs : null
  }
  const parts = trimmed.split(':').map((p) => Number.parseInt(p, 10))
  if (parts.some((p) => !Number.isFinite(p) || p < 0)) return null
  if (parts.length === 2) return parts[0] * 60 + parts[1]
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2]
  return null
}

function formatDurationLabel(seconds: number | null): string {
  if (!seconds || seconds <= 0) return ''
  const hrs = Math.floor(seconds / 3600)
  const mins = Math.floor((seconds % 3600) / 60)
  const secs = Math.floor(seconds % 60)
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
  }
  return `${mins}:${String(secs).padStart(2, '0')}`
}

function matchesDuration(seconds: number | null, filter: SafeVideoDuration): boolean {
  if (filter === 'all') return true
  if (seconds === null) return false
  if (filter === 'short') return seconds < 120
  if (filter === 'medium') return seconds >= 120 && seconds <= 600
  return seconds > 600
}

function stripHtml(input: unknown): string {
  if (typeof input !== 'string') return ''
  return input
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim()
}

function isFamilySafeText(...values: Array<string | undefined | null>): boolean {
  return values.every((v) => !v || !NSFW_BLOCK_RE.test(v))
}

interface ArchiveDoc {
  identifier?: string
  title?: string | string[]
  creator?: string | string[]
  runtime?: string | string[]
}

interface ArchiveFile {
  name?: string
  format?: string
  length?: string
  size?: string
  width?: string
  height?: string
}

async function fetchArchiveVideos(
  query: string,
  page: number,
  duration: SafeVideoDuration,
): Promise<{ items: SafeVideoItem[]; total: number; ok: boolean }> {
  const safeQuery = query.replace(/[()"]/g, ' ').trim()
  const aq = `(${safeQuery}) AND mediatype:(movies) AND -nsfw AND -adult AND -porn AND -xxx AND -erotic AND -hentai`
  const searchUrl = new URL('https://archive.org/advancedsearch.php')
  searchUrl.searchParams.set('q', aq)
  searchUrl.searchParams.append('fl[]', 'identifier')
  searchUrl.searchParams.append('fl[]', 'title')
  searchUrl.searchParams.append('fl[]', 'creator')
  searchUrl.searchParams.append('fl[]', 'runtime')
  searchUrl.searchParams.append('sort[]', 'downloads desc')
  searchUrl.searchParams.set('rows', '10')
  searchUrl.searchParams.set('page', String(page))
  searchUrl.searchParams.set('output', 'json')

  const res = await fetch(searchUrl.toString(), {
    headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
    signal: AbortSignal.timeout(5500),
  })
  if (!res.ok) return { items: [], total: 0, ok: false }

  const data = (await res.json()) as {
    response?: { numFound?: number; docs?: ArchiveDoc[] }
  }
  const docs = data.response?.docs ?? []
  const total = data.response?.numFound ?? 0

  const settled = await Promise.allSettled(
    docs.map(async (doc): Promise<SafeVideoItem | null> => {
      const identifier = doc.identifier?.trim()
      if (!identifier) return null

      const titleRaw = Array.isArray(doc.title) ? doc.title[0] : doc.title
      const creatorRaw = Array.isArray(doc.creator) ? doc.creator[0] : doc.creator
      const runtimeRaw = Array.isArray(doc.runtime) ? doc.runtime[0] : doc.runtime

      const title = (titleRaw ?? identifier).trim()
      const author = (creatorRaw ?? 'Internet Archive').trim()
      if (!isFamilySafeText(title, author, identifier)) return null

      const filesRes = await fetch(
        `https://archive.org/metadata/${encodeURIComponent(identifier)}/files`,
        {
          headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
          signal: AbortSignal.timeout(4000),
        },
      )
      if (!filesRes.ok) return null

      const filesData = (await filesRes.json()) as { result?: ArchiveFile[] }
      const files = filesData.result ?? []

      const playableCandidates = files.filter((f) => {
        const name = f.name?.toLowerCase() ?? ''
        return (name.endsWith('.mp4') || name.endsWith('.webm')) && !name.includes('_thumb')
      })
      if (playableCandidates.length === 0) return null

      // Prefer smaller web-friendly MP4/WebM files for smooth running previews
      playableCandidates.sort((a, b) => {
        const aIs512 = a.name?.toLowerCase().includes('512kb') ? 0 : 1
        const bIs512 = b.name?.toLowerCase().includes('512kb') ? 0 : 1
        if (aIs512 !== bIs512) return aIs512 - bIs512
        const aSize = Number.parseInt(a.size ?? '999999999', 10)
        const bSize = Number.parseInt(b.size ?? '999999999', 10)
        return aSize - bSize
      })

      const chosen = playableCandidates[0]
      if (!chosen?.name) return null

      const durationSecs =
        parseDurationSeconds(chosen.length) ?? parseDurationSeconds(runtimeRaw)
      if (!matchesDuration(durationSecs, duration)) return null

      const encodedPath = chosen.name
        .split('/')
        .map((seg) => encodeURIComponent(seg))
        .join('/')

      const width = Number.parseInt(chosen.width ?? '640', 10) || 640
      const height = Number.parseInt(chosen.height ?? '360', 10) || 360

      return {
        id: `ia-${identifier}`,
        title,
        videoUrl: `https://archive.org/download/${encodeURIComponent(identifier)}/${encodedPath}`,
        posterUrl: `https://archive.org/services/img/${encodeURIComponent(identifier)}`,
        source: 'Internet Archive',
        durationLabel: formatDurationLabel(durationSecs),
        author,
        pageUrl: `https://archive.org/details/${encodeURIComponent(identifier)}`,
        width,
        height,
      }
    }),
  )

  const items: SafeVideoItem[] = []
  for (const entry of settled) {
    if (entry.status === 'fulfilled' && entry.value) {
      items.push(entry.value)
    }
  }

  return { items, total, ok: true }
}

interface WikimediaImageInfo {
  url?: string
  thumburl?: string
  descriptionurl?: string
  mime?: string
  width?: number
  height?: number
  duration?: number
  extmetadata?: {
    Artist?: { value?: string }
    ObjectName?: { value?: string }
  }
}

interface WikimediaPage {
  pageid?: number
  title?: string
  imageinfo?: WikimediaImageInfo[]
}

async function fetchWikimediaVideos(
  query: string,
  page: number,
  duration: SafeVideoDuration,
): Promise<{ items: SafeVideoItem[]; total: number; ok: boolean }> {
  const offset = (page - 1) * 10
  const apiUrl = new URL('https://commons.wikimedia.org/w/api.php')
  apiUrl.searchParams.set('action', 'query')
  apiUrl.searchParams.set('format', 'json')
  apiUrl.searchParams.set('generator', 'search')
  apiUrl.searchParams.set('gsrnamespace', '6')
  apiUrl.searchParams.set('gsrsearch', `${query} filetype:video`)
  apiUrl.searchParams.set('gsrlimit', '12')
  apiUrl.searchParams.set('gsroffset', String(offset))
  apiUrl.searchParams.set('prop', 'imageinfo')
  apiUrl.searchParams.set('iiprop', 'url|size|mime|extmetadata')
  apiUrl.searchParams.set('iiurlwidth', '480')

  const res = await fetch(apiUrl.toString(), {
    headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
    signal: AbortSignal.timeout(5500),
  })
  if (!res.ok) return { items: [], total: 0, ok: false }

  const data = (await res.json()) as {
    query?: { pages?: Record<string, WikimediaPage> }
  }
  const pages = Object.values(data.query?.pages ?? {})

  const items: SafeVideoItem[] = []
  for (const p of pages) {
    const info = p.imageinfo?.[0]
    if (!info?.url) continue

    const mime = (info.mime ?? '').toLowerCase()
    const lowerUrl = info.url.toLowerCase()
    const isPlayableVideo =
      mime.startsWith('video/webm') ||
      mime.startsWith('video/mp4') ||
      mime.startsWith('video/ogg') ||
      lowerUrl.endsWith('.webm') ||
      lowerUrl.endsWith('.mp4') ||
      lowerUrl.endsWith('.ogv')

    if (!isPlayableVideo) continue

    const rawTitle =
      stripHtml(info.extmetadata?.ObjectName?.value) ||
      (p.title ?? '')
        .replace(/^File:/i, '')
        .replace(/\.[a-z0-9]+$/i, '')
        .replace(/_/g, ' ')
        .trim()
    const author = stripHtml(info.extmetadata?.Artist?.value) || 'Wikimedia Commons'

    if (!isFamilySafeText(rawTitle, author, p.title)) continue

    const durationSecs = parseDurationSeconds(info.duration)
    if (!matchesDuration(durationSecs, duration)) continue

    items.push({
      id: `wm-${p.pageid ?? items.length}`,
      title: rawTitle || 'Wikimedia Video',
      videoUrl: info.url,
      posterUrl: info.thumburl || '',
      source: 'Wikimedia Commons',
      durationLabel: formatDurationLabel(durationSecs),
      author,
      pageUrl:
        info.descriptionurl ||
        `https://commons.wikimedia.org/wiki/${encodeURIComponent(p.title ?? '')}`,
      width: info.width || 640,
      height: info.height || 360,
    })
  }

  return { items, total: items.length, ok: true }
}

export async function GET(request: Request) {
  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  }
  if (!isTrustedSameOriginRead(request)) {
    return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  }

  const rateStatus = isRateLimitAllowed(
    await consumeRateLimit('safe-video-search', user.id, 30, 60),
  )
  if (rateStatus !== 'ok') {
    return NextResponse.json(
      {
        error:
          rateStatus === 'limited'
            ? 'Video search limit reached. Try again later.'
            : 'Rate limiting unavailable.',
      },
      { status: rateStatus === 'limited' ? 429 : 503 },
    )
  }

  const { searchParams } = new URL(request.url)
  const query = (searchParams.get('q') ?? '').trim().slice(0, 200)
  const page = parsePage(searchParams.get('page'))
  const duration = parseDurationFilter(searchParams.get('duration'))

  if (!query) {
    return NextResponse.json({ items: [], total: 0, page, offline: false })
  }

  if (!isFamilySafeText(query)) {
    return NextResponse.json({ items: [], total: 0, page, offline: false })
  }

  const [archiveSettled, wikimediaSettled] = await Promise.allSettled([
    fetchArchiveVideos(query, page, duration),
    fetchWikimediaVideos(query, page, duration),
  ])

  const archiveResult =
    archiveSettled.status === 'fulfilled'
      ? archiveSettled.value
      : { items: [], total: 0, ok: false }
  const wikimediaResult =
    wikimediaSettled.status === 'fulfilled'
      ? wikimediaSettled.value
      : { items: [], total: 0, ok: false }

  if (!archiveResult.ok && !wikimediaResult.ok) {
    return NextResponse.json({ items: [], total: 0, page, offline: true })
  }

  // Interleave Archive.org and Wikimedia Commons items for diverse results
  const combined: SafeVideoItem[] = []
  const seenUrls = new Set<string>()
  const maxLen = Math.max(archiveResult.items.length, wikimediaResult.items.length)
  for (let i = 0; i < maxLen; i++) {
    for (const candidate of [archiveResult.items[i], wikimediaResult.items[i]]) {
      if (candidate && !seenUrls.has(candidate.videoUrl)) {
        seenUrls.add(candidate.videoUrl)
        combined.push(candidate)
      }
    }
  }

  const total = Math.max(combined.length, archiveResult.total)

  return NextResponse.json({
    items: combined,
    total,
    page,
    offline: false,
  })
}
