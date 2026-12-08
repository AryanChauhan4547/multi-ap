import { NextResponse } from 'next/server'
import { isTrustedSameOriginRead } from '@/lib/http-security'
import { queryTrendingFeed, type TrendingSectionKey } from '@/lib/image-engine/trending'
import { getTruthfulSourceMetrics } from '@/lib/image-engine/source-registry'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const VALID_SECTIONS = new Set<TrendingSectionKey>([
  'trending_now',
  'today',
  'yesterday',
  'last_7_days',
  'last_30_days',
  'latest_uploads',
  'high_res_trending',
])

export async function GET(request: Request) {
  if (!isTrustedSameOriginRead(request)) {
    return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  }

  const startedAt = Date.now()
  const { searchParams } = new URL(request.url)
  const rawSection = (searchParams.get('section') ?? 'trending_now').trim().toLowerCase() as TrendingSectionKey
  const section: TrendingSectionKey = VALID_SECTIONS.has(rawSection) ? rawSection : 'trending_now'
  const page = Math.max(1, Number(searchParams.get('page') ?? 1) || 1)
  const pageSize = Math.max(1, Math.min(50, Number(searchParams.get('pageSize') ?? 50) || 50))
  const tzOffset = Number(searchParams.get('tzOffset') ?? 0) || 0
  const rawQuality = (searchParams.get('quality') ?? 'all').trim().toLowerCase()
  const quality =
    rawQuality === '720p' ||
    rawQuality === '1080p' ||
    rawQuality === '2k' ||
    rawQuality === '4k' ||
    rawQuality === '8k'
      ? rawQuality
      : 'all'
  const category = (searchParams.get('category') ?? 'all').trim().toLowerCase()
  const excludeParam = (searchParams.get('excludeIds') ?? '').trim()
  const excludeIds = excludeParam ? excludeParam.split(',').filter(Boolean).slice(0, 300) : []

  try {
    const [feed, sourceMetrics] = await Promise.all([
      queryTrendingFeed({
        section,
        page,
        pageSize,
        tzOffsetMinutes: tzOffset,
        quality,
        category,
        excludeIds,
      }),
      getTruthfulSourceMetrics(),
    ])

    return NextResponse.json(
      {
        ...feed,
        elapsedMs: Date.now() - startedAt,
        sourceMetrics,
      },
      { headers: { 'Cache-Control': 'private, max-age=30' } },
    )
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Trending feed unavailable.'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
