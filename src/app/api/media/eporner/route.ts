import { NextResponse } from 'next/server'
import { z } from 'zod'
import { hasPlatformAccess, isOwnerAccount } from '@/lib/access-control'
import { getCurrentUser } from '@/lib/current-user'
import { consumeRateLimit } from '@/lib/rate-limit'

const pageSize = 50
const origin = 'https://www.eporner.com'
const headers = { 'Cache-Control': 'private, no-store' }
const catalog = z.object({
  total_pages: z.number().int().nonnegative().optional(),
  videos: z.array(z.object({
    id: z.string().regex(/^[A-Za-z0-9]{11}$/),
    title: z.string(),
    url: z.string(),
    embed: z.string(),
    views: z.number().int().nonnegative().optional().catch(undefined),
    rate: z.union([z.string(), z.number()]).optional().catch(undefined),
    default_thumb: z.object({ src: z.string() }).nullish(),
  })),
})

export async function GET(request: Request) {
  const user = await getCurrentUser()
  if (!user || !hasPlatformAccess(user) || !(isOwnerAccount(user) || user.role === 'ADMIN') || !user.ageConsentGiven) {
    return NextResponse.json({ error: 'Restricted video source.' }, { status: 403, headers })
  }

  const params = new URL(request.url).searchParams
  const page = Number(params.get('page') ?? '1')
  if (!Number.isSafeInteger(page) || page < 1 || page > Math.floor(Number.MAX_SAFE_INTEGER / pageSize)) {
    return NextResponse.json({ error: 'Invalid page.' }, { status: 400, headers })
  }
  const sort = params.get('sort')
  const order = sort === 'rating' ? 'top-rated' : sort === 'newest' ? 'latest' : 'most-popular'
  const query = params.get('q')?.trim()
  if (!query || query.length > 120) {
    return NextResponse.json({ error: 'Enter a video name of 1–120 characters.' }, { status: 400, headers })
  }

  const quota = await consumeRateLimit('eporner-catalog', user.id, 12, 60)
  if (quota.status !== 'ok') {
    const limited = quota.status === 'limited'
    return NextResponse.json(
      { error: limited ? 'Search limit reached. Try again in a minute.' : 'Search is temporarily unavailable.' },
      { status: limited ? 429 : 503, headers },
    )
  }

  const upstream = new URL('/api/v2/video/search/', origin)
  upstream.search = new URLSearchParams({ query, per_page: String(pageSize), page: String(page), thumbs: 'default', order, format: 'json', gay: '1' }).toString()
  try {
    const response = await fetch(upstream, {
      next: { revalidate: 300 },
      redirect: 'error',
      headers: { 'User-Agent': 'OmniAI Studio' },
      signal: AbortSignal.timeout(8000),
    })
    if (response.ok) {
      const result = catalog.safeParse(await response.json())
      if (result.success) {
        const items = result.data.videos.slice(0, pageSize).flatMap(({ id, title, url, embed, views, rate, default_thumb: image }, index) => {
          if (!url.startsWith(origin + '/video-' + id + '/') || embed !== origin + '/embed/' + id + '/') return []
          const rating = rate === undefined || rate === '' ? NaN : Number(rate)
          return [{ id, title, url, views, popularityRank: order === 'most-popular' ? (page - 1) * pageSize + index + 1 : undefined,
            rating: rating >= 0 && rating <= 5 ? rating : undefined, preview: embed, thumbnail: image && /^https:\/\/[a-z0-9.-]+\//i.test(image.src) ? image.src : null }]
        })
        return NextResponse.json({ items, hasMore: page < (result.data.total_pages ?? page) }, { headers })
      }
    }
  } catch {
    // Return a generic error when the upstream service cannot be reached.
  }
  return NextResponse.json({ error: 'Eporner search is temporarily unavailable. Try again later.' }, { status: 502, headers })
}
