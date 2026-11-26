import { NextResponse } from 'next/server'
import { z } from 'zod'
import { hasPlatformAccess, isOwnerAccount } from '@/lib/access-control'
import { getCurrentUser } from '@/lib/current-user'
import { consumeRateLimit } from '@/lib/rate-limit'

const catalog = z.object({
  items: z.array(z.object({
    item: z.object({
      title: z.string(),
      url: z.string().nullish(),
      affiliateurl: z.string().nullish(),
    }),
  })),
})

function listingUrl(value: string | null | undefined) {
  if (!value) return null
  try {
    const url = new URL(value)
    if (['https://duga.jp', 'https://www.duga.jp', 'https://click.duga.jp'].includes(url.origin)
      && !url.username && !url.password) return url.href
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

  const appId = process.env.DUGA_APP_ID?.trim()
  const agentId = process.env.DUGA_AGENT_ID?.trim()
  if (!appId || !agentId) {
    return NextResponse.json({ error: 'DUGA search requires server-side application and agency IDs.' }, { status: 503, headers })
  }

  const quota = await consumeRateLimit('duga-catalog', appId, 45, 60)
  if (quota.status !== 'ok') {
    return NextResponse.json(
      { error: quota.status === 'limited' ? 'DUGA search limit reached. Try again in a minute.' : 'DUGA search is temporarily unavailable.' },
      { status: quota.status === 'limited' ? 429 : 503, headers },
    )
  }

  const upstream = new URL('https://affapi.duga.jp/search')
  upstream.search = new URLSearchParams({
    version: '1.2', appid: appId, agentid: agentId, bannerid: '01',
    format: 'json', adult: '1', keyword, hits: '50', offset: String((page - 1) * 50 + 1),
  }).toString()

  try {
    const response = await fetch(upstream, { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(8000) })
    if (response.ok) {
      const body = await response.json()
      const parsed = catalog.safeParse(body)
      if (parsed.success) {
        const items = parsed.data.items.slice(0, 50).flatMap(({ item }, index) => {
          const url = listingUrl(item.affiliateurl) ?? listingUrl(item.url)
          return url ? [{ id: String(index), title: item.title, url, preview: null }] : []
        })
        return NextResponse.json({ items, hasMore: parsed.data.items.length >= 50 }, { headers })
      }
    }
  } catch {
    // Keep upstream URLs and credentials out of error responses.
  }

  return NextResponse.json({ error: 'DUGA could not complete the search. Check the server IDs or try again later.' }, { status: 502, headers })
}
