import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/current-user'
import { hasPlatformAccess } from '@/lib/access-control'
import { isTrustedSameOriginRead } from '@/lib/http-security'
import { consumeRateLimit, getClientAddress } from '@/lib/rate-limit'
import { getExternalImageSearchLinks, getResearchMediaAvailability, resolveImageSubject, searchResearchMedia, searchResearchMediaPage } from '@/lib/research-media'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  if (!isTrustedSameOriginRead(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })

  const user = await getCurrentUser()
  if (user && !hasPlatformAccess(user)) return NextResponse.json({ error: 'An active subscription or trial is required.' }, { status: 402 })

  // Public media retrieval is intentionally available without an AI account. Keep
  // it same-origin and rate-limited; authenticated users use their account bucket.
  const identity = user ? user.id : getClientAddress(request.headers)
  if (!identity) return NextResponse.json({ error: 'Public media search is unavailable from this network.' }, { status: 503 })
  const rl = await consumeRateLimit(user ? 'research-media' : 'public-research-media', identity, user ? 300 : 60, 3600)
  if (rl.status === 'limited') return NextResponse.json({ error: 'Media search limit reached.' }, { status: 429 })
  if (rl.status === 'unavailable') return NextResponse.json({ error: 'Rate limiting unavailable.' }, { status: 503 })

  const { searchParams } = new URL(request.url)
  const q = (searchParams.get('q') ?? '').trim().slice(0, 140)
  const kindRaw = searchParams.get('kind')
  const kind = kindRaw === 'image' || kindRaw === 'video' ? kindRaw : 'all'
  const offset = Math.max(0, Math.min(500, Number(searchParams.get('offset') ?? 0) || 0))
  const limit = Math.max(4, Math.min(30, Number(searchParams.get('limit') ?? 16) || 16))

  // Accept expandedQueries param (comma-separated) or auto-expand
  const expandedQueriesParam = searchParams.get('expandedQueries')
  const expandedQueries = expandedQueriesParam
    ? expandedQueriesParam.split(',').map(q => q.trim()).filter(Boolean)
    : undefined

  if (!q) return NextResponse.json({ error: 'Query is required.' }, { status: 400 })
  if (kind === 'image' && searchParams.get('view') === 'subject') {
    return NextResponse.json({ subject: await resolveImageSubject(q, request.signal) })
  }
  const gallery = kind === 'image' && searchParams.get('view') === 'gallery'
  if (kind === 'image' && (searchParams.get('mode') === 'native' || searchParams.has('cursor'))) {
    const cursor = searchParams.get('cursor')
    const pageResult = await searchResearchMediaPage(q, request.signal, { cursor, gallery })
    return NextResponse.json({
      ...pageResult,
      providers: getResearchMediaAvailability(),
      externalSearch: getExternalImageSearchLinks(q),
    }, { headers: { 'Cache-Control': 'no-store' } })
  }
  const media = await searchResearchMedia(q, request.signal, { kind, limit, offset, expandedQueries, gallery, useCache: offset === 0 })
  const providerPageSize = gallery ? Math.min(limit, 20) : Math.max(2, Math.ceil(limit / 7))
  return NextResponse.json({
    media,
    offset,
    limit,
    nextOffset: offset + providerPageSize,
    hasMore: media.length >= limit,
    providers: getResearchMediaAvailability(),
    ...(kind === 'video' ? {} : { externalSearch: getExternalImageSearchLinks(q) }),
  })
}
