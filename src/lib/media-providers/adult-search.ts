import type { AdultSearchParams } from '@/lib/media-providers/adult-search-options'
import { GET as searchEporner } from '@/app/api/media/eporner/route'
import type { Video, VideoSort } from '@/app/workspace/video/search/AdultVideoSearch'
import type { ProviderStatus } from '@/app/workspace/video/search/VideoSearchStudioClient'

function singleParam(value: string | string[] | undefined): string {
  if (typeof value === 'string') return value.trim()
  if (Array.isArray(value) && typeof value[0] === 'string') return value[0].trim()
  return ''
}

export async function searchAdultCatalog({
  q,
  page: pageParam,
  sort: sortParam,
  country: countryParam,
  language: languageParam,
  resolution: resolutionParam,
}: AdultSearchParams) {
  const term = typeof q === 'string' ? q.trim().slice(0, 120) : ''
  const requestedPage = typeof pageParam === 'string' ? Number(pageParam) : 1
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 && requestedPage < Math.floor(Number.MAX_SAFE_INTEGER / 50) ? requestedPage : 1
  const sorts: VideoSort[] = ['views', 'newest', 'trending-week', 'trending-month', 'top-rated', 'longest', 'shortest']
  const sort: VideoSort = typeof sortParam === 'string' && sorts.includes(sortParam as VideoSort)
    ? sortParam as VideoSort
    : 'views'
  const rawCountry = singleParam(countryParam)
  const country = rawCountry && rawCountry.toLowerCase() !== 'all' ? rawCountry.toUpperCase() : 'all'
  const rawLanguage = singleParam(languageParam)
  const language = rawLanguage && rawLanguage.toLowerCase() !== 'all' ? rawLanguage.toLowerCase() : 'all'
  const rawResolution = singleParam(resolutionParam)
  const resolution = rawResolution && rawResolution.toLowerCase() !== 'all' ? rawResolution.toLowerCase() : 'all'

  const results: Video[] = []
  const unavailable: string[] = []
  const status: ProviderStatus = {
    name: 'Eporner',
    status: 'configured',
    message: 'Official keyless search API; playback opens on the Eporner website.',
  }
  let hasMore = false

  if (term) {
    const params = new URLSearchParams({ q: term, page: String(page), sort })
    if (country !== 'all') params.set('country', country)
    if (language !== 'all') params.set('language', language)
    if (resolution !== 'all') params.set('resolution', resolution)
    try {
      const response = await searchEporner(new Request('http://localhost/?' + params))
      if (!response.ok) {
        status.status = response.status === 429 ? 'rate-limited' : response.status === 401 ? 'authentication-failed' : 'unavailable'
        const payload = await response.json().catch(() => null) as { error?: string } | null
        throw new Error(payload?.error || 'Eporner could not complete the search.')
      }
      const payload = await response.json() as { items: Omit<Video, 'source'>[]; hasMore?: boolean }
      const seen = new Set<string>()
      for (const item of payload.items) {
        if (seen.has(item.id)) continue
        seen.add(item.id)
        results.push({ ...item, source: 'Eporner' })
      }
      hasMore = payload.hasMore === true
      status.status = 'operational'
      status.message = `${results.length} results returned for this page.`
    } catch (error) {
      unavailable.push('Eporner')
      if (status.status === 'configured') status.status = 'unavailable'
      status.message = error instanceof Error ? error.message : 'Eporner could not complete the search.'
    }
  }

  return { term, page, sort, country, language, resolution, results, unavailable, providerStatuses: [status], hasMore }
}
