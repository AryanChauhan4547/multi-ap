import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/current-user'
import { hasPlatformAccess, isOwnerAccount } from '@/lib/access-control'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { consumeRateLimit } from '@/lib/rate-limit'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { unifiedSearch, isVideoProviderConfigured } from '@/lib/video-providers'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const searchSchema = z.object({
  query: z.string().trim().min(1).max(500),
  maxResults: z.number().int().min(1).max(50).optional(),
  orderBy: z.enum(['relevance', 'date', 'viewCount', 'rating']).optional(),
  duration: z.enum(['short', 'medium', 'long']).optional(),
  safeSearch: z.enum(['strict', 'moderate', 'none']).optional(),
  providers: z.array(z.enum(['youtube', 'vimeo', 'dailymotion'])).optional(),
  pageToken: z.string().optional(),
}).strict()

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status })
}

function resolveSafeSearch(value: string | null | undefined, allowUnfiltered: boolean) {
  if (value === 'strict') return 'strict'
  if (value === 'none' && allowUnfiltered) return 'none'
  return 'moderate'
}

export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user) return jsonError('Authentication required.', 401)
  if (!hasPlatformAccess(user)) return jsonError('An active subscription or trial is required.', 402)
  if (!isTrustedSameOrigin(request)) return jsonError('Request origin rejected.', 403)

  const rateLimitResult = await consumeRateLimit('video-search', user.id, 60, 3600)
  if (rateLimitResult.status === 'limited') return jsonError('Search limit reached. Try again later.', 429)
  if (rateLimitResult.status === 'unavailable') return jsonError('Rate limiting is temporarily unavailable.', 503)

  const body = await readBoundedJsonRequest(request, 8_000)
  if (!body.ok) return jsonError('Invalid request body.', 400)

  const parsed = searchSchema.safeParse(body.value)
  if (!parsed.success) return jsonError('Provide a valid search query.', 400)

  const { query, maxResults, orderBy, duration, safeSearch, providers, pageToken } = parsed.data

  // Admin/owner can disable safeSearch, regular users always get moderate+
  const effectiveSafeSearch = resolveSafeSearch(safeSearch, isOwnerAccount(user) && user.ageConsentGiven)

  // Check which providers are configured
  const providerOptions: ('youtube' | 'vimeo' | 'dailymotion')[] = ['youtube', 'vimeo', 'dailymotion']
  const availableProviders = providerOptions.filter(
    p => !providers?.length || providers.includes(p)
  )

  const configuredProviders: string[] = []
  for (const providerKey of availableProviders) {
    if (await isVideoProviderConfigured(providerKey)) {
      configuredProviders.push(providerKey)
    }
  }

  if (configuredProviders.length === 0) {
    return jsonError('No video search providers configured. Add API keys in admin settings.', 503)
  }

  try {
    const result = await unifiedSearch(query, {
      maxResults,
      orderBy,
      duration,
      safeSearch: effectiveSafeSearch,
      pageToken,
    }, configuredProviders)

    if (result.providers.length === 0) {
      return jsonError('Video search providers could not complete the request. Check the provider API key and quota.', 502)
    }

    return NextResponse.json({
      videos: result.videos,
      totalResults: result.totalResults,
      providers: result.providers,
      query,
      safeSearchUsed: effectiveSafeSearch,
    })
  } catch (error) {
    console.error('Video search error:', error)
    return jsonError(error instanceof Error ? error.message : 'Search failed', 500)
  }
}

export async function GET(request: Request) {
  const user = await getCurrentUser()
  if (!user) return jsonError('Authentication required.', 401)
  if (!hasPlatformAccess(user)) return jsonError('An active subscription or trial is required.', 402)

  const url = new URL(request.url)
  const query = url.searchParams.get('q')
  const maxResults = url.searchParams.get('maxResults')
  const orderBy = url.searchParams.get('orderBy')
  const duration = url.searchParams.get('duration')
  const safeSearch = url.searchParams.get('safeSearch')
  const providers = url.searchParams.get('providers')?.split(',').filter(Boolean)
  const pageToken = url.searchParams.get('pageToken')

  if (!query?.trim()) return jsonError('Query parameter "q" is required.', 400)

  const effectiveSafeSearch = resolveSafeSearch(safeSearch, isOwnerAccount(user) && user.ageConsentGiven)

  const providerOptions: ('youtube' | 'vimeo' | 'dailymotion')[] = ['youtube', 'vimeo', 'dailymotion']
  const availableProviders: string[] = providers && providers.length > 0
    ? providers.filter(p => providerOptions.includes(p as any))
    : providerOptions

  const configuredProviders: string[] = []
  for (const providerKey of availableProviders) {
    if (await isVideoProviderConfigured(providerKey)) {
      configuredProviders.push(providerKey)
    }
  }

  if (configuredProviders.length === 0) {
    return jsonError('No video search providers configured. Add API keys in admin settings.', 503)
  }

  try {
    const result = await unifiedSearch(query, {
      maxResults: maxResults ? parseInt(maxResults) : undefined,
      orderBy: orderBy as any,
      duration: duration as any,
      safeSearch: effectiveSafeSearch,
      pageToken: pageToken || undefined,
    }, configuredProviders)

    if (result.providers.length === 0) {
      return jsonError('Video search providers could not complete the request. Check the provider API key and quota.', 502)
    }

    return NextResponse.json({
      videos: result.videos,
      totalResults: result.totalResults,
      providers: result.providers,
      query,
      safeSearchUsed: effectiveSafeSearch,
    })
  } catch (error) {
    console.error('Video search error:', error)
    return jsonError(error instanceof Error ? error.message : 'Search failed', 500)
  }
}