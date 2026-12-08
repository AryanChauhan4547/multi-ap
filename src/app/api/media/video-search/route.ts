import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/current-user'
import { hasPlatformAccess, isOwnerAccount, hasAgeConsent } from '@/lib/access-control'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { consumeRateLimit } from '@/lib/rate-limit'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { videoSearchProviders } from '@/lib/media-providers/video-search'
import { recordAgeAudit, getClientIpHash } from '@/lib/age-verification'
import { VideoSearchResult } from '@/lib/media-providers/types'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const searchSchema = z.object({
  query: z.string().trim().min(1).max(500),
  safeSearch: z.enum(['strict', 'moderate', 'off']).optional(),
  maxResults: z.number().int().min(1).max(50).optional(),
  duration: z.enum(['short', 'medium', 'long']).optional(),
  quality: z.enum(['any', 'hd', '4k']).optional(),
  source: z.enum(['youtube', 'vimeo', 'dailymotion', 'all']).optional(),
  pageToken: z.string().optional(),
}).strict()

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status })
}

export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user) return jsonError('Authentication required.', 401)
  if (!hasPlatformAccess(user)) return jsonError('An active subscription or trial is required.', 402)
  if (!isTrustedSameOrigin(request)) return jsonError('Request origin rejected.', 403)

  const rateLimitResult = (await consumeRateLimit('video-search', user.id, 30, 60)) as { status: string } | boolean
  if ((typeof rateLimitResult === 'boolean' ? !rateLimitResult : rateLimitResult.status !== 'ok')) {
    const limited = (typeof rateLimitResult === 'boolean' ? !rateLimitResult : rateLimitResult.status === 'limited')
    return jsonError(limited ? 'Video search limit reached. Try again later.' : 'Rate limiting unavailable.', limited ? 429 : 503)
  }

  const body = await readBoundedJsonRequest(request, 8000)
  if (!body.ok) return jsonError('Invalid request body.', 400)

  const parsed = searchSchema.safeParse(body.value)
  if (!parsed.success) return jsonError('Provide a valid query.', 400)

  const isOwner = isOwnerAccount(user)
  const hasConsent = hasAgeConsent(user)

  // Determine safeSearch default
  let safeSearch = parsed.data.safeSearch
  if (!safeSearch) {
    if (isOwner && hasConsent) {
      safeSearch = 'off'
    } else {
      safeSearch = 'moderate'
    }
  }

  // If user explicitly requests safeSearch=off, verify they have consent
  if (safeSearch === 'off' && !(isOwner && hasConsent)) {
    await recordAgeAudit(user.id, 'attempted_access', 'video_search', getClientIpHash(request), request.headers.get('user-agent') || 'unknown')
    return jsonError('Age verification required for unrestricted search.', 403)
  }

  const searchRequest = {
    query: parsed.data.query,
    safeSearch,
    maxResults: parsed.data.maxResults,
    duration: parsed.data.duration,
    quality: parsed.data.quality,
    source: parsed.data.source,
    pageToken: parsed.data.pageToken,
  }

  // Search across providers
  const providersToSearch = parsed.data.source && parsed.data.source !== 'all'
    ? videoSearchProviders.filter(p => p.key === parsed.data.source)
    : videoSearchProviders

  const allResults = await Promise.all(
    providersToSearch.map(provider => provider.search(searchRequest))
  )

  // Merge and deduplicate results
  const mergedResults: VideoSearchResult[] = []
  const seenIds = new Set<string>()

  for (const { results } of allResults) {
    for (const result of results) {
      const uniqueId = `${result.source}:${result.id}`
      if (!seenIds.has(uniqueId)) {
        seenIds.add(uniqueId)
        mergedResults.push(result)
      }
    }
  }

  // Apply content rating filter for safeSearch !== 'off'
  let filteredResults = mergedResults
  if (safeSearch !== 'off') {
    const blockedRatings = safeSearch === 'strict' ? ['mature', 'adult'] : ['adult']
    filteredResults = mergedResults.filter(r => !blockedRatings.includes(r.contentRating))
  }

  return NextResponse.json({
    results: filteredResults,
    nextPageToken: allResults[0]?.nextPageToken,
    safeSearch,
    totalResults: mergedResults.length,
    filteredCount: mergedResults.length - filteredResults.length,
  })
}