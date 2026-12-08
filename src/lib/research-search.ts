import {
  SOURCE_CONNECTORS,
  listSourceConnectorsSummary,
  type ConnectorSearchResult,
  type SourceCategory,
} from './source-connectors.ts'
import { applyResearchSourceFilters, type ResearchSourceFilterInput } from './research-source-filters.ts'
import { getResearchSearchCache, makeResearchSearchCacheKey, setResearchSearchCache } from './research-search-cache.ts'

export type ResearchSource = {
  id: number
  title: string
  url: string
  text: string
  origin: string
  connectorId?: string
  category?: SourceCategory
  publishedAt?: string
  license?: string
  doi?: string
  authors?: string[]
}

export type ConnectorSearchDiagnostic = {
  id: string
  name: string
  status: 'success' | 'empty' | 'error' | 'awaiting_credentials'
  elapsedMs: number | null
  resultCount: number
  hasMore?: boolean
  cacheStatus?: 'hit' | 'miss'
}

export async function searchResearchSources(
  query: string,
  signal: AbortSignal,
  categories?: SourceCategory[],
  filters: ResearchSourceFilterInput = {},
  options: { page?: number; onDiagnostics?: (diagnostics: ConnectorSearchDiagnostic[]) => void } = {},
): Promise<Omit<ResearchSource, 'id'>[]> {
  signal.throwIfAborted()
  const normalizedQuery =
    query.replace(/^(how (does|do|can)|what (is|are)|why (does|do))\s+/i, '').replace(/[?]/g, '').trim() || query

  const matchingConnectors = SOURCE_CONNECTORS.filter((connector) => {
    if (!categories || categories.length === 0) return true
    return connector.categories.some((cat) => categories.includes(cat))
  })
  const activeConnectors = matchingConnectors.filter((connector) => connector.isConfigured())

  const diagnostics: ConnectorSearchDiagnostic[] = matchingConnectors
    .filter((connector) => !connector.isConfigured())
    .map((connector) => ({ id: connector.id, name: connector.name, status: 'awaiting_credentials', elapsedMs: null, resultCount: 0 }))
  if (!activeConnectors.length) {
    options.onDiagnostics?.(diagnostics.sort((a, b) => a.name.localeCompare(b.name)))
    throw new Error('No configured source connectors match the selected filter.')
  }
  const settled = await Promise.all(activeConnectors.map(async (connector) => {
    const startedAt = performance.now()
    let connectorHasMore = false
    try {
      const page = connector.id === 'brave-web' ? options.page ?? 0 : 0
      const cacheKey = makeResearchSearchCacheKey({ connectorId: connector.id, query: normalizedQuery, language: filters.language, country: filters.country, page })
      const cached = getResearchSearchCache(cacheKey)
      const cacheStatus = cached ? 'hit' : 'miss'
      let rows: ConnectorSearchResult[]
      if (cached) {
        rows = cached.rows
        connectorHasMore = cached.hasMore
      } else {
        rows = await connector.search(normalizedQuery, signal, undefined, {
          language: filters.language,
          country: filters.country,
          ...(connector.id === 'brave-web' ? { page, onPageInfo: (info: { hasMore: boolean }) => { connectorHasMore = info.hasMore } } : {}),
        })
        signal.throwIfAborted()
        setResearchSearchCache(cacheKey, { rows, hasMore: connectorHasMore }, connector.cachingTtlSeconds)
      }
      diagnostics.push({ id: connector.id, name: connector.name, status: rows.length ? 'success' : 'empty', elapsedMs: Math.round(performance.now() - startedAt), resultCount: rows.length, cacheStatus, ...(connector.id === 'brave-web' ? { hasMore: connectorHasMore } : {}) })
      return { status: 'fulfilled' as const, value: rows }
    } catch {
      diagnostics.push({ id: connector.id, name: connector.name, status: 'error', elapsedMs: Math.round(performance.now() - startedAt), resultCount: 0 })
      return { status: 'rejected' as const, reason: new Error('Source connector request failed') }
    }
  }))
  signal.throwIfAborted()
  options.onDiagnostics?.(diagnostics.sort((a, b) => a.name.localeCompare(b.name)))

  const results: ConnectorSearchResult[] = []
  for (const outcome of settled) {
    if (outcome.status === 'fulfilled') {
      results.push(...outcome.value)
    }
  }

  if (!results.length) {
    throw new Error('No sources retrieved. Try a more specific query or broaden your source filter.')
  }

  const stopWords = new Set(['about', 'after', 'before', 'between', 'from', 'into', 'that', 'this', 'with', 'what', 'when', 'where', 'which', 'while', 'who', 'whom', 'will', 'does', 'have', 'their', 'there', 'these', 'those', 'using', 'based', 'latest', 'current', 'verified', 'sources'])
  const terms = [...new Set(normalizedQuery.toLocaleLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? [])]
    .filter((term) => !stopWords.has(term))
  const minimumMatches = terms.length <= 2 ? terms.length : Math.max(2, Math.ceil(terms.length * 0.35))
  const scoredResults = terms.length === 0
    ? results.map((row) => ({ row, score: 1, titleMatches: 1, totalMatches: 1 }))
    : results.map((row) => {
        const title = `${row.title} ${row.url}`.toLocaleLowerCase()
        const text = `${title} ${row.text}`.toLocaleLowerCase()
        const titleMatches = terms.filter((term) => title.includes(term)).length
        const totalMatches = terms.filter((term) => text.includes(term)).length
        return { row, score: titleMatches * 3 + totalMatches, titleMatches, totalMatches }
      })

  const strictRelevant = scoredResults
    .filter(({ titleMatches, totalMatches }) => titleMatches > 0 && totalMatches >= minimumMatches)
    .sort((a, b) => b.score - a.score)
    .map(({ row }) => row)

  const relevantResults = strictRelevant.length > 0
    ? strictRelevant
    : scoredResults
        .filter(({ totalMatches }) => totalMatches >= 1)
        .sort((a, b) => b.score - a.score)
        .map(({ row }) => row)

  const deduped = new Map<string, Omit<ResearchSource, 'id'>>()
  for (const row of relevantResults) {
    if (!deduped.has(row.url)) {
      deduped.set(row.url, {
        title: row.title,
        url: row.url,
        text: row.text,
        origin: row.origin,
        connectorId: row.connectorId,
        category: row.category,
        publishedAt: row.publishedAt,
        license: row.license,
        doi: row.doi,
        authors: row.authors,
      })
    }
  }
  return applyResearchSourceFilters([...deduped.values()], filters)
}

export function researchSearchCoverage() {
  const ready = listSourceConnectorsSummary().filter((c) => c.health === 'ready').map((c) => c.name)
  const awaiting = listSourceConnectorsSummary().filter((c) => c.health === 'awaiting_credentials').map((c) => c.name)
  const base = `Active indexes: ${ready.join(', ')}.`
  return awaiting.length > 0 ? `${base} Awaiting credentials: ${awaiting.join(', ')}.` : base
}
