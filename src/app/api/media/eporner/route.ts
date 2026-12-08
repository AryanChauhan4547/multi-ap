import { NextResponse } from 'next/server'
import { z } from 'zod'
import { hasPlatformAccess, isOwnerAccount } from '@/lib/access-control'
import { getCurrentUser } from '@/lib/current-user'
import { epornerOrigin } from '@/lib/media-providers/eporner-player'
import { fetchEpornerCatalog } from '@/lib/media-providers/eporner-fetch'
import { buildEpornerSearchUrl, normalizeEpornerCatalogEntries } from '@/lib/media-providers/eporner-normalize'
import { consumeRateLimit } from '@/lib/rate-limit'

let retryAfter = 0

const pageSize = 50
const headers = { 'Cache-Control': 'private, no-store' }
const video = z.object({
  id: z.string().regex(/^[A-Za-z0-9]{11}$/),
  title: z.string().trim().min(1),
  keywords: z.string().nullish().catch(undefined),
  url: z.string().nullish().catch(undefined),
  views: z.number().int().nonnegative().optional().catch(undefined),
  rate: z.union([z.string(), z.number()]).optional().catch(undefined),
  length_sec: z.number().int().nonnegative().optional().catch(undefined),
  added: z.string().nullish().catch(undefined),
  default_thumb: z.object({ src: z.string() }).nullish().catch(undefined),
  thumbs: z.array(z.object({ src: z.string() })).optional().catch(undefined),
})
const catalog = z.object({
  total_pages: z.number().int().nonnegative().optional().catch(undefined),
  videos: z.array(z.unknown()),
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
  const query = params.get('q')?.trim()
  if (!query || query.length > 120) {
    return NextResponse.json({ error: 'Enter a video name of 1–120 characters.' }, { status: 400, headers })
  }
  const rawCountry = params.get('country')?.trim()
  const country = rawCountry && rawCountry.toLowerCase() !== 'all' ? rawCountry.toUpperCase() : undefined
  const rawLanguage = params.get('language')?.trim()
  const language = rawLanguage && rawLanguage.toLowerCase() !== 'all' ? rawLanguage.toLowerCase() : undefined
  const rawResolution = params.get('resolution')?.trim()
  const resolution = rawResolution && rawResolution.toLowerCase() !== 'all' ? rawResolution.toLowerCase() : undefined
  const filters = { country, language, resolution }

  if (Date.now() < retryAfter) {
    return NextResponse.json({ error: 'Eporner recently timed out. The next attempt will run after a short pause.' }, { status: 503, headers })
  }

  const quota = await consumeRateLimit('eporner-catalog', user.id, 12, 60)
  if (quota.status !== 'ok') {
    const limited = quota.status === 'limited'
    return NextResponse.json(
      { error: limited ? 'Search limit reached. Try again in a minute.' : 'Search is temporarily unavailable.' },
      { status: limited ? 429 : 503, headers },
    )
  }

  const upstream = buildEpornerSearchUrl(query, page, sort ?? '', filters)
  if (upstream.origin !== epornerOrigin) {
    return NextResponse.json({ error: 'Invalid provider search URL.' }, { status: 500, headers })
  }
  try {
    const response = await fetchEpornerCatalog(upstream)
    if (response.ok) {
      const result = catalog.safeParse(await response.json())
      if (result.success) {
        const entries = result.data.videos.slice(0, pageSize).flatMap((entry) => {
          const parsed = video.safeParse(entry)
          return parsed.success ? [parsed.data] : []
        })
        const items = normalizeEpornerCatalogEntries(entries, page, sort ?? '', filters)
        if (result.data.videos.length && !items.length) {
          return NextResponse.json({ error: 'Eporner returned video entries without usable listing links.' }, { status: 502, headers })
        }
        return NextResponse.json({ items, hasMore: page < (result.data.total_pages ?? page) }, { headers })
      }
    }
  } catch (error) {
    if (error instanceof Error && (error.name === 'TimeoutError' || error instanceof AggregateError)) {
      retryAfter = Date.now() + 60_000
      return NextResponse.json({ error: 'Eporner could not be reached from the server. Please retry shortly.' }, { status: 504, headers })
    }
  }
  return NextResponse.json({ error: 'Eporner search is temporarily unavailable. Try again later.' }, { status: 502, headers })
}
