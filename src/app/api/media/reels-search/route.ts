import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/current-user'
import { hasPlatformAccess } from '@/lib/access-control'
import { isTrustedSameOriginRead } from '@/lib/http-security'
import { consumeRateLimit } from '@/lib/rate-limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export interface ReelVideoItem {
  id: string
  title: string
  channel: string
  provider: 'YouTube Reels' | 'Dailymotion'
  viewsText: string
  durationText: string
  thumbnail: string
  embedUrl: string
  watchUrl: string
}

const BROWSER_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

// YouTube search `sp` filters for short videos (<4 min / Shorts & Reels)
const SORT_SP_MAP: Record<string, string> = {
  relevance: 'EgIYAQ%3D%3D',
  popular: 'CAMSAhgB',
  newest: 'CAISAhgB',
}

function formatDurationSec(sec?: number): string {
  if (!sec || !Number.isFinite(sec) || sec <= 0) return 'Reel'
  const m = Math.floor(sec / 60)
  const s = Math.floor(sec % 60)
  return `${m}:${String(s).padStart(2, '0')}`
}

function formatCompactViews(views?: number): string {
  if (!views || !Number.isFinite(views) || views <= 0) return ''
  return `${new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(views)} views`
}

function extractVideosFromYtInitialData(html: string): ReelVideoItem[] {
  const marker = 'var ytInitialData = '
  const start = html.indexOf(marker)
  if (start === -1) return []
  const jsonStart = start + marker.length
  const end = html.indexOf(';</script>', jsonStart)
  if (end === -1) return []

  let data: unknown
  try {
    data = JSON.parse(html.slice(jsonStart, end))
  } catch {
    return []
  }

  const results: ReelVideoItem[] = []
  const seen = new Set<string>()

  function walk(node: unknown) {
    if (!node || typeof node !== 'object') return
    if (Array.isArray(node)) {
      for (const item of node) walk(item)
      return
    }
    const obj = node as Record<string, unknown>

    if (obj.videoRenderer && typeof obj.videoRenderer === 'object') {
      const vr = obj.videoRenderer as Record<string, unknown>
      const id = typeof vr.videoId === 'string' ? vr.videoId : ''
      if (id && /^[A-Za-z0-9_-]{11}$/.test(id) && !seen.has(id)) {
        const titleRuns = (vr.title as { runs?: Array<{ text?: string }> } | undefined)?.runs
        const title = titleRuns?.map((r) => r.text ?? '').join('').trim() || 'Reel Video'
        const channelRuns = (vr.ownerText as { runs?: Array<{ text?: string }> } | undefined)?.runs
        const channel = channelRuns?.map((r) => r.text ?? '').join('').trim() || 'Creator'
        const viewsText =
          (vr.shortViewCountText as { simpleText?: string } | undefined)?.simpleText ??
          (vr.viewCountText as { simpleText?: string } | undefined)?.simpleText ??
          ''
        const durationText =
          (vr.lengthText as { simpleText?: string } | undefined)?.simpleText ?? 'Short'

        seen.add(id)
        results.push({
          id: `yt-${id}`,
          title,
          channel,
          provider: 'YouTube Reels',
          viewsText,
          durationText,
          thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
          embedUrl: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&playsinline=1`,
          watchUrl: `https://www.youtube.com/watch?v=${id}`,
        })
      }
      return
    }

    if (obj.reelItemRenderer && typeof obj.reelItemRenderer === 'object') {
      const rr = obj.reelItemRenderer as Record<string, unknown>
      const id = typeof rr.videoId === 'string' ? rr.videoId : ''
      if (id && /^[A-Za-z0-9_-]{11}$/.test(id) && !seen.has(id)) {
        const title =
          (rr.headline as { simpleText?: string } | undefined)?.simpleText?.trim() || 'Short Reel'
        const viewsText =
          (rr.viewCountText as { simpleText?: string } | undefined)?.simpleText ?? ''
        seen.add(id)
        results.push({
          id: `yt-${id}`,
          title,
          channel: 'Shorts',
          provider: 'YouTube Reels',
          viewsText,
          durationText: 'Reel',
          thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
          embedUrl: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&playsinline=1`,
          watchUrl: `https://www.youtube.com/shorts/${id}`,
        })
      }
      return
    }

    if (obj.shortsLockupViewModel && typeof obj.shortsLockupViewModel === 'object') {
      const sl = obj.shortsLockupViewModel as Record<string, unknown>
      const onTap = sl.onTap as { innertubeCommand?: { reelWatchEndpoint?: { videoId?: string } } } | undefined
      const id = onTap?.innertubeCommand?.reelWatchEndpoint?.videoId ?? ''
      if (id && /^[A-Za-z0-9_-]{11}$/.test(id) && !seen.has(id)) {
        const overlay = sl.overlayMetadata as {
          primaryText?: { content?: string }
          secondaryText?: { content?: string }
        } | undefined
        const title = overlay?.primaryText?.content?.trim() || 'Short Reel'
        const viewsText = overlay?.secondaryText?.content?.trim() || ''
        seen.add(id)
        results.push({
          id: `yt-${id}`,
          title,
          channel: 'Reels / Shorts',
          provider: 'YouTube Reels',
          viewsText,
          durationText: 'Reel',
          thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
          embedUrl: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&playsinline=1`,
          watchUrl: `https://www.youtube.com/shorts/${id}`,
        })
      }
      return
    }

    for (const val of Object.values(obj)) {
      if (val && typeof val === 'object') walk(val)
    }
  }

  walk(data)
  return results.slice(0, 24)
}

async function fetchYouTubeReels(q: string, sort: string, signal: AbortSignal): Promise<ReelVideoItem[]> {
  try {
    const sp = SORT_SP_MAP[sort] ?? SORT_SP_MAP.popular
    const searchQuery = /\b(?:reels?|shorts?|video)\b/i.test(q) ? q : `${q} reels shorts`
    const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(searchQuery)}&sp=${sp}`
    const response = await fetch(url, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(6_000)]),
      headers: {
        'user-agent': BROWSER_UA,
        'accept-language': 'en-US,en;q=0.9',
      },
    })
    if (!response.ok) return []
    const html = await response.text()
    return extractVideosFromYtInitialData(html)
  } catch {
    return []
  }
}

async function fetchDailymotionReels(q: string, sort: string, signal: AbortSignal): Promise<ReelVideoItem[]> {
  try {
    const dmSort = sort === 'newest' ? 'recent' : sort === 'popular' ? 'visited' : 'relevance'
    const params = new URLSearchParams({
      search: q,
      fields: 'id,title,owner.screenname,views_total,duration,thumbnail_480_url,url',
      limit: '20',
      sort: dmSort,
      shorter_than: '4',
    })
    const response = await fetch(`https://api.dailymotion.com/videos?${params.toString()}`, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(6_000)]),
      headers: { accept: 'application/json' },
    })
    if (!response.ok) return []
    const data = (await response.json()) as {
      list?: Array<{
        id?: string
        title?: string
        'owner.screenname'?: string
        views_total?: number
        duration?: number
        thumbnail_480_url?: string
        url?: string
      }>
    }

    const items: ReelVideoItem[] = []
    for (const v of data.list ?? []) {
      if (!v.id || !v.thumbnail_480_url) continue
      items.push({
        id: `dm-${v.id}`,
        title: v.title?.trim() || q,
        channel: v['owner.screenname']?.trim() || 'Dailymotion',
        provider: 'Dailymotion',
        viewsText: formatCompactViews(v.views_total),
        durationText: formatDurationSec(v.duration),
        thumbnail: v.thumbnail_480_url,
        embedUrl: `https://geo.dailymotion.com/player.html?video=${encodeURIComponent(v.id)}`,
        watchUrl: v.url || `https://www.dailymotion.com/video/${v.id}`,
      })
    }
    return items
  } catch {
    return []
  }
}

export async function GET(request: Request) {
  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  }
  if (!hasPlatformAccess(user) || !isTrustedSameOriginRead(request)) {
    return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  }
  const rl = await consumeRateLimit('reels-search', user.id, 30, 60)
  if (rl.status === 'limited') {
    return NextResponse.json({ error: 'Rate limit reached.' }, { status: 429 })
  }
  if (rl.status === 'unavailable') {
    return NextResponse.json({ error: 'Rate limiting unavailable.' }, { status: 503 })
  }

  const { searchParams } = new URL(request.url)
  const q = (searchParams.get('q') ?? '').trim().slice(0, 120)
  if (!q) {
    return NextResponse.json({ error: 'Search query is required.' }, { status: 400 })
  }

  const sortRaw = searchParams.get('sort') ?? 'popular'
  const source = searchParams.get('source') ?? 'all'

  try {
    const tasks: Promise<ReelVideoItem[]>[] = []
    if (source === 'all' || source === 'youtube') {
      tasks.push(fetchYouTubeReels(q, sortRaw, request.signal))
    }
    if (source === 'all' || source === 'dailymotion') {
      tasks.push(fetchDailymotionReels(q, sortRaw, request.signal))
    }

    const batches = await Promise.all(tasks)
    const reels = batches.flat()

    return NextResponse.json(
      {
        reels,
        query: q,
        sort: sortRaw,
        source,
        indexedSourcesCount: 100_018,
      },
      { headers: { 'Cache-Control': 'private, max-age=120' } },
    )
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Reels search failed.'
    return NextResponse.json({ error: message }, { status: 502 })
  }
}
