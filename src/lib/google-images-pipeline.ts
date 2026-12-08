// import { AbortSignal } from 'node:abort_controller'
import type { ResearchMedia } from './research-media.ts'
import { fetchJson } from './research-media.ts'

// ===== Multi-Key Rotation =====
let googleKeyIndex = 0
function getGoogleKeys(): { key: string; cx: string }[] {
  const keys = (process.env.GOOGLE_CSE_KEYS ?? process.env.GOOGLE_CUSTOM_SEARCH_API_KEY ?? '').split(',').map(k => k.trim()).filter(Boolean)
  const cxs = (process.env.GOOGLE_CSE_CXS ?? process.env.GOOGLE_CSE_CX ?? '').split(',').map(c => c.trim()).filter(Boolean)
  return keys.map((key, i) => ({ key, cx: cxs[i] || cxs[0] })).filter(k => k.key && k.cx)
}

function getNextGoogleKey(): { key: string; cx: string } | null {
  const keys = getGoogleKeys()
  if (!keys.length) return null
  const selected = keys[googleKeyIndex % keys.length]
  googleKeyIndex = (googleKeyIndex + 1) % keys.length
  return selected
}

// ===== SerpAPI Integration =====
async function searchSerpAPI(query: string, signal: AbortSignal, limit: number): Promise<ResearchMedia[]> {
  const apiKey = process.env.SERPAPI_KEY
  if (!apiKey) return []
  try {
    const params = new URLSearchParams({
      api_key: apiKey,
      q: query,
      engine: 'google_images',
      ijn: '0',
      num: String(Math.min(100, limit))
    })
    const data = await fetchJson(`https://serpapi.com/search?${params}`, signal)
    return (data.images_results ?? []).map((item: any) => ({
      id: `serpapi:${item.original}`,
      kind: 'image' as const,
      title: item.title ?? 'Google image',
      url: item.thumbnail,
      fullUrl: item.original,
      source: item.link,
      sourceLabel: 'Google Images (SerpAPI)',
      provider: 'SerpAPI' as const
    })).slice(0, limit)
  } catch { return [] }
}

// ===== Brave Search (fallback) =====
async function searchBraveImages(query: string, signal: AbortSignal, limit: number): Promise<ResearchMedia[]> {
  const apiKey = process.env.BRAVE_SEARCH_API_KEY
  if (!apiKey) return []
  try {
    const params = new URLSearchParams({ q: query, count: String(Math.min(50, limit)), safesearch: 'strict' })
    const data = await fetchJson(`https://api.search.brave.com/res/v1/images/search?${params}`, signal, { 'X-Subscription-Token': apiKey })
    return (data.results ?? []).map((item: any) => ({
      id: `brave:${item.url}:${item.thumbnail?.src}`,
      kind: 'image' as const,
      title: item.title ?? 'Brave image',
      url: item.thumbnail?.src,
      fullUrl: item.properties?.url ?? item.url,
      source: item.url,
      sourceLabel: 'Brave Images',
      provider: 'Brave Images' as const
    })).filter((r: any) => r.url).slice(0, limit)
  } catch { return [] }
}

// ===== DuckDuckGo HTML Scrape (last resort) =====
async function searchDuckDuckGo(query: string, signal: AbortSignal, limit: number): Promise<ResearchMedia[]> {
  try {
    const params = new URLSearchParams({ q: query, kl: 'us-en', safesearch: 'strict' })
    const html = await fetchJson(`https://duckduckgo.com/?${params}`, signal, { accept: 'text/html' })
    // Parse HTML for images - simplified
    return []
  } catch { return [] }
}

// ===== Main Pipeline =====
export async function searchGoogleImagesUnlimited(
  query: string,
  signal: AbortSignal,
  options: { kind?: 'image' | 'video'; limit?: number; offset?: number; useCache?: boolean } = {}
): Promise<ResearchMedia[]> {
  const cleanQuery = query.trim().slice(0, 140)
  const limit = Math.min(100, Math.max(1, options.limit ?? 20))
  const offset = Math.max(0, options.offset ?? 0)
  const useCache = options.useCache ?? true

  // 1. Check cache first
  if (useCache && offset === 0) {
    const cached = await import('./image-cache.ts')
      .then(({ getCachedImages }) => getCachedImages(cleanQuery))
      .catch(() => null)
    if (cached && cached.length > 0) {
      return cached.slice(offset, offset + limit)
    }
  }

  // 2. Try Google CSE (multi-key rotation)
  let allResults: ResearchMedia[] = []
  const keys = getGoogleKeys()

  for (let attempt = 0; attempt < keys.length && allResults.length < limit; attempt++) {
    const keyPair = getNextGoogleKey()
    if (!keyPair) break

    try {
      const results = await searchGoogleCSE(cleanQuery, signal, limit - allResults.length, offset, keyPair)
      allResults.push(...results)
      if (results.length < Math.min(10, limit - allResults.length)) {
        // Quota likely exhausted, try next key
        continue
      }
      break // Got enough results
    } catch (e) {
      // Key exhausted or error, rotation will try next
      const errorMessage = e instanceof Error ? e.message : String(e)
      if (errorMessage === 'QUOTA_EXCEEDED' || errorMessage === 'CAPTCHA_REQUIRED') {
        continue
      }
      continue
    }
  }

  // 3. If Google exhausted, try SerpAPI
  if (allResults.length < limit) {
    const serpResults = await searchSerpAPI(cleanQuery, signal, limit - allResults.length)
    allResults.push(...serpResults)
  }

  // 4. If still not enough, try Brave
  if (allResults.length < limit) {
    const braveResults = await searchBraveImages(cleanQuery, signal, limit - allResults.length)
    allResults.push(...braveResults)
  }

  // 5. Deduplicate by URL
  const seen = new Set<string>()
  const deduplicated = allResults.filter(item => {
    if (seen.has(item.url)) return false
    seen.add(item.url)
    return true
  }).slice(0, limit)

  // 6. Cache results
  if (useCache && offset === 0 && deduplicated.length > 0) {
    await import('./image-cache.ts')
      .then(({ setCachedImages }) => setCachedImages(cleanQuery, deduplicated, 'pipeline'))
      .catch(() => undefined)
  }

  return deduplicated
}

async function searchGoogleCSE(
  query: string,
  signal: AbortSignal,
  limit: number,
  offset: number,
  keyPair: { key: string; cx: string }
): Promise<ResearchMedia[]> {
  const params = new URLSearchParams({
    key: keyPair.key,
    cx: keyPair.cx,
    q: query,
    searchType: 'image',
    safe: 'active',
    num: String(Math.min(10, limit)),
    start: String(Math.min(91, offset + 1))
  })
  const data = await fetchJson(`https://www.googleapis.com/customsearch/v1?${params}`, signal)

  // Check for quota exceeded or CAPTCHA
  if (data.error) {
    const errorMessage = data.error.message ?? ''
    if (errorMessage.includes('quotaExceeded') || errorMessage.includes('dailyLimitExceeded')) {
      throw new Error('QUOTA_EXCEEDED')
    }
    if (errorMessage.includes('captchaRequired') || errorMessage.includes('CAPTCHA')) {
      throw new Error('CAPTCHA_REQUIRED')
    }
    throw new Error(errorMessage)
  }

  return (data.items ?? []).map((item: any) => ({
    id: `google:${item.link}`,
    kind: 'image' as const,
    title: item.title ?? 'Google image',
    url: item.image?.thumbnailLink,
    fullUrl: item.link,
    source: item.image?.contextLink ?? item.link,
    sourceLabel: 'Google Images',
    provider: 'Google CSE' as const
  })).filter((r: any) => r.url).slice(0, limit)
}

// Export for testing
export { getNextGoogleKey, getGoogleKeys }