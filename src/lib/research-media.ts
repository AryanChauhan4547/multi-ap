import { imageIdentity, imageSubjectWords, isStandaloneGalleryPhoto, matchesGalleryTitle, matchesLeadSubject } from './image-gallery.ts'

export type ResearchMediaProvider = 'Openverse' | 'Wikimedia Commons' | 'NASA' | 'The Met' | 'Art Institute of Chicago' | 'Brave Images' | 'Google Images'

export interface ResearchMedia {
  id: string
  kind: 'image' | 'video'
  title: string
  /** Inline preview URL. */
  url: string
  /** Original image file URL, when the provider supplies one. */
  fullUrl?: string
  posterUrl?: string
  mime?: string
  width?: number
  height?: number
  /** Canonical source page (or Pin) URL; previews link here. */
  source: string
  sourceLabel: string
  provider: ResearchMediaProvider
  creator?: string
  license?: string
  licenseUrl?: string
  attribution?: string
}

export function getExternalImageSearchLinks(query: string) {
  const clean = query.trim().slice(0, 140)
  return {
    googleImages: `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(clean)}`,
    pinterest: `https://www.pinterest.com/search/pins/?q=${encodeURIComponent(clean)}`,
  }
}

const EXPANSION_TEMPLATES = [
  '{query} cute',
  '{query} aesthetic',
  '{query} high quality',
  '{query} hd',
  '{query} wallpaper',
  '{query} photography',
] as const

export function expandQuery(query: string): string[] {
  const clean = query.trim().slice(0, 140)
  if (clean.length < 3) return [clean]

  const expanded = new Set<string>([clean])
  for (const template of EXPANSION_TEMPLATES) {
    expanded.add(template.replace('{query}', clean))
  }
  return Array.from(expanded).slice(0, 6)
}

export function getResearchMediaAvailability() {
  return {
    openverse: true,
    wikimedia: true,
    nasa: true,
    met: true,
    artic: true,
    googleImages: Boolean(process.env.GOOGLE_CUSTOM_SEARCH_API_KEY && process.env.GOOGLE_CSE_CX),
    braveImages: Boolean(process.env.BRAVE_SEARCH_API_KEY),
    pinterest: Boolean(process.env.BRAVE_SEARCH_API_KEY),
    externalGoogleImages: true,
    externalPinterest: true,
  }
}

function safeWebUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !url.username && !url.password
  } catch { return false }
}

function safeProviderUrl(value: unknown, host: string): value is string {
  if (!safeWebUrl(value)) return false
  return new URL(value).hostname === host || new URL(value).hostname.endsWith(`.${host}`)
}

function cleanText(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const cleaned = value.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n))).replace(/\s+/g, ' ').trim()
  return cleaned || undefined
}

function positiveNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined
}

export async function fetchJson(url: URL | string, signal: AbortSignal, headers?: HeadersInit) {
  const response = await fetch(url, {
    headers: { accept: 'application/json', ...Object.fromEntries(new Headers(headers).entries()) },
    signal: AbortSignal.any([signal, AbortSignal.timeout(7000)]),
  })
  if (!response.ok) throw new Error(`Provider returned HTTP ${response.status}`)
  return response.json() as Promise<Record<string, any>>
}

export interface ProviderCaptchaChallenge {
  required: boolean
  supported: boolean
  provider: string
  challengeUrl?: string
  message?: string
}

export type ProviderFetchStatus =
  | { ok: true; data: Record<string, any> }
  | { ok: false; kind: 'quota_exhausted' | 'captcha' | 'error'; message: string; captcha?: ProviderCaptchaChallenge }

export async function fetchJsonDetailed(
  provider: string,
  url: URL | string,
  signal: AbortSignal,
  headers?: HeadersInit,
): Promise<ProviderFetchStatus> {
  try {
    const response = await fetch(url, {
      headers: { accept: 'application/json', ...Object.fromEntries(new Headers(headers).entries()) },
      signal: AbortSignal.any([signal, AbortSignal.timeout(7000)]),
    })
    const text = await response.text()
    let parsed: Record<string, any> | undefined
    try { parsed = text ? JSON.parse(text) as Record<string, any> : undefined } catch { parsed = undefined }

    if (response.ok) {
      if (parsed && parsed.captcha_required === true) {
        const challengeUrl = safeWebUrl(parsed.challenge_url) ? parsed.challenge_url : undefined
        return {
          ok: false,
          kind: 'captcha',
          message: cleanText(parsed.message) ?? `${provider} requested verification.`,
          captcha: {
            required: true,
            supported: Boolean(challengeUrl),
            provider,
            ...(challengeUrl ? { challengeUrl } : {}),
            message: cleanText(parsed.message),
          },
        }
      }
      return { ok: true, data: parsed ?? {} }
    }

    const lowerBody = text.toLowerCase()
    const isQuota = response.status === 429
      || (response.status === 403 && /quota|rate.?limit|ratelimit|throttl|daily.?limit|exhausted/.test(lowerBody))
    if (isQuota) {
      return { ok: false, kind: 'quota_exhausted', message: `${provider} quota or rate limit exhausted (HTTP ${response.status}).` }
    }

    if ((response.status === 403 || response.status === 429) && parsed?.captcha_required === true) {
      const challengeUrl = safeWebUrl(parsed.challenge_url) ? parsed.challenge_url : undefined
      return {
        ok: false,
        kind: 'captcha',
        message: cleanText(parsed.message) ?? `${provider} requested verification.`,
        captcha: {
          required: true,
          supported: Boolean(challengeUrl),
          provider,
          ...(challengeUrl ? { challengeUrl } : {}),
          message: cleanText(parsed.message),
        },
      }
    }

    return { ok: false, kind: 'error', message: `${provider} returned HTTP ${response.status}` }
  } catch (err) {
    return { ok: false, kind: 'error', message: err instanceof Error ? err.message : `${provider} request failed` }
  }
}

async function mapConcurrent<T, R>(items: T[], concurrency: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length)
  let cursor = 0
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor++
      results[index] = await fn(items[index])
    }
  })
  await Promise.all(workers)
  return results
}

async function searchOpenverse(query: string, signal: AbortSignal, limit: number, offset: number): Promise<ResearchMedia[]> {
  const url = new URL('https://api.openverse.org/v1/images/')
  url.search = new URLSearchParams({ q: query, page_size: String(limit), page: String(Math.floor(offset / limit) + 1), mature: 'false', filter_dead: 'true' }).toString()
  try {
    const data = await fetchJson(url, signal)
    return (Array.isArray(data.results) ? data.results : []).flatMap((item: any) => {
      const thumbnail = safeWebUrl(item.thumbnail) ? item.thumbnail : safeWebUrl(item.url) ? item.url : undefined
      if (!thumbnail || !safeWebUrl(item.foreign_landing_url)) return []
      return [{
        id: `openverse:${String(item.id ?? item.foreign_landing_url)}`,
        kind: 'image' as const,
        title: cleanText(item.title) ?? 'Untitled image',
        url: thumbnail,
        ...(safeWebUrl(item.url) ? { fullUrl: item.url } : {}),
        source: item.foreign_landing_url,
        sourceLabel: 'Openverse',
        provider: 'Openverse' as const,
        ...(cleanText(item.creator) ? { creator: cleanText(item.creator) } : {}),
        ...(cleanText(item.license) ? { license: cleanText(item.license) } : {}),
        ...(safeWebUrl(item.license_url) ? { licenseUrl: item.license_url } : {}),
        ...(cleanText(item.attribution) ? { attribution: cleanText(item.attribution) } : {}),
        ...(positiveNumber(item.width) ? { width: positiveNumber(item.width) } : {}),
        ...(positiveNumber(item.height) ? { height: positiveNumber(item.height) } : {}),
      }]
    })
  } catch { return [] }
}

function extValue(metadata: Record<string, { value?: string }> | undefined, key: string) {
  return cleanText(metadata?.[key]?.value)
}

async function searchCommonsMedia(query: string, signal: AbortSignal, kind: 'image' | 'video', limit: number, offset: number): Promise<ResearchMedia[]> {
  const params = new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', generator: 'search', gsrlimit: String(Math.min(30, limit)), gsrnamespace: '6', gsrsearch: `${query} filetype:${kind === 'image' ? 'bitmap' : 'video'}`, prop: 'imageinfo', iiprop: 'url|mime|size|extmetadata', iiurlwidth: '640' })
  if (offset > 0) params.set('gsroffset', String(offset))
  try {
    const data = await fetchJson(`https://commons.wikimedia.org/w/api.php?${params}`, signal, { 'User-Agent': 'OmniAI-Studio/1.0 (public media search)' })
    return (data.query?.pages ?? []).sort((a: any, b: any) => (a.index ?? 0) - (b.index ?? 0)).flatMap((page: any) => {
      const info = page.imageinfo?.[0]
      if (!info || !safeProviderUrl(info.url, 'upload.wikimedia.org') || !safeProviderUrl(info.descriptionurl, 'commons.wikimedia.org')) return []
      const supported = kind === 'image' ? ['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(info.mime) : ['video/mp4', 'video/webm'].includes(info.mime)
      if (!supported) return []
      const metadata = info.extmetadata as Record<string, { value?: string }> | undefined
      const preview = kind === 'image' && safeProviderUrl(info.thumburl, 'upload.wikimedia.org') ? info.thumburl : info.url
      return [{
        id: `commons:${String(page.pageid ?? info.descriptionurl)}`,
        kind,
        title: cleanText(page.title?.replace(/^File:/, '').replace(/\.[^.]+$/, '')) ?? 'Wikimedia media',
        url: preview,
        fullUrl: info.url,
        ...(kind === 'video' && safeProviderUrl(info.thumburl, 'upload.wikimedia.org') ? { posterUrl: info.thumburl } : {}),
        mime: info.mime,
        source: info.descriptionurl,
        sourceLabel: 'Wikimedia Commons',
        provider: 'Wikimedia Commons' as const,
        ...(extValue(metadata, 'Artist') ? { creator: extValue(metadata, 'Artist') } : {}),
        ...(extValue(metadata, 'LicenseShortName') ? { license: extValue(metadata, 'LicenseShortName') } : {}),
        ...(safeWebUrl(metadata?.LicenseUrl?.value) ? { licenseUrl: metadata?.LicenseUrl?.value } : {}),
        ...(extValue(metadata, 'Attribution') || extValue(metadata, 'Credit') ? { attribution: extValue(metadata, 'Attribution') ?? extValue(metadata, 'Credit') } : {}),
        ...(positiveNumber(info.width) ? { width: info.width } : {}),
        ...(positiveNumber(info.height) ? { height: info.height } : {}),
      }]
    })
  } catch { return [] }
}

async function searchNasa(query: string, signal: AbortSignal, limit: number, offset: number): Promise<ResearchMedia[]> {
  const url = new URL('https://images-api.nasa.gov/search')
  url.search = new URLSearchParams({ q: query, media_type: 'image', page: String(Math.floor(offset / limit) + 1), page_size: String(limit) }).toString()
  try {
    const data = await fetchJson(url, signal)
    return (data.collection?.items ?? []).flatMap((item: any) => {
      const record = item.data?.[0]
      const preview = item.links?.find((link: any) => link.rel === 'preview')?.href
      const nasaId = cleanText(record?.nasa_id)
      if (!nasaId || !safeWebUrl(preview)) return []
      const title = cleanText(record?.title) ?? 'NASA image'
      return [{
        id: `nasa:${nasaId}`,
        kind: 'image' as const,
        title,
        url: preview,
        fullUrl: preview,
        source: `https://images.nasa.gov/details/${encodeURIComponent(nasaId)}`,
        sourceLabel: 'NASA Image and Video Library',
        provider: 'NASA' as const,
        ...(cleanText(record?.photographer ?? record?.secondary_creator) ? { creator: cleanText(record?.photographer ?? record?.secondary_creator) } : {}),
        ...(cleanText(record?.description) ? { attribution: cleanText(record.description) } : {}),
      }]
    })
  } catch { return [] }
}

async function searchMet(query: string, signal: AbortSignal, limit: number, offset: number): Promise<ResearchMedia[]> {
  const url = new URL('https://collectionapi.metmuseum.org/public/collection/v1.1/search')
  url.search = new URLSearchParams({ q: query, hasImages: 'true', offset: String(offset), limit: String(limit) }).toString()
  try {
    const search = await fetchJson(url, signal)
    const ids: number[] = Array.isArray(search.objectIDs) ? search.objectIDs : []
    return (await mapConcurrent(ids.slice(0, limit), 3, async (id) => {
      try {
        const item = await fetchJson(`https://collectionapi.metmuseum.org/public/collection/v1/objects/${id}`, signal)
        const object = item as any
        if (!object.isPublicDomain || !safeWebUrl(object.primaryImageSmall) || !safeWebUrl(object.objectURL)) return null
        return {
          id: `met:${id}`,
          kind: 'image' as const,
          title: cleanText(object.title) ?? 'Untitled artwork',
          url: object.primaryImageSmall,
          fullUrl: safeWebUrl(object.primaryImage) ? object.primaryImage : object.primaryImageSmall,
          source: object.objectURL,
          sourceLabel: 'The Metropolitan Museum of Art',
          provider: 'The Met' as const,
          creator: cleanText(object.artistDisplayName) ?? undefined,
          license: 'Public Domain',
          ...(cleanText(object.creditLine) ? { attribution: cleanText(object.creditLine) } : {}),
        }
      } catch { return null }
    })).filter((item): item is NonNullable<typeof item> => Boolean(item))
  } catch { return [] }
}

async function searchArtic(query: string, signal: AbortSignal, limit: number, offset: number): Promise<ResearchMedia[]> {
  const url = new URL('https://api.artic.edu/api/v1/artworks/search')
  url.searchParams.set('q', query)
  url.searchParams.set('limit', String(limit))
  url.searchParams.set('from', String(offset))
  url.searchParams.set('fields', 'id,title,artist_display,image_id,is_public_domain,web_url,api_link,credit_line,date_display')
  url.searchParams.set('query[bool][must][0][term][is_public_domain]', 'true')
  url.searchParams.set('query[bool][must][1][exists][field]', 'image_id')
  try {
    const data = await fetchJson(url, signal, { 'AIC-User-Agent': 'OmniAI Studio (public image search)' })
    const base = (data.config as any)?.iiif_url
    if (!safeWebUrl(base)) return []
    return (Array.isArray(data.data) ? data.data : []).flatMap((item: any) => {
      const source = safeWebUrl(item.web_url) ? item.web_url : item.api_link
      if (!item.is_public_domain || typeof item.image_id !== 'string' || !safeWebUrl(source)) return []
      const full = `${base.replace(/\/$/, '')}/${encodeURIComponent(item.image_id)}/full/843,/0/default.jpg`
      if (!safeWebUrl(full)) return []
      return [{
        id: `artic:${String(item.id)}`,
        kind: 'image' as const,
        title: cleanText(item.title) ?? 'Untitled artwork',
        url: full,
        fullUrl: full,
        source,
        sourceLabel: 'Art Institute of Chicago',
        provider: 'Art Institute of Chicago' as const,
        ...(cleanText(item.artist_display) ? { creator: cleanText(item.artist_display) } : {}),
        license: 'Public Domain',
        ...(cleanText(item.credit_line) ? { attribution: cleanText(item.credit_line) } : {}),
      }]
    })
  } catch { return [] }
}

async function searchBraveImages(query: string, signal: AbortSignal, limit: number, pinterestOnly = false): Promise<ResearchMedia[]> {
  const apiKey = process.env.BRAVE_SEARCH_API_KEY
  if (!apiKey) return []
  try {
    const params = new URLSearchParams({ q: pinterestOnly ? `site:pinterest.com ${query}` : query, count: String(Math.min(50, Math.max(1, limit))), safesearch: 'strict' })
    const data = await fetchJson(`https://api.search.brave.com/res/v1/images/search?${params}`, signal, { 'X-Subscription-Token': apiKey })
    return (data.results ?? []).flatMap((item: any) => {
      const thumb = item.thumbnail?.src
      if (!safeWebUrl(thumb) || !safeWebUrl(item.url)) return []
      const sourceHost = new URL(item.url).hostname.replace(/^www\./, '')
      const pin = (sourceHost === 'pinterest.com' || sourceHost.endsWith('.pinterest.com')) && new URL(item.url).pathname.startsWith('/pin/')
      if (pinterestOnly && !pin) return []
      return [{
        id: `brave:${item.url}:${thumb}`,
        kind: 'image' as const,
        title: cleanText(item.title) ?? sourceHost,
        url: thumb,
        ...(safeWebUrl(item.properties?.url) ? { fullUrl: item.properties.url } : {}),
        source: item.url,
        sourceLabel: pin ? 'Pinterest' : `Brave Images · ${cleanText(item.source) ?? sourceHost}`,
        provider: 'Brave Images' as const,
        ...(positiveNumber(item.thumbnail?.width) ? { width: item.thumbnail.width } : {}),
        ...(positiveNumber(item.thumbnail?.height) ? { height: item.thumbnail.height } : {}),
      }]
    })
  } catch { return [] }
}

import { searchGoogleImagesUnlimited } from './google-images-pipeline.ts'

export async function resolveImageSubject(query: string, signal: AbortSignal) {
  return (await searchLeadImage(query, signal))?.image.title ?? query
}

async function searchLeadImage(query: string, signal: AbortSignal): Promise<{ image: ResearchMedia; category?: string; actor: boolean; isPerson: boolean } | undefined> {
  const params = new URLSearchParams({
    action: 'query', generator: 'search', gsrlimit: '1', gsrnamespace: '0',
    gsrsearch: query, prop: 'pageimages|iwlinks|pageprops', iwprefix: 'commons', piprop: 'original|thumbnail',
    pithumbsize: '800', format: 'json', formatversion: '2',
  })
  try {
    const response = await fetchJson(`https://en.wikipedia.org/w/api.php?${params}`, signal, {
      'User-Agent': 'OmniAI-Studio/1.0 (public image search)',
    })
    const page = response.query?.pages?.[0]
    if (typeof page?.title !== 'string' || !matchesLeadSubject(query, page.title)) return
    const original = page.original?.source
    if (!safeProviderUrl(original, 'upload.wikimedia.org')) return
    const category = (page.iwlinks as Array<{ title?: string }> | undefined)
      ?.find((link) => link.title?.startsWith('Category:'))?.title?.slice('Category:'.length).replace(/_/g, ' ')
    const shortDesc = page.pageprops?.['wikibase-shortdesc'] ?? ''
    const image: ResearchMedia = {
      id: `wikipedia:${page.pageid}`, kind: 'image', title: page.title,
      url: safeProviderUrl(page.thumbnail?.source, 'upload.wikimedia.org') ? page.thumbnail.source : original,
      fullUrl: original, width: positiveNumber(page.original.width), height: positiveNumber(page.original.height),
      source: `https://en.wikipedia.org/?curid=${page.pageid}`, sourceLabel: 'Wikipedia', provider: 'Wikimedia Commons',
    }
    return {
      image,
      category,
      actor: /\b(?:actor|actress)\b/i.test(shortDesc),
      isPerson: /\b(?:actor|actress|singer|model|cricketer|politician|author|player|musician|influencer|youtuber|athlete|director|producer|comedian|journalist|writer|born \d{4})\b/i.test(shortDesc),
    }
  } catch {
    return undefined
  }
}

export async function searchResearchMedia(
  topic: string,
  signal: AbortSignal,
  options: { kind?: 'image' | 'video' | 'all'; limit?: number; offset?: number; expandedQueries?: string[]; useCache?: boolean; gallery?: boolean } = {},
): Promise<ResearchMedia[]> {
  const queries = options.expandedQueries ?? expandQuery(topic)
  const limit = Math.min(20, Math.max(1, options.limit ?? 16))
  const offset = Math.max(0, options.offset ?? 0)
  const kind = options.kind ?? 'all'
  const providerLimit = Math.max(2, Math.ceil(limit / 7))
  const offsetPerProvider = offset
  const useCache = options.useCache ?? true

  // Detect if query is about a person/celebrity - if so, skip museum/art providers
  const isPersonQuery = (q: string) => {
    const lower = q.toLowerCase()
    // Common patterns for celebrity/person searches
    const personIndicators = [
      /\b(actor|actress|celebrity|star|model|singer|musician|artist|influencer)\b/i,
      /\b(photos?|pictures?|images?|pics?)\s+(of|from)\s+\w+/i,
      /\b(snapped|spotted|candid|airport|party|event|red carpet)\b/i,
    ]
    // Known Indian celebrities (expandable list)
    const indianCelebs = [
      'avneet kaur', 'alia bhatt', 'deepika padukone', 'priyanka chopra', 'katrina kaif',
      'shraddha kapoor', 'kiara advani', 'sara ali khan', 'janhvi kapoor', 'ananya panday',
      'shah rukh khan', 'salman khan', 'amir khan', 'akshay kumar', 'hrithik roshan',
      'ranbir kapoor', 'ranveer singh', 'varun dhawan', 'tiger shroff', 'sidharth malhotra',
      'virat kohli', 'rohit sharma', 'ms dhoni', 'hardik pandya', 'jasprit bumrah'
    ]
    if (personIndicators.some(r => r.test(lower))) return true
    if (indianCelebs.some(name => lower.includes(name))) return true
    return false
  }

  const isPersonSearch = queries.some(isPersonQuery)

  // Search all providers for each expanded query
  const allResults: ResearchMedia[] = []
  for (const query of queries) {
    const cleanQuery = query.replace(/[^\p{L}\p{N}\p{M}\s-]/gu, ' ').trim().slice(0, 140)
    if (!cleanQuery) continue

    // For person queries, only use providers likely to have relevant images
    const providersToSearch = isPersonSearch
      ? [
          searchOpenverse(cleanQuery, signal, providerLimit, offsetPerProvider),
          searchCommonsMedia(cleanQuery, signal, 'image', providerLimit, offsetPerProvider),
          searchBraveImages(cleanQuery, signal, providerLimit),
          searchBraveImages(cleanQuery, signal, providerLimit, true),
          searchGoogleImagesUnlimited(cleanQuery, signal, { limit: providerLimit, offset: offsetPerProvider, useCache }),
        ]
      : [
          searchOpenverse(cleanQuery, signal, providerLimit, offsetPerProvider),
          searchCommonsMedia(cleanQuery, signal, 'image', providerLimit, offsetPerProvider),
          searchNasa(cleanQuery, signal, providerLimit, offsetPerProvider),
          searchMet(cleanQuery, signal, providerLimit, offsetPerProvider),
          searchArtic(cleanQuery, signal, providerLimit, offsetPerProvider),
          searchBraveImages(cleanQuery, signal, providerLimit),
          searchBraveImages(cleanQuery, signal, providerLimit, true),
          searchGoogleImagesUnlimited(cleanQuery, signal, { limit: providerLimit, offset: offsetPerProvider, useCache }),
        ]

    const imageSearches = kind === 'video' ? [] : await Promise.all(providersToSearch)
    const videoResults = kind === 'image' ? [] : [await searchCommonsMedia(cleanQuery, signal, 'video', providerLimit, offsetPerProvider)]
    allResults.push(...imageSearches.flat(), ...videoResults.flat())
  }

  // Deduplicate by URL across all queries and providers
  const seen = new Set<string>()
  const deduplicated = allResults.filter((item) => {
    const key = item.url
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })

  // Apply limit
  return deduplicated.slice(0, limit)
}

export const REQUESTED_PHOTO_TARGET = 100_000

export interface ProviderCursorState {
  openversePage: number | null
  wikimediaOffset: number | null
  nasaPage: number | null
  articOffset: number | null
  metOffset: number | null
  googleOffset: number | null
  bravePage: number | null
  leadDone?: boolean
  isPerson?: boolean
  resolvedSubject?: string
  searchPass?: number
}

export interface SearchResearchMediaPageResult {
  media: ResearchMedia[]
  nextCursor: string | null
  hasMore: boolean
  status: 'ok' | 'empty' | 'quota_exhausted' | 'captcha' | 'error'
  quotaExhaustedProviders: string[]
  captcha?: ProviderCaptchaChallenge
  limits: {
    requestedTarget: number
    verifiedMaxResults: number
    activeProviders: string[]
  }
}

export function encodeMediaCursor(state: ProviderCursorState): string {
  return Buffer.from(JSON.stringify(state), 'utf8').toString('base64url')
}

export function decodeMediaCursor(cursor: string | null | undefined): ProviderCursorState | null {
  if (!cursor) return null
  const cleaned = cursor.trim()
  if (cleaned.length > 500 || !/^[A-Za-z0-9_-]+$/.test(cleaned)) return null
  try {
    const decoded = Buffer.from(cleaned, 'base64url').toString('utf8')
    if (decoded.length > 500) return null
    let parsed: unknown
    try { parsed = JSON.parse(decoded) } catch { return null }
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null
    const obj = parsed as Partial<ProviderCursorState>
    const numOrNull = (v: unknown, fallback: number | null) =>
      v === null ? null : typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : fallback
    return {
      openversePage: numOrNull(obj.openversePage, 1),
      wikimediaOffset: numOrNull(obj.wikimediaOffset, 0),
      nasaPage: numOrNull(obj.nasaPage, 1),
      articOffset: numOrNull(obj.articOffset, 0),
      metOffset: numOrNull(obj.metOffset, 0),
      googleOffset: numOrNull(obj.googleOffset, 0),
      bravePage: numOrNull(obj.bravePage, 0),
      leadDone: Boolean(obj.leadDone),
      ...(typeof obj.isPerson === 'boolean' ? { isPerson: obj.isPerson } : {}),
      ...(typeof obj.resolvedSubject === 'string' ? { resolvedSubject: obj.resolvedSubject } : {}),
      searchPass: numOrNull(obj.searchPass, 0) ?? 0,
    }
  } catch {
    return null
  }
}

export function getVerifiedProviderMaxResults(isPersonSearch: boolean): { verifiedMaxResults: number; activeProviders: string[] } {
  const availability = getResearchMediaAvailability()
  const activeProviders: string[] = ['Openverse', 'Wikimedia Commons']
  let max = 240 + 10_000
  if (!isPersonSearch) {
    activeProviders.push('NASA', 'Art Institute of Chicago', 'The Met')
    max += 10_000 + 10_000
  }
  if (availability.googleImages) {
    activeProviders.push('Google Images')
    max += 100
  }
  if (availability.braveImages) {
    activeProviders.push('Brave Images')
    max += 500
  }
  return { verifiedMaxResults: max, activeProviders }
}

/**
 * Cursor-based native server-side image search with explicit empty / quota_exhausted / captcha states.
 * Aggregates up to 3 provider rounds per HTTP call to minimize round-trips and keep cursors lossless.
 */
export async function searchResearchMediaPage(
  topic: string,
  signal: AbortSignal,
  options: { cursor?: string | null; gallery?: boolean } = {},
): Promise<SearchResearchMediaPageResult> {
  const cleanTopic = topic.replace(/[^\p{L}\p{N}\p{M}\s-]/gu, ' ').trim().slice(0, 140)
  if (!cleanTopic) {
    return {
      media: [],
      nextCursor: null,
      hasMore: false,
      status: 'empty',
      quotaExhaustedProviders: [],
      limits: { requestedTarget: REQUESTED_PHOTO_TARGET, verifiedMaxResults: 0, activeProviders: [] },
    }
  }

  const decoded = decodeMediaCursor(options.cursor)
  const availability = getResearchMediaAvailability()
  const words = cleanTopic.split(/\s+/).filter(Boolean)
  const lead = !decoded
    ? (await searchLeadImage(cleanTopic, signal))
      ?? (words.length >= 2 ? await searchLeadImage(words.slice(0, 2).join(' '), signal) : undefined)
    : undefined
  // In the image gallery, keep the user's requested name as the match target.
  // A lead lookup can resolve a short name to a different person with a shared name.
  const resolvedSubject = decoded?.resolvedSubject ?? (options.gallery ? cleanTopic : lead?.image.title ?? cleanTopic)
  const isPerson = decoded?.isPerson ?? (
    Boolean(lead?.isPerson)
    || /\b(actor|actress|celebrity|star|model|singer|musician|artist|influencer)\b/i.test(cleanTopic)
  )
  const { verifiedMaxResults, activeProviders } = getVerifiedProviderMaxResults(isPerson)

  const state: ProviderCursorState = decoded ?? {
    openversePage: 1,
    wikimediaOffset: 0,
    nasaPage: isPerson ? null : 1,
    articOffset: isPerson ? null : 0,
    metOffset: null,
    googleOffset: availability.googleImages ? 0 : null,
    bravePage: availability.braveImages ? 0 : null,
    leadDone: true,
    isPerson,
    resolvedSubject,
    searchPass: 0,
  }
  const queryVariants = isPerson
    ? [
      cleanTopic,
      `${cleanTopic} actress`,
      `${cleanTopic} photos`,
      `${cleanTopic} red carpet`,
      `${cleanTopic} portrait`,
      `${cleanTopic} fashion`,
      `${cleanTopic} event`,
      `${cleanTopic} airport`,
      `${cleanTopic} Instagram`,
      `${cleanTopic} 2025`,
      `${cleanTopic} 2024`,
      `${cleanTopic} 2023`,
    ]
    : [cleanTopic, `${cleanTopic} photos`, `${cleanTopic} portrait`, `${cleanTopic} images`, `${cleanTopic} pictures`, `${cleanTopic} high resolution`]
  const providerQuery = queryVariants[Math.min(state.searchPass ?? 0, queryVariants.length - 1)]

  const quotaExhaustedProviders: string[] = []
  let captchaChallenge: ProviderCaptchaChallenge | undefined
  let errorCount = 0
  let providerAttempts = 0
  const collected: ResearchMedia[] = []
  const seen = new Set<string>()
  const subjectWords = imageSubjectWords(resolvedSubject)

  const maxRounds = options.gallery ? 10 : 1

  for (let round = 0; round < maxRounds; round++) {
    if (signal.aborted) break
    const batch: ResearchMedia[] = round === 0 && lead?.image ? [lead.image] : []
    const tasks: Promise<void>[] = []

    if (state.openversePage !== null) {
      const page = state.openversePage
      providerAttempts++
      tasks.push((async () => {
        const url = new URL('https://api.openverse.org/v1/images/')
        url.search = new URLSearchParams({
          q: providerQuery,
          page_size: '20',
          page: String(page),
          mature: 'false',
          filter_dead: 'true',
        }).toString()
        const res = await fetchJsonDetailed('Openverse', url, signal)
        if (!res.ok) {
          if (res.kind === 'quota_exhausted') quotaExhaustedProviders.push('Openverse')
          else if (res.kind === 'captcha' && res.captcha && !captchaChallenge) captchaChallenge = res.captcha
          else errorCount++
          state.openversePage = null
          return
        }
        const rawResults = Array.isArray(res.data.results) ? res.data.results : []
        const items: ResearchMedia[] = rawResults.flatMap((item: any) => {
          const thumbnail = safeWebUrl(item.thumbnail) ? item.thumbnail : safeWebUrl(item.url) ? item.url : undefined
          if (!thumbnail || !safeWebUrl(item.foreign_landing_url)) return []
          return [{
            id: `openverse:${String(item.id ?? item.foreign_landing_url)}`,
            kind: 'image' as const,
            title: cleanText(item.title) ?? 'Untitled image',
            url: thumbnail,
            ...(safeWebUrl(item.url) ? { fullUrl: item.url } : {}),
            source: item.foreign_landing_url,
            sourceLabel: 'Openverse',
            provider: 'Openverse' as const,
            ...(cleanText(item.creator) ? { creator: cleanText(item.creator) } : {}),
            ...(cleanText(item.license) ? { license: cleanText(item.license) } : {}),
            ...(safeWebUrl(item.license_url) ? { licenseUrl: item.license_url } : {}),
            ...(cleanText(item.attribution) ? { attribution: cleanText(item.attribution) } : {}),
            ...(positiveNumber(item.width) ? { width: positiveNumber(item.width) } : {}),
            ...(positiveNumber(item.height) ? { height: positiveNumber(item.height) } : {}),
          }]
        })
        batch.push(...items)
        const pageCount = typeof res.data.page_count === 'number' ? res.data.page_count : 12
        state.openversePage = rawResults.length === 20 && page < pageCount ? page + 1 : null
      })())
    }

    if (state.wikimediaOffset !== null) {
      const offset = state.wikimediaOffset
      providerAttempts++
      tasks.push((async () => {
        const params = new URLSearchParams({
          action: 'query',
          format: 'json',
          formatversion: '2',
          generator: 'search',
          gsrlimit: '50',
          gsrnamespace: '6',
          gsrsearch: `${providerQuery} filetype:bitmap`,
          ...(options.gallery ? { gsrsort: 'create_timestamp_desc' } : {}),
          prop: 'imageinfo',
          iiprop: 'url|mime|size|extmetadata',
          iiurlwidth: '800',
        })
        if (offset > 0) params.set('gsroffset', String(offset))
        const res = await fetchJsonDetailed(
          'Wikimedia Commons',
          `https://commons.wikimedia.org/w/api.php?${params}`,
          signal,
          { 'User-Agent': 'OmniAI-Studio/1.0 (public media search)' },
        )
        if (!res.ok) {
          if (res.kind === 'quota_exhausted') quotaExhaustedProviders.push('Wikimedia Commons')
          else if (res.kind === 'captcha' && res.captcha && !captchaChallenge) captchaChallenge = res.captcha
          else errorCount++
          state.wikimediaOffset = null
          return
        }
        const pages = (res.data.query?.pages ?? []).sort((a: any, b: any) => (a.index ?? 0) - (b.index ?? 0))
        for (const page of pages) {
          const info = page.imageinfo?.[0]
          if (!info || !safeProviderUrl(info.url, 'upload.wikimedia.org') || !safeProviderUrl(info.descriptionurl, 'commons.wikimedia.org')) continue
          if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(info.mime)) continue
          const metadata = info.extmetadata as Record<string, { value?: string }> | undefined
          const preview = safeProviderUrl(info.thumburl, 'upload.wikimedia.org') ? info.thumburl : info.url
          batch.push({
            id: `commons:${String(page.pageid ?? info.descriptionurl)}`,
            kind: 'image',
            title: cleanText(page.title?.replace(/^File:/, '').replace(/\.[^.]+$/, '')) ?? 'Wikimedia media',
            url: preview,
            fullUrl: info.url,
            mime: info.mime,
            source: info.descriptionurl,
            sourceLabel: 'Wikimedia Commons',
            provider: 'Wikimedia Commons',
            ...(extValue(metadata, 'Artist') ? { creator: extValue(metadata, 'Artist') } : {}),
            ...(extValue(metadata, 'LicenseShortName') ? { license: extValue(metadata, 'LicenseShortName') } : {}),
            ...(safeWebUrl(metadata?.LicenseUrl?.value) ? { licenseUrl: metadata?.LicenseUrl?.value } : {}),
            ...(positiveNumber(info.width) ? { width: info.width } : {}),
            ...(positiveNumber(info.height) ? { height: info.height } : {}),
          })
        }
        const nextOffset = res.data.continue?.gsroffset
        state.wikimediaOffset = typeof nextOffset === 'number' && nextOffset > offset && nextOffset < 10_000 ? nextOffset : null
      })())
    }

    if (state.nasaPage !== null) {
      const page = state.nasaPage
      providerAttempts++
      tasks.push((async () => {
        const url = new URL('https://images-api.nasa.gov/search')
        url.search = new URLSearchParams({
          q: providerQuery,
          media_type: 'image',
          page: String(page),
          page_size: '50',
        }).toString()
        const res = await fetchJsonDetailed('NASA', url, signal)
        if (!res.ok) {
          if (res.kind === 'quota_exhausted') quotaExhaustedProviders.push('NASA')
          else if (res.kind === 'captcha' && res.captcha && !captchaChallenge) captchaChallenge = res.captcha
          else errorCount++
          state.nasaPage = null
          return
        }
        const items = res.data.collection?.items ?? []
        for (const item of items) {
          const record = item.data?.[0]
          const preview = item.links?.find((link: any) => link.rel === 'preview')?.href
          const nasaId = cleanText(record?.nasa_id)
          if (!nasaId || !safeWebUrl(preview)) continue
          batch.push({
            id: `nasa:${nasaId}`,
            kind: 'image',
            title: cleanText(record?.title) ?? 'NASA image',
            url: preview,
            fullUrl: preview,
            source: `https://images.nasa.gov/details/${encodeURIComponent(nasaId)}`,
            sourceLabel: 'NASA Image and Video Library',
            provider: 'NASA',
            ...(cleanText(record?.photographer ?? record?.secondary_creator) ? { creator: cleanText(record?.photographer ?? record?.secondary_creator) } : {}),
          })
        }
        const totalHits = Number(res.data.collection?.metadata?.total_hits ?? 0)
        state.nasaPage = items.length === 50 && page * 50 < Math.min(10_000, totalHits) ? page + 1 : null
      })())
    }

    if (state.articOffset !== null) {
      const offset = state.articOffset
      providerAttempts++
      tasks.push((async () => {
        const url = new URL('https://api.artic.edu/api/v1/artworks/search')
        url.searchParams.set('q', providerQuery)
        url.searchParams.set('limit', '25')
        url.searchParams.set('from', String(offset))
        url.searchParams.set('fields', 'id,title,artist_display,image_id,is_public_domain,web_url,api_link,credit_line')
        url.searchParams.set('query[bool][must][0][term][is_public_domain]', 'true')
        url.searchParams.set('query[bool][must][1][exists][field]', 'image_id')
        const res = await fetchJsonDetailed('Art Institute of Chicago', url, signal, {
          'AIC-User-Agent': 'OmniAI Studio (public image search)',
        })
        if (!res.ok) {
          if (res.kind === 'quota_exhausted') quotaExhaustedProviders.push('Art Institute of Chicago')
          else if (res.kind === 'captcha' && res.captcha && !captchaChallenge) captchaChallenge = res.captcha
          else errorCount++
          state.articOffset = null
          return
        }
        const base = (res.data.config as any)?.iiif_url
        const items = Array.isArray(res.data.data) ? res.data.data : []
        if (safeWebUrl(base)) {
          for (const item of items) {
            const source = safeWebUrl(item.web_url) ? item.web_url : item.api_link
            if (!item.is_public_domain || typeof item.image_id !== 'string' || !safeWebUrl(source)) continue
            const full = `${base.replace(/\/$/, '')}/${encodeURIComponent(item.image_id)}/full/843,/0/default.jpg`
            if (!safeWebUrl(full)) continue
            batch.push({
              id: `artic:${String(item.id)}`,
              kind: 'image',
              title: cleanText(item.title) ?? 'Untitled artwork',
              url: full,
              fullUrl: full,
              source,
              sourceLabel: 'Art Institute of Chicago',
              provider: 'Art Institute of Chicago',
              ...(cleanText(item.artist_display) ? { creator: cleanText(item.artist_display) } : {}),
              license: 'Public Domain',
            })
          }
        }
        const total = Number(res.data.pagination?.total ?? 0)
        state.articOffset = items.length === 25 && offset + 25 < Math.min(10_000, total) ? offset + 25 : null
      })())
    }

    if (state.googleOffset !== null && process.env.GOOGLE_CUSTOM_SEARCH_API_KEY && process.env.GOOGLE_CSE_CX) {
      const offset = state.googleOffset
      providerAttempts++
      tasks.push((async () => {
        const params = new URLSearchParams({
          key: process.env.GOOGLE_CUSTOM_SEARCH_API_KEY!,
          cx: process.env.GOOGLE_CSE_CX!,
          q: providerQuery,
          searchType: 'image',
          safe: 'active',
          num: '10',
          start: String(Math.min(91, offset + 1)),
        })
        const res = await fetchJsonDetailed('Google Images', `https://www.googleapis.com/customsearch/v1?${params}`, signal)
        if (!res.ok) {
          if (res.kind === 'quota_exhausted') quotaExhaustedProviders.push('Google Images')
          else if (res.kind === 'captcha' && res.captcha && !captchaChallenge) captchaChallenge = res.captcha
          else errorCount++
          state.googleOffset = null
          return
        }
        const items = Array.isArray(res.data.items) ? res.data.items : []
        for (const item of items) {
          if (!safeWebUrl(item.link) || !safeWebUrl(item.image?.thumbnailLink)) continue
          batch.push({
            id: `google:${item.link}`,
            kind: 'image',
            title: cleanText(item.title) ?? 'Google image',
            url: item.image.thumbnailLink,
            fullUrl: item.link,
            width: positiveNumber(item.image?.width),
            height: positiveNumber(item.image?.height),
            source: safeWebUrl(item.image?.contextLink) ? item.image.contextLink : item.link,
            sourceLabel: 'Google Images',
            provider: 'Google Images',
          })
        }
        state.googleOffset = items.length === 10 && offset + 10 < 100 ? offset + 10 : null
      })())
    } else {
      state.googleOffset = null
    }

    if (state.bravePage !== null && process.env.BRAVE_SEARCH_API_KEY) {
      const page = state.bravePage
      providerAttempts++
      tasks.push((async () => {
        const params = new URLSearchParams({ q: providerQuery, count: '50', safesearch: 'strict' })
        const res = await fetchJsonDetailed(
          'Brave Images',
          `https://api.search.brave.com/res/v1/images/search?${params}`,
          signal,
          { 'X-Subscription-Token': process.env.BRAVE_SEARCH_API_KEY! },
        )
        if (!res.ok) {
          if (res.kind === 'quota_exhausted') quotaExhaustedProviders.push('Brave Images')
          else if (res.kind === 'captcha' && res.captcha && !captchaChallenge) captchaChallenge = res.captcha
          else errorCount++
          state.bravePage = null
          return
        }
        const results = Array.isArray(res.data.results) ? res.data.results : []
        for (const item of results) {
          const thumb = item.thumbnail?.src
          if (!safeWebUrl(thumb) || !safeWebUrl(item.url)) continue
          batch.push({
            id: `brave:${item.url}:${thumb}`,
            kind: 'image',
            title: cleanText(item.title) ?? 'Brave image',
            url: thumb,
            ...(safeWebUrl(item.properties?.url) ? { fullUrl: item.properties.url } : {}),
            source: item.url,
            sourceLabel: 'Brave Images',
            provider: 'Brave Images',
            ...(positiveNumber(item.thumbnail?.width) ? { width: item.thumbnail.width } : {}),
            ...(positiveNumber(item.thumbnail?.height) ? { height: item.thumbnail.height } : {}),
          })
        }
        state.bravePage = results.length === 50 && page + 1 < 10 ? page + 1 : null
      })())
    } else {
      state.bravePage = null
    }

    if (tasks.length === 0) break
    await Promise.all(tasks)

    let roundAdded = 0
    const queryTokens = imageSubjectWords(cleanTopic).split(' ').filter((w) => w.length >= 3)
    for (const item of batch) {
      if (isPerson && options.gallery) {
        if (!matchesGalleryTitle(item.title, resolvedSubject) || !isStandaloneGalleryPhoto(item.title, subjectWords)) {
          continue
        }
      } else if (options.gallery && queryTokens.length > 0) {
        const hay = ` ${imageSubjectWords(`${item.title} ${item.creator ?? ''}`)} `
        if (!queryTokens.some((tok) => hay.includes(` ${tok} `))) {
          continue
        }
      }
      const urls = (item.fullUrl ? [item.url, item.fullUrl] : [item.url]).filter(safeWebUrl).map(imageIdentity)
      if (!urls.length) continue
      if (urls.some((url) => seen.has(url))) continue
      urls.forEach((url) => seen.add(url))
      collected.push(item)
      roundAdded++
    }

    if (collected.length >= 60) break
  }

  const media = collected
  let hasRemainingProvider =
    state.openversePage !== null
    || state.wikimediaOffset !== null
    || state.nasaPage !== null
    || state.articOffset !== null
    || state.metOffset !== null
    || state.googleOffset !== null
    || state.bravePage !== null

  if (!hasRemainingProvider && (state.searchPass ?? 0) + 1 < queryVariants.length) {
    state.searchPass = (state.searchPass ?? 0) + 1
    state.openversePage = 1
    state.wikimediaOffset = 0
    state.nasaPage = isPerson ? null : 1
    state.articOffset = isPerson ? null : 0
    state.metOffset = null
    state.googleOffset = availability.googleImages ? 0 : null
    state.bravePage = availability.braveImages ? 0 : null
    hasRemainingProvider = true
  }

  const nextCursor = hasRemainingProvider ? encodeMediaCursor(state) : null

  let status: SearchResearchMediaPageResult['status'] = 'ok'
  if (media.length === 0) {
    if (captchaChallenge && captchaChallenge.required && captchaChallenge.supported) {
      status = 'captcha'
    } else if (quotaExhaustedProviders.length > 0 && quotaExhaustedProviders.length >= providerAttempts) {
      status = 'quota_exhausted'
    } else if (errorCount > 0 && errorCount >= providerAttempts) {
      status = 'error'
    } else {
      status = 'empty'
    }
  }

  return {
    media,
    nextCursor,
    hasMore: Boolean(nextCursor),
    status,
    quotaExhaustedProviders,
    ...(captchaChallenge && captchaChallenge.required && captchaChallenge.supported ? { captcha: captchaChallenge } : {}),
    limits: {
      requestedTarget: REQUESTED_PHOTO_TARGET,
      verifiedMaxResults,
      activeProviders,
    },
  }
}
