import { NextResponse } from 'next/server'
import { z } from 'zod'
import { hasPlatformAccess, isOwnerAccount } from '@/lib/access-control'
import { getCurrentUser } from '@/lib/current-user'

const catalog = z.object({
  result: z.object({
    status: z.union([z.literal(200), z.literal('200')]),
    items: z.array(z.object({
      content_id: z.string(),
      title: z.string(),
      URL: z.string().nullish(),
      affiliateURL: z.string().nullish(),
      imageURL: z.object({ list: z.string().nullish() }).nullish(),
      sampleMovieURL: z.object({
        size_720_480: z.string().optional(),
        size_560_360: z.string().optional(),
        size_476_306: z.string().optional(),
      }).optional(),
    })).nullish(),
  }),
})

function previewUrl(value: string) {
  try {
    const url = new URL(value)
    if (
      ['https://www.dmm.co.jp', 'https://www.dmm.com'].includes(url.origin)
      && !url.username && !url.password
      && url.pathname === '/service/digitalapi/-/html5_player/'
    ) return url.href
  } catch {
    // Ignore malformed preview URLs.
  }
  return null
}

function listingUrl(value: string | null | undefined) {
  if (!value) return null
  try {
    const url = new URL(value)
    const allowedHosts = ['www.dmm.co.jp', 'www.dmm.com', 'video.dmm.co.jp', 'al.dmm.co.jp']
    if (url.protocol === 'https:' && !url.port && !url.username && !url.password && allowedHosts.includes(url.hostname)) {
      return url.href
    }
  } catch {
    // Ignore malformed catalog links.
  }
  return null
}

export async function GET(request: Request) {
  const headers = { 'Cache-Control': 'private, no-store' }
  const user = await getCurrentUser()
  if (!user || !hasPlatformAccess(user) || !(isOwnerAccount(user) || user.role === 'ADMIN') || !user.ageConsentGiven) {
    return NextResponse.json({ error: 'Restricted video source.' }, { status: 403, headers })
  }

  const params = new URL(request.url).searchParams
  const page = Number(params.get('page') ?? '1')
  if (!Number.isSafeInteger(page) || page < 1 || page > Math.floor(Number.MAX_SAFE_INTEGER / 50)) {
    return NextResponse.json({ error: 'Invalid page.' }, { status: 400, headers })
  }
  const keyword = params.get('q')?.trim()
  if (!keyword || keyword.length > 120) {
    return NextResponse.json({ error: 'Enter a search term of 1–120 characters.' }, { status: 400, headers })
  }

  const apiId = process.env.FANZA_API_ID?.trim()
  const affiliateId = process.env.FANZA_AFFILIATE_ID?.trim()
  if (!apiId || !affiliateId) {
    return NextResponse.json({ error: 'FANZA search requires server-side API and affiliate IDs.' }, { status: 503, headers })
  }

  const upstream = new URL('https://api.dmm.com/affiliate/v3/ItemList')
  upstream.search = new URLSearchParams({
    api_id: apiId, affiliate_id: affiliateId, site: 'FANZA', service: 'digital',
    floor: 'videoa', keyword, hits: '50', offset: String((page - 1) * 50 + 1), output: 'json',
  }).toString()

  try {
    const response = await fetch(upstream, { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(8000) })
    if (response.ok) {
      const parsed = catalog.safeParse(await response.json())
      if (parsed.success) {
        const items = (parsed.data.result.items ?? []).map((item) => ({
          id: item.content_id,
          title: item.title,
          url: listingUrl(item.URL) ?? listingUrl(item.affiliateURL),
          thumbnail: item.imageURL?.list?.startsWith('https://pics.dmm.co.jp/') ? item.imageURL.list : null,
          preview: Object.values(item.sampleMovieURL ?? {}).map(previewUrl).find(Boolean) ?? null,
        }))
        return NextResponse.json({ items, hasMore: (parsed.data.result.items?.length ?? 0) >= 50 }, { headers })
      }
    }
  } catch {
    // Keep upstream URLs and credentials out of error responses.
  }

  return NextResponse.json({ error: 'FANZA could not complete the search. Check the server credentials or try again later.' }, { status: 502, headers })
}
