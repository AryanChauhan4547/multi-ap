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

async function searchGoogleImages(query: string, signal: AbortSignal, limit: number, offset: number): Promise<ResearchMedia[]> {
  const key = process.env.GOOGLE_CUSTOM_SEARCH_API_KEY
  const cx = process.env.GOOGLE_CSE_CX
  if (!key || !cx) return []
  try {
    const params = new URLSearchParams({ key, cx, q: query, searchType: 'image', safe: 'active', num: String(Math.min(10, limit)), start: String(Math.min(91, offset + 1)) })
    const data = await fetchJson(`https://www.googleapis.com/customsearch/v1?${params}`, signal)
    return (data.items ?? []).flatMap((item: any) => {
      const thumbnail = item.image?.thumbnailLink
      if (!safeWebUrl(thumbnail) || !safeWebUrl(item.link)) return []
      return [{ id: `google:${item.link}`, kind: 'image' as const, title: cleanText(item.title) ?? 'Google image', url: thumbnail, fullUrl: item.link, source: safeWebUrl(item.image?.contextLink) ? item.image.contextLink : item.link, sourceLabel: 'Google Images', provider: 'Google Images' as const }]
    })
  } catch { return [] }
}

export async function searchResearchMedia(
  topic: string,
  signal: AbortSignal,
  options: { kind?: 'image' | 'video' | 'all'; limit?: number; offset?: number; expandedQueries?: string[] } = {},
): Promise<ResearchMedia[]> {
  const queries = options.expandedQueries ?? expandQuery(topic)
  const limit = Math.min(20, Math.max(1, options.limit ?? 16))
  const offset = Math.max(0, options.offset ?? 0)
  const kind = options.kind ?? 'all'
  const providerLimit = Math.max(2, Math.ceil(limit / 7))
  const offsetPerProvider = offset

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
          searchGoogleImages(cleanQuery, signal, providerLimit, offsetPerProvider),
        ]
      : [
          searchOpenverse(cleanQuery, signal, providerLimit, offsetPerProvider),
          searchCommonsMedia(cleanQuery, signal, 'image', providerLimit, offsetPerProvider),
          searchNasa(cleanQuery, signal, providerLimit, offsetPerProvider),
          searchMet(cleanQuery, signal, providerLimit, offsetPerProvider),
          searchArtic(cleanQuery, signal, providerLimit, offsetPerProvider),
          searchBraveImages(cleanQuery, signal, providerLimit),
          searchBraveImages(cleanQuery, signal, providerLimit, true),
          searchGoogleImages(cleanQuery, signal, providerLimit, offsetPerProvider),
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
