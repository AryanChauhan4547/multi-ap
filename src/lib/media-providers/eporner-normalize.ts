import { epornerListingUrl, epornerPlayerUrl, epornerThumbnailUrl } from './eporner-player.ts'
import {
  countrySearchKeyword,
  languageSearchKeyword,
  resolutionSearchKeyword,
  type AdultVideoSearchResult,
} from './adult-search-options.ts'

export type EpornerCatalogEntry = {
  id: string
  title: string
  keywords?: string | null
  url?: string | null
  embed?: string | null
  views?: number
  rate?: string | number
  length_sec?: number
  added?: string | null
  default_thumb?: { src: string } | null
  thumbs?: { src: string }[]
}

export type EpornerSearchFilters = {
  country?: string
  language?: string
  resolution?: string
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function containsKeyword(text: string, keyword: string): boolean {
  const pattern = new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRegExp(keyword)}($|[^\\p{L}\\p{N}])`, 'iu')
  return pattern.test(text)
}

function normalizeActiveCode(value: string | undefined, casing: 'upper' | 'lower'): string | null {
  const trimmed = value?.trim()
  if (!trimmed || trimmed.toLowerCase() === 'all') return null
  return casing === 'upper' ? trimmed.toUpperCase() : trimmed.toLowerCase()
}

function formatResolutionFilter(resolution?: string): string | null {
  const key = resolutionSearchKeyword(resolution)
  if (!key) return null
  if (key === '4k') return '4K'
  if (key === 'hd') return 'HD'
  return key
}

function inferResolution(title: string, keywords: string | null | undefined, requestedResolution?: string): string | null {
  const text = `${title} ${keywords ?? ''}`
  if (/\b(?:4k|2160p)\b/i.test(text)) return '4K'
  if (/\b1440p\b/i.test(text)) return '1440p'
  if (/\b1080p\b/i.test(text)) return '1080p'
  if (/\b720p\b/i.test(text)) return '720p'
  if (/\bhd\b/i.test(text)) return 'HD'
  return formatResolutionFilter(requestedResolution)
}

export function buildEpornerSearchUrl(
  query: string,
  page: number,
  sort: string,
  filters?: EpornerSearchFilters,
): URL {
  const orders: Record<string, string> = {
    views: 'most-popular',
    newest: 'latest',
    'trending-week': 'top-weekly',
    'trending-month': 'top-monthly',
    'top-rated': 'top-rated',
    longest: 'longest',
    shortest: 'shortest',
  }
  const order = orders[sort] ?? orders.views
  const extraKeywords: string[] = []
  for (const candidate of [
    countrySearchKeyword(filters?.country),
    languageSearchKeyword(filters?.language),
    resolutionSearchKeyword(filters?.resolution),
  ]) {
    if (!candidate) continue
    if (containsKeyword(query, candidate)) continue
    if (extraKeywords.some((added) => added.toLowerCase() === candidate.toLowerCase())) continue
    extraKeywords.push(candidate)
  }
  const finalQuery = extraKeywords.length > 0 ? `${query.trim()} ${extraKeywords.join(' ')}`.trim() : query
  const searchParams = new URLSearchParams({
    query: finalQuery,
    per_page: '50',
    page: String(page),
    thumbsize: 'big',
    order,
    format: 'json',
    gay: '0',
  })
  if (resolutionSearchKeyword(filters?.resolution)) {
    searchParams.set('lq', '0')
  }
  const url = new URL('/api/v2/video/search/', 'https://www.eporner.com')
  url.search = searchParams.toString()
  return url
}

export function normalizeEpornerCatalogEntries(
  entries: EpornerCatalogEntry[],
  page: number,
  sort: string,
  filters?: EpornerSearchFilters,
): AdultVideoSearchResult[] {
  const seen = new Set<string>()
  const results: AdultVideoSearchResult[] = []
  const countryCode = normalizeActiveCode(filters?.country, 'upper')
  const languageCode = normalizeActiveCode(filters?.language, 'lower')

  entries.slice(0, 50).forEach((entry, index) => {
    const listing = epornerListingUrl(entry.url, entry.id)
    if (!listing || seen.has(entry.id)) return
    seen.add(entry.id)

    const rating = entry.rate === undefined || (typeof entry.rate === 'string' && !entry.rate.trim())
      ? Number.NaN
      : Number(entry.rate)
    const thumbnail = epornerThumbnailUrl(entry.default_thumb?.src)
    const addedDate = typeof entry.added === 'string' ? entry.added.match(/^(\d{4}-\d{2}-\d{2})(?:[ T].*)?$/)?.[1] : undefined
    const parsedDate = addedDate ? new Date(`${addedDate}T00:00:00Z`) : null
    const uploadDate = parsedDate && Number.isFinite(parsedDate.getTime()) && parsedDate.toISOString().slice(0, 10) === addedDate
      ? addedDate
      : null
    const thumbnails = Array.from(new Set(
      [thumbnail, ...(entry.thumbs ?? []).map((item) => epornerThumbnailUrl(item.src))]
        .filter((value): value is string => Boolean(value)),
    )).slice(0, 15)

    results.push({
      id: entry.id,
      title: entry.title,
      url: listing,
      preview: epornerPlayerUrl(entry.embed, entry.id),
      thumbnail,
      thumbnails,
      source: 'Eporner',
      views: entry.views,
      duration: entry.length_sec,
      popularityRank: sort === 'newest' ? undefined : (page - 1) * 50 + index + 1,
      rating: rating >= 0 && rating <= 5 ? rating : undefined,
      countryCode,
      languageCode,
      resolution: inferResolution(entry.title, entry.keywords, filters?.resolution),
      uploadDate,
    })
  })

  return results
}
