import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

export type SourceCategory =
  | 'web'
  | 'encyclopedia'
  | 'knowledge-graph'
  | 'academic'
  | 'biomedical'
  | 'preprints'
  | 'media'
  | 'video'
  | 'news'
  | 'books'
  | 'archive'
  | 'domain-index'

export type ConnectorHealth = 'ready' | 'awaiting_credentials' | 'degraded'

export interface SourceConnectorDescriptor {
  id: string
  name: string
  categories: SourceCategory[]
  authRequired: boolean
  envKey?: string
  operations: Array<'search' | 'lookup' | 'metadata'>
  rateLimit: string
  cachingTtlSeconds: number
  usageRights: string
  metadataFields: string[]
  errorBehavior: 'fail_open_empty' | 'circuit_break'
}

export interface ConnectorSearchResult {
  connectorId: string
  category: SourceCategory
  title: string
  url: string
  text: string
  origin: string
  publishedAt?: string
  authors?: string[]
  license?: string
  doi?: string
}

export interface ConnectorSearchOptions {
  language?: string
  country?: string
  /** Brave uses a zero-based page offset; other connectors ignore it. */
  page?: number
  onPageInfo?: (info: { hasMore: boolean }) => void
}

export interface SourceConnector extends SourceConnectorDescriptor {
  isConfigured: () => boolean
  healthStatus: () => ConnectorHealth
  search: (query: string, signal: AbortSignal, limit?: number, options?: ConnectorSearchOptions) => Promise<ConnectorSearchResult[]>
}

const clean = (text: string) => text.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()

async function fetchBoundedJson(
  url: string,
  signal: AbortSignal,
  extraHeaders: Record<string, string> = {},
  timeoutMs = 5500,
  jsonBody?: object,
) {
  const response = await fetch(url, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]),
    redirect: 'error',
    ...(jsonBody && { method: 'POST', body: JSON.stringify(jsonBody) }),
    headers: { 'user-agent': 'OmniAIStudio/1.0 (modular source connector)', ...extraHeaders },
  })
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  const reader = response.body?.getReader()
  if (!reader) return response.json()
  const chunks: Uint8Array[] = []
  let size = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.length
      if (size > 2_000_000) throw new Error('Response too large')
      chunks.push(value)
    }
  } finally {
    await reader.cancel().catch(() => {})
    reader.releaseLock()
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

async function fetchBoundedText(url: string, signal: AbortSignal, timeoutMs = 5500): Promise<string> {
  const response = await fetch(url, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]),
    redirect: 'error',
    headers: { 'user-agent': 'OmniAIStudio/1.0 (modular source connector)' },
  })
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  const text = await response.text()
  return text.slice(0, 1_500_000)
}

let cached100kDomains: string[] | null = null
let cached100kSummary: { totalDomains?: number; totalChecked?: number; counts?: Record<string, number> } | null = null

function load100kDomainPool(): { domains: string[]; totalDomains: number; activeCount: number } {
  if (!cached100kDomains) {
    try {
      const txtPath = join(process.cwd(), 'data', 'source-audit', 'active-sources.txt')
      if (existsSync(txtPath)) {
        cached100kDomains = readFileSync(txtPath, 'utf8')
          .split(/\r?\n/)
          .map((d) => d.trim().toLowerCase())
          .filter(Boolean)
      } else {
        cached100kDomains = []
      }
    } catch {
      cached100kDomains = []
    }
  }
  if (!cached100kSummary) {
    try {
      const sumPath = join(process.cwd(), 'data', 'source-audit', 'summary.json')
      if (existsSync(sumPath)) {
        cached100kSummary = JSON.parse(readFileSync(sumPath, 'utf8'))
      } else {
        cached100kSummary = {}
      }
    } catch {
      cached100kSummary = {}
    }
  }
  return {
    domains: cached100kDomains,
    // If the audit summary is unavailable, report only the loaded registry size.
    // Never infer a 100,000-domain count from the connector's name.
    totalDomains: cached100kSummary?.totalDomains ?? cached100kDomains.length,
    activeCount: cached100kDomains.length,
  }
}

function decodeXml(value: string): string {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([\da-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'")
}

async function fetchPublicWebSearch(query: string, signal: AbortSignal, limit = 8): Promise<ConnectorSearchResult[]> {
  // DuckDuckGo's HTML endpoint currently responds with an anomaly challenge
  // from server environments. Bing RSS is an unauthenticated search feed with
  // ordinary title/link/snippet records and returns quickly for chat retrieval.
  const url = new URL('https://www.bing.com/search')
  url.searchParams.set('format', 'rss')
  url.searchParams.set('setlang', 'en-US')
  url.searchParams.set('cc', 'US')
  url.searchParams.set('q', query.trim().slice(0, 300))
  const xml = await fetchBoundedText(url.href, signal, 5000)
  const results: ConnectorSearchResult[] = []
  for (const match of xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)) {
    const item = match[1]
    const get = (tag: string) => item.match(new RegExp(`<${tag}>([\\s\\S]*?)<\\/${tag}>`, 'i'))?.[1] ?? ''
    const title = clean(decodeXml(get('title')))
    const href = decodeXml(get('link')).trim()
    const description = clean(decodeXml(get('description')))
    if (!title || !/^https?:\/\//i.test(href)) continue
    try {
      const parsed = new URL(href)
      if (parsed.username || parsed.password) continue
      results.push({
        connectorId: 'bing-web',
        category: 'web',
        title: title.slice(0, 300),
        url: parsed.href,
        text: description.slice(0, 6000) || title,
        origin: 'Bing Web Search (RSS)',
        publishedAt: get('pubDate') ? new Date(decodeXml(get('pubDate'))).toISOString().slice(0, 10) : undefined,
      })
    } catch { /* ignore malformed feed entries */ }
    if (results.length >= limit) break
  }
  return results
}

// A configured credential does not guarantee that an upstream actor is
// responding. Back off briefly after an Apify failure so the live-search
// fallback can keep serving results without paying the same timeout each time.
let apifySearchUnavailableUntil = 0

const externalWebConnectors: SourceConnector[] = ([
  { id: 'apify-web', name: 'Apify Google Search', envKey: 'APIFY_API_TOKEN' },
  { id: 'composio-web', name: 'Composio Tavily Search', envKey: 'COMPOSIO_API_KEY' },
]).map(({ id, name, envKey }): SourceConnector => ({
  id,
  name,
  envKey,
  categories: ['web'],
  authRequired: true,
  operations: ['search'],
  rateLimit: 'Provider plan limits',
  cachingTtlSeconds: 300,
  usageRights: 'Provider terms apply',
  metadataFields: ['title', 'url', 'description'],
  errorBehavior: 'fail_open_empty',
  isConfigured: () => Boolean(process.env[envKey]?.trim()) && (id !== 'composio-web' || Boolean(process.env.COMPOSIO_TAVILY_ACCOUNT_ID?.trim())),
  healthStatus: () => {
    const configured = Boolean(process.env[envKey]?.trim()) && (id !== 'composio-web' || Boolean(process.env.COMPOSIO_TAVILY_ACCOUNT_ID?.trim()))
    if (!configured) return 'awaiting_credentials'
    if (id === 'apify-web' && Date.now() < apifySearchUnavailableUntil) return 'degraded'
    return 'ready'
  },
  async search(query, signal, limit = 8) {
    const key = process.env[envKey]?.trim()
    if (!key) return []
    if (id === 'apify-web' && Date.now() < apifySearchUnavailableUntil) {
      throw new Error('Apify search is in a short retry backoff after an upstream failure')
    }
    const count = Math.max(1, Math.min(limit, 10))
    const headers = { 'Content-Type': 'application/json' }
    let rows: unknown
    if (id === 'apify-web') {
      let pages: unknown
      try {
        pages = await fetchBoundedJson(
          'https://api.apify.com/v2/actors/apify~google-search-scraper/run-sync-get-dataset-items',
          signal, { ...headers, Authorization: `Bearer ${key}` }, 1200,
          { queries: query.replace(/\s+/g, ' ').trim(), maxPagesPerQuery: 1, resultsPerPage: count },
        )
      } catch (error) {
        apifySearchUnavailableUntil = Date.now() + 60_000
        throw error
      }
      if (Array.isArray(pages)) {
        rows = pages.flatMap(page => Array.isArray(page?.organicResults) ? page.organicResults : [])
      }
    } else {
      const response = await fetchBoundedJson(
        'https://backend.composio.dev/api/v3/tools/execute/TAVILY_SEARCH',
        signal, { ...headers, 'x-api-key': key }, 5500,
        {
          connected_account_id: process.env.COMPOSIO_TAVILY_ACCOUNT_ID!.trim(),
          version: '20261103_00',
          arguments: { query, max_results: count },
        },
      )
      if (response?.successful === false) throw new Error('Composio search failed')
      rows = response?.data?.results
    }
    if (!Array.isArray(rows)) throw new Error('Unexpected search response')
    return rows.flatMap((row): ConnectorSearchResult[] => {
      if (typeof row?.url !== 'string' || !/^https?:\/\//i.test(row.url)) return []
      const url = URL.parse(row.url)
      if (!url || url.username || url.password) return []
      const snippet = row.description ?? row.content
      return [{
        connectorId: id,
        category: 'web',
        title: typeof row.title === 'string' ? clean(row.title).slice(0, 300) : url.hostname,
        url: url.href,
        text: typeof snippet === 'string' ? clean(snippet).slice(0, 6000) : '',
        origin: name,
      }]
    }).slice(0, count)
  },
}))

export const SOURCE_CONNECTORS: SourceConnector[] = [
  ...externalWebConnectors,
  {
    id: 'brave-web',
    name: 'Brave Web Search',
    categories: ['web', 'news'],
    authRequired: true,
    envKey: 'BRAVE_SEARCH_API_KEY',
    operations: ['search'],
    rateLimit: '1 req/sec (plan dependent)',
    cachingTtlSeconds: 120,
    usageRights: 'Commercial API snippet & link attribution',
    metadataFields: ['title', 'url', 'description', 'age'],
    errorBehavior: 'fail_open_empty',
    isConfigured: () => Boolean(process.env.BRAVE_SEARCH_API_KEY),
    healthStatus: () => (process.env.BRAVE_SEARCH_API_KEY ? 'ready' : 'awaiting_credentials'),
    async search(query, signal, limit = 8, options = {}) {
      const key = process.env.BRAVE_SEARCH_API_KEY
      if (!key) return []
      const searchUrl = new URL('https://api.search.brave.com/res/v1/web/search')
      searchUrl.searchParams.set('q', query)
      searchUrl.searchParams.set('count', String(limit))
      if (Number.isInteger(options.page) && options.page! > 0) {
        searchUrl.searchParams.set('offset', String(options.page))
      }
      if (options.country) searchUrl.searchParams.set('country', options.country)
      if (options.language) searchUrl.searchParams.set('search_lang', options.language)
      const data = await fetchBoundedJson(
        searchUrl.toString(),
        signal,
        { 'X-Subscription-Token': key },
      )
      options.onPageInfo?.({ hasMore: data?.query?.more_results_available === true })
      return (data?.web?.results ?? [])
        .filter((row: { url?: string }) => /^https?:\/\//.test(row.url ?? ''))
        .map((row: { title?: string; url: string; description?: string; age?: string }) => ({
          connectorId: 'brave-web',
          category: 'web' as const,
          title: clean(row.title ?? row.url),
          url: row.url,
          text: clean(row.description ?? '').slice(0, 6000),
          origin: 'Brave Web Search',
          publishedAt: row.age,
        }))
    },
  },
  {
    id: 'wikipedia',
    name: 'Wikipedia (MediaWiki)',
    categories: ['encyclopedia'],
    authRequired: false,
    operations: ['search', 'lookup', 'metadata'],
    rateLimit: '200 req/sec polite',
    cachingTtlSeconds: 600,
    usageRights: 'CC BY-SA 4.0',
    metadataFields: ['title', 'fullurl', 'extract'],
    errorBehavior: 'fail_open_empty',
    isConfigured: () => true,
    healthStatus: () => 'ready',
    async search(query, signal, limit = 4) {
      const data = await fetchBoundedJson(
        `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(query)}&gsrlimit=${limit}&prop=extracts%7Cinfo&exintro=1&explaintext=1&inprop=url&format=json`,
        signal,
      )
      const pages = Object.values(data?.query?.pages ?? {}) as Array<{ title?: string; fullurl?: string; extract?: string }>
      return pages
        .filter((p) => p.fullurl && p.extract)
        .map((p) => ({
          connectorId: 'wikipedia',
          category: 'encyclopedia' as const,
          title: p.title ?? 'Wikipedia article',
          url: p.fullurl!,
          text: clean(p.extract!).slice(0, 6000),
          origin: 'Wikipedia (CC BY-SA 4.0)',
          license: 'CC BY-SA 4.0',
        }))
    },
  },
  {
    id: 'wikidata',
    name: 'Wikidata Knowledge Graph',
    categories: ['knowledge-graph'],
    authRequired: false,
    operations: ['search', 'lookup'],
    rateLimit: 'Polite Bot Policy',
    cachingTtlSeconds: 600,
    usageRights: 'CC0 1.0 Public Domain',
    metadataFields: ['id', 'label', 'description', 'concepturi'],
    errorBehavior: 'fail_open_empty',
    isConfigured: () => true,
    healthStatus: () => 'ready',
    async search(query, signal, limit = 4) {
      const data = await fetchBoundedJson(
        `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(query)}&language=en&limit=${limit}&format=json`,
        signal,
      )
      return (data?.search ?? [])
        .filter((item: { concepturi?: string; label?: string }) => item.concepturi && item.label)
        .map((item: { id: string; label: string; description?: string; concepturi: string }) => ({
          connectorId: 'wikidata',
          category: 'knowledge-graph' as const,
          title: `${item.label} (${item.id})`,
          url: item.concepturi,
          text: clean(item.description ?? 'Wikidata structured entity.'),
          origin: 'Wikidata Knowledge Graph',
          license: 'CC0 1.0',
        }))
    },
  },
  {
    id: 'openalex',
    name: 'OpenAlex Academic',
    categories: ['academic'],
    authRequired: false,
    operations: ['search', 'metadata'],
    rateLimit: '10 req/sec polite pool',
    cachingTtlSeconds: 900,
    usageRights: 'CC0 metadata',
    metadataFields: ['title', 'doi', 'publication_year', 'cited_by_count', 'authorships'],
    errorBehavior: 'fail_open_empty',
    isConfigured: () => true,
    healthStatus: () => 'ready',
    async search(query, signal, limit = 4) {
      const data = await fetchBoundedJson(
        `https://api.openalex.org/works?search=${encodeURIComponent(query)}&per-page=${limit}&select=id,doi,title,publication_year,cited_by_count,primary_location,authorships`,
        signal,
      )
      return (data?.results ?? [])
        .filter((w: { title?: string; id?: string; doi?: string }) => w.title && (w.doi || w.id))
        .map((w: { id: string; doi?: string; title: string; publication_year?: number; cited_by_count?: number; authorships?: Array<{ author?: { display_name?: string } }> }) => ({
          connectorId: 'openalex',
          category: 'academic' as const,
          title: clean(w.title),
          url: w.doi && /^https?:\/\//.test(w.doi) ? w.doi : w.id,
          text: `OpenAlex scholarly work (${w.publication_year ?? 'n.d.'}), cited by ${w.cited_by_count ?? 0} works.`,
          origin: 'OpenAlex Academic',
          publishedAt: w.publication_year ? String(w.publication_year) : undefined,
          doi: w.doi,
          authors: w.authorships?.map((authorship) => authorship.author?.display_name).filter((name): name is string => Boolean(name)).slice(0, 6),
          license: 'CC0 metadata',
        }))
    },
  },
  {
    id: 'crossref',
    name: 'Crossref DOI Registry',
    categories: ['academic'],
    authRequired: false,
    operations: ['search', 'lookup', 'metadata'],
    rateLimit: '50 req/sec polite',
    cachingTtlSeconds: 900,
    usageRights: 'Public bibliographic metadata',
    metadataFields: ['title', 'URL', 'abstract', 'DOI', 'published'],
    errorBehavior: 'fail_open_empty',
    isConfigured: () => true,
    healthStatus: () => 'ready',
    async search(query, signal, limit = 4) {
      const data = await fetchBoundedJson(
        `https://api.crossref.org/works?query=${encodeURIComponent(query)}&rows=${limit}&select=title,URL,abstract,DOI,published,author`,
        signal,
      )
      return (data?.message?.items ?? [])
        .filter((w: { URL?: string }) => /^https?:\/\//.test(w.URL ?? ''))
        .map((w: { title?: string[]; URL: string; abstract?: string; DOI?: string; published?: { 'date-parts'?: number[][] }; author?: Array<{ given?: string; family?: string }> }) => ({
          connectorId: 'crossref',
          category: 'academic' as const,
          title: clean(w.title?.[0] ?? 'Scholarly record'),
          url: w.URL,
          text: clean(w.abstract ?? 'Bibliographic record only; no abstract available.').slice(0, 6000),
          origin: 'Crossref DOI',
          doi: w.DOI,
          authors: w.author?.map((author) => [author.given, author.family].filter(Boolean).join(' ')).filter(Boolean).slice(0, 6),
          publishedAt: w.published?.['date-parts']?.[0]?.[0] ? String(w.published['date-parts'][0][0]) : undefined,
        }))
    },
  },
  {
    id: 'pubmed',
    name: 'PubMed / NCBI',
    categories: ['biomedical', 'academic'],
    authRequired: false,
    operations: ['search', 'metadata'],
    rateLimit: '3 req/sec without API key',
    cachingTtlSeconds: 900,
    usageRights: 'Public domain NLM metadata',
    metadataFields: ['uid', 'title', 'pubdate', 'source'],
    errorBehavior: 'fail_open_empty',
    isConfigured: () => true,
    healthStatus: () => 'ready',
    async search(query, signal, limit = 4) {
      const searchRes = await fetchBoundedJson(
        `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&term=${encodeURIComponent(query)}&retmax=${limit}&retmode=json`,
        signal,
      )
      const ids: string[] = searchRes?.esearchresult?.idlist ?? []
      if (!ids.length) return []
      const summary = await fetchBoundedJson(
        `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&id=${ids.join(',')}&retmode=json`,
        signal,
      )
      return ids
        .map((id) => {
          const doc = summary?.result?.[id]
          if (!doc?.title) return null
          return {
            connectorId: 'pubmed',
            category: 'biomedical' as const,
            title: clean(doc.title),
            url: `https://pubmed.ncbi.nlm.nih.gov/${id}/`,
            text: `PubMed indexed article in ${doc.source ?? 'journal'} (${doc.pubdate ?? 'n.d.'}).`,
            origin: 'PubMed / NCBI',
            publishedAt: doc.pubdate,
          }
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x))
    },
  },
  {
    id: 'europepmc',
    name: 'Europe PMC',
    categories: ['biomedical', 'academic'],
    authRequired: false,
    operations: ['search', 'metadata'],
    rateLimit: 'Polite REST access',
    cachingTtlSeconds: 900,
    usageRights: 'Open-access abstracts & metadata',
    metadataFields: ['title', 'abstractText', 'pubYear', 'source', 'id'],
    errorBehavior: 'fail_open_empty',
    isConfigured: () => true,
    healthStatus: () => 'ready',
    async search(query, signal, limit = 4) {
      const data = await fetchBoundedJson(
        `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${encodeURIComponent(query)}&format=json&resultType=core&pageSize=${limit}`,
        signal,
      )
      return (data?.resultList?.result ?? [])
        .filter((p: { source?: string; id?: string; title?: string; abstractText?: string }) =>
          /^[A-Z]+$/.test(p.source ?? '') && /^[a-z0-9_-]+$/i.test(p.id ?? '') && p.title && p.abstractText,
        )
        .map((p: { source: string; id: string; title: string; abstractText: string; pubYear?: string }) => ({
          connectorId: 'europepmc',
          category: 'biomedical' as const,
          title: clean(p.title),
          url: `https://europepmc.org/article/${p.source}/${p.id}`,
          text: clean(p.abstractText).slice(0, 6000),
          origin: 'Europe PMC',
          publishedAt: p.pubYear,
        }))
    },
  },
  {
    id: 'arxiv',
    name: 'arXiv Preprints',
    categories: ['preprints', 'academic'],
    authRequired: false,
    operations: ['search'],
    rateLimit: '1 req/3sec recommended',
    cachingTtlSeconds: 900,
    usageRights: 'arXiv open-access metadata',
    metadataFields: ['id', 'title', 'summary', 'published'],
    errorBehavior: 'fail_open_empty',
    isConfigured: () => true,
    healthStatus: () => 'ready',
    async search(query, signal, limit = 4) {
      const xml = await fetchBoundedText(
        `https://export.arxiv.org/api/query?search_query=all:${encodeURIComponent(query)}&start=0&max_results=${limit}`,
        signal,
      )
      const entries = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)]
      return entries
        .map((match) => {
          const block = match[1]
          const id = block.match(/<id>([\s\S]*?)<\/id>/)?.[1]?.trim() ?? ''
          const title = clean(block.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? '')
          const summary = clean(block.match(/<summary>([\s\S]*?)<\/summary>/)?.[1] ?? '')
          const published = block.match(/<published>(\d{4}-\d{2}-\d{2})/)?.[1]
          if (!/^https?:\/\//.test(id) || !title) return null
          return {
            connectorId: 'arxiv',
            category: 'preprints' as const,
            title,
            url: id,
            text: summary.slice(0, 6000),
            origin: 'arXiv Preprint',
            publishedAt: published,
          }
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x))
    },
  },
  {
    id: 'openlibrary',
    name: 'Open Library Books',
    categories: ['books'],
    authRequired: false,
    operations: ['search', 'metadata'],
    rateLimit: 'Polite REST access',
    cachingTtlSeconds: 1800,
    usageRights: 'Public bibliographic metadata',
    metadataFields: ['title', 'author_name', 'first_publish_year', 'key'],
    errorBehavior: 'fail_open_empty',
    isConfigured: () => true,
    healthStatus: () => 'ready',
    async search(query, signal, limit = 4) {
      const data = await fetchBoundedJson(
        `https://openlibrary.org/search.json?q=${encodeURIComponent(query)}&limit=${limit}&fields=key,title,author_name,first_publish_year`,
        signal,
      )
      return (data?.docs ?? [])
        .filter((d: { key?: string; title?: string }) => d.key && d.title)
        .map((d: { key: string; title: string; author_name?: string[]; first_publish_year?: number }) => ({
          connectorId: 'openlibrary',
          category: 'books' as const,
          title: d.title,
          url: `https://openlibrary.org${d.key}`,
          text: `Book by ${d.author_name?.slice(0, 3).join(', ') || 'Unknown author'} (first published ${d.first_publish_year ?? 'n.d.'}).`,
          origin: 'Open Library',
          publishedAt: d.first_publish_year ? String(d.first_publish_year) : undefined,
          authors: d.author_name?.slice(0, 3),
        }))
    },
  },
  {
    id: 'hackernews',
    name: 'Hacker News (Algolia)',
    categories: ['news'],
    authRequired: false,
    operations: ['search'],
    rateLimit: '10,000 req/hr',
    cachingTtlSeconds: 300,
    usageRights: 'Public story index',
    metadataFields: ['title', 'url', 'story_text', 'created_at'],
    errorBehavior: 'fail_open_empty',
    isConfigured: () => true,
    healthStatus: () => 'ready',
    async search(query, signal, limit = 4) {
      const data = await fetchBoundedJson(
        `https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(query)}&tags=story&hitsPerPage=${limit}`,
        signal,
      )
      return (data?.hits ?? [])
        .filter((s: { title?: string; objectID?: string }) => s.title && /^\d+$/.test(s.objectID ?? ''))
        .map((s: { title: string; url?: string; story_text?: string; objectID: string; created_at?: string }) => ({
          connectorId: 'hackernews',
          category: 'news' as const,
          title: clean(s.title),
          url: /^https?:\/\//.test(s.url ?? '') ? s.url! : `https://news.ycombinator.com/item?id=${s.objectID}`,
          text: clean(s.story_text ?? 'Community tech discussion link.').slice(0, 6000),
          origin: 'Hacker News',
          publishedAt: s.created_at?.slice(0, 10),
        }))
    },
  },
  {
    id: 'wikimedia-commons',
    name: 'Wikimedia Commons',
    categories: ['media'],
    authRequired: false,
    operations: ['search', 'metadata'],
    rateLimit: 'Polite Bot Policy',
    cachingTtlSeconds: 900,
    usageRights: 'Creative Commons / Public Domain (file-specific attribution)',
    metadataFields: ['title', 'url', 'descriptionurl', 'extmetadata'],
    errorBehavior: 'fail_open_empty',
    isConfigured: () => true,
    healthStatus: () => 'ready',
    async search(query, signal, limit = 4) {
      const data = await fetchBoundedJson(
        `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(query)}&gsrlimit=${limit}&prop=imageinfo&iiprop=url%7Cextmetadata&format=json`,
        signal,
      )
      const pages = Object.values(data?.query?.pages ?? {}) as Array<{
        title?: string
        imageinfo?: Array<{
          descriptionurl?: string
          extmetadata?: { LicenseShortName?: { value?: string }; ImageDescription?: { value?: string } }
        }>
      }>
      return pages.flatMap((page) => {
        const info = page.imageinfo?.[0]
        if (!info?.descriptionurl) return []
        const license = clean(info.extmetadata?.LicenseShortName?.value ?? 'See Wikimedia file page')
        const description = clean(info.extmetadata?.ImageDescription?.value ?? page.title ?? 'Wikimedia Commons file')
        return [{
          connectorId: 'wikimedia-commons',
          category: 'media' as const,
          title: clean(page.title?.replace(/^File:/, '') ?? 'Commons media'),
          url: info.descriptionurl,
          text: description.slice(0, 2000),
          origin: 'Wikimedia Commons',
          license,
        }]
      })
    },
  },
  {
    id: 'internet-archive',
    name: 'Internet Archive',
    categories: ['archive', 'books'],
    authRequired: false,
    operations: ['search', 'metadata'],
    rateLimit: 'Polite REST access',
    cachingTtlSeconds: 1800,
    usageRights: 'Item-specific public / open archive rights',
    metadataFields: ['identifier', 'title', 'creator', 'year', 'mediatype'],
    errorBehavior: 'fail_open_empty',
    isConfigured: () => true,
    healthStatus: () => 'ready',
    async search(query, signal, limit = 4) {
      const data = await fetchBoundedJson(
        `https://archive.org/advancedsearch.php?q=${encodeURIComponent(query)}&fl[]=identifier&fl[]=title&fl[]=creator&fl[]=year&fl[]=mediatype&rows=${limit}&page=1&output=json`,
        signal,
      )
      return (data?.response?.docs ?? [])
        .filter((d: { identifier?: string; title?: string }) => d.identifier && d.title)
        .map((d: { identifier: string; title: string; creator?: string | string[]; year?: string; mediatype?: string }) => {
          const creator = Array.isArray(d.creator) ? d.creator.join(', ') : d.creator
          return {
            connectorId: 'internet-archive',
            category: 'archive' as const,
            title: clean(String(d.title)),
            url: `https://archive.org/details/${encodeURIComponent(d.identifier)}`,
            text: `Internet Archive ${d.mediatype ?? 'item'}${creator ? ` by ${clean(creator)}` : ''}${d.year ? ` (${d.year})` : ''}.`,
            origin: 'Internet Archive',
            publishedAt: d.year ? String(d.year) : undefined,
          }
        })
    },
  },
  {
    id: 'doaj',
    name: 'DOAJ Open Access Journals',
    categories: ['academic'],
    authRequired: false,
    operations: ['search', 'metadata'],
    rateLimit: 'Polite REST access',
    cachingTtlSeconds: 1800,
    usageRights: 'Open-access scholarly metadata (CC BY-SA)',
    metadataFields: ['title', 'authors', 'year', 'journal', 'link'],
    errorBehavior: 'fail_open_empty',
    isConfigured: () => true,
    healthStatus: () => 'ready',
    async search(query, signal, limit = 4) {
      const data = await fetchBoundedJson(
        `https://doaj.org/api/search/articles/${encodeURIComponent(query)}?pageSize=${limit}`,
        signal,
      )
      return (data?.results ?? [])
        .map((r: { bibjson?: { title?: string; year?: string; abstract?: string; link?: Array<{ url?: string }> } }) => {
          const b = r.bibjson
          const url = b?.link?.find((l) => /^https?:\/\//.test(l.url ?? ''))?.url
          if (!b?.title || !url) return null
          return {
            connectorId: 'doaj',
            category: 'academic' as const,
            title: clean(b.title),
            url,
            text: clean(b.abstract ?? 'Open-access peer-reviewed article indexed in DOAJ.').slice(0, 6000),
            origin: 'DOAJ Open Access',
            publishedAt: b.year,
          }
        })
        .filter((x: unknown): x is NonNullable<typeof x> => Boolean(x))
    },
  },
  {
    id: 'worldbank',
    name: 'World Bank Open Data',
    categories: ['archive', 'academic'],
    authRequired: false,
    operations: ['search', 'metadata'],
    rateLimit: 'Public Open Data API',
    cachingTtlSeconds: 3600,
    usageRights: 'CC BY 4.0 World Bank Open Data',
    metadataFields: ['id', 'name', 'sourceNote'],
    errorBehavior: 'fail_open_empty',
    isConfigured: () => true,
    healthStatus: () => 'ready',
    async search(query, signal, limit = 4) {
      const data = await fetchBoundedJson(
        `https://api.worldbank.org/v2/topic?format=json`,
        signal,
      )
      const list = Array.isArray(data) && Array.isArray(data[1]) ? (data[1] as Array<{ id: string; value: string; sourceNote?: string }>) : []
      const q = query.toLowerCase()
      const matched = list.filter((t) => t.value.toLowerCase().includes(q) || (t.sourceNote ?? '').toLowerCase().includes(q)).slice(0, limit)
      return matched.map((t) => ({
        connectorId: 'worldbank',
        category: 'archive' as const,
        title: `World Bank Data Topic: ${t.value}`,
        url: `https://data.worldbank.org/topic/${encodeURIComponent(t.value.toLowerCase().replace(/\s+/g, '-'))}`,
        text: clean(t.sourceNote ?? t.value).slice(0, 2000),
        origin: 'World Bank Open Data',
        license: 'CC BY 4.0',
      }))
    },
  },
  {
    id: 'semantic-scholar',
    name: 'Semantic Scholar Graph',
    categories: ['academic'],
    authRequired: true,
    envKey: 'SEMANTIC_SCHOLAR_API_KEY',
    operations: ['search', 'metadata'],
    rateLimit: 'Key-gated 1 req/sec+',
    cachingTtlSeconds: 900,
    usageRights: 'Semantic Scholar API License (attribution required)',
    metadataFields: ['title', 'url', 'year', 'citationCount', 'abstract'],
    errorBehavior: 'fail_open_empty',
    isConfigured: () => Boolean(process.env.SEMANTIC_SCHOLAR_API_KEY),
    healthStatus: () => (process.env.SEMANTIC_SCHOLAR_API_KEY ? 'ready' : 'awaiting_credentials'),
    async search(query, signal, limit = 4) {
      const key = process.env.SEMANTIC_SCHOLAR_API_KEY
      if (!key) return []
      const data = await fetchBoundedJson(
        `https://api.semanticscholar.org/graph/v1/paper/search?query=${encodeURIComponent(query)}&limit=${limit}&fields=title,url,year,citationCount,abstract`,
        signal,
        { 'x-api-key': key },
      )
      return (data?.data ?? [])
        .filter((p: { url?: string; title?: string }) => p.url && p.title)
        .map((p: { title: string; url: string; year?: number; citationCount?: number; abstract?: string }) => ({
          connectorId: 'semantic-scholar',
          category: 'academic' as const,
          title: clean(p.title),
          url: p.url,
          text: clean(p.abstract ?? `Semantic Scholar paper (${p.year ?? 'n.d.'}), ${p.citationCount ?? 0} citations.`).slice(0, 6000),
          origin: 'Semantic Scholar',
          publishedAt: p.year ? String(p.year) : undefined,
        }))
    },
  },
  {
    id: 'youtube-data',
    name: 'YouTube Data API',
    categories: ['video'],
    authRequired: true,
    envKey: 'YOUTUBE_API_KEY',
    operations: ['search'],
    rateLimit: '10,000 quota units/day',
    cachingTtlSeconds: 600,
    usageRights: 'YouTube API Terms of Service (metadata only)',
    metadataFields: ['videoId', 'title', 'description', 'channelTitle', 'publishedAt'],
    errorBehavior: 'fail_open_empty',
    isConfigured: () => Boolean(process.env.YOUTUBE_API_KEY),
    healthStatus: () => (process.env.YOUTUBE_API_KEY ? 'ready' : 'awaiting_credentials'),
    async search(query, signal, limit = 4) {
      const key = process.env.YOUTUBE_API_KEY
      if (!key) return []
      const data = await fetchBoundedJson(
        `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=${limit}&q=${encodeURIComponent(query)}&key=${encodeURIComponent(key)}`,
        signal,
      )
      return (data?.items ?? [])
        .filter((item: { id?: { videoId?: string }; snippet?: { title?: string } }) => item.id?.videoId && item.snippet?.title)
        .map((item: { id: { videoId: string }; snippet: { title: string; description?: string; channelTitle?: string; publishedAt?: string } }) => ({
          connectorId: 'youtube-data',
          category: 'video' as const,
          title: clean(item.snippet.title),
          url: `https://www.youtube.com/watch?v=${item.id.videoId}`,
          text: clean(`${item.snippet.channelTitle ? `Channel: ${item.snippet.channelTitle}. ` : ''}${item.snippet.description ?? ''}`).slice(0, 6000),
          origin: 'YouTube Data API',
          publishedAt: item.snippet.publishedAt?.slice(0, 10),
        }))
    },
  },
  {
    id: 'bing-web',
    name: 'Bing Live Web Search',
    categories: ['web', 'news'],
    authRequired: false,
    operations: ['search'],
    rateLimit: 'Polite public search',
    cachingTtlSeconds: 180,
    usageRights: 'Public web search snippets & links',
    metadataFields: ['title', 'url', 'snippet'],
    errorBehavior: 'fail_open_empty',
    isConfigured: () => true,
    healthStatus: () => 'ready',
    async search(query, signal, limit = 6) {
      return fetchPublicWebSearch(query, signal, limit)
    },
  },
  {
    id: 'domain-100k',
    name: '100K Domain Index',
    categories: ['domain-index'],
    authRequired: false,
    operations: ['search', 'lookup'],
    rateLimit: 'Local 100K audit pool + bounded HTTPS probe',
    cachingTtlSeconds: 300,
    usageRights: 'Verified active domains from 100K source audit',
    metadataFields: ['domain', 'url', 'title', 'snippet'],
    errorBehavior: 'fail_open_empty',
    isConfigured: () => true,
    healthStatus: () => 'ready',
    async search(query, signal, limit = 6) {
      const pool = load100kDomainPool()
      const terms = [...new Set(query.toLowerCase().match(/[a-z0-9]{2,}/g) ?? [])]
      const scored = pool.domains
        .map((domain) => {
          const hits = terms.filter((t) => domain.includes(t)).length
          return { domain, hits }
        })
        .filter((item) => item.hits > 0)
        .sort((a, b) => b.hits - a.hits || a.domain.length - b.domain.length)
        .slice(0, 4)

      const results: ConnectorSearchResult[] = []

      if (scored.length > 0) {
        const fetched = await Promise.allSettled(
          scored.map(async ({ domain }) => {
            const url = `https://${domain}/`
            const html = await fetchBoundedText(url, signal, 3000)
            const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
            const descMatch =
              html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([\s\S]*?)["']/i)
              || html.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([\s\S]*?)["']/i)
            const title = clean(titleMatch?.[1] || domain) || domain
            const desc = clean(descMatch?.[1] || '')
            const snippet = desc || clean(html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ')).slice(0, 400)
            return {
              connectorId: 'domain-100k',
              category: 'domain-index' as const,
              title: `${title} (${domain})`,
              url,
              text: `${snippet || `Verified active domain from 100K source audit (${pool.activeCount} active of ${pool.totalDomains.toLocaleString()} audited).`}`.slice(0, 6000),
              origin: `100K Domain Index (${pool.activeCount} active)`,
            }
          }),
        )
        for (const outcome of fetched) {
          if (outcome.status === 'fulfilled') results.push(outcome.value)
        }
      }

      // Also query live web and cross-reference against verified 100K active domains
      if (results.length < limit) {
        const domainSet = new Set(pool.domains)
        const webRows = await fetchPublicWebSearch(query, signal, 8).catch(() => [])
        for (const row of webRows) {
          if (results.length >= limit) break
          let host = ''
          try {
            host = new URL(row.url).hostname.replace(/^www\./, '').toLowerCase()
          } catch { /* ignore */ }
          const in100k = host && (domainSet.has(host) || pool.domains.some((d) => host.endsWith(`.${d}`)))
          if (in100k || results.length < 3) {
            results.push({
              ...row,
              connectorId: 'domain-100k',
              category: 'domain-index',
              origin: in100k
                ? `100K Domain Index · Verified (${host})`
                : `100K Domain Index · Web Cross-Ref (${pool.activeCount} active / 100K pool)`,
            })
          }
        }
      }

      return results.slice(0, limit)
    },
  },
]

export function listSourceConnectorsSummary() {
  return SOURCE_CONNECTORS.map((c) => ({
    id: c.id,
    name: c.name,
    categories: c.categories,
    authRequired: c.authRequired,
    envKey: c.envKey ?? null,
    health: c.healthStatus(),
    usageRights: c.usageRights,
    rateLimit: c.rateLimit,
  }))
}
