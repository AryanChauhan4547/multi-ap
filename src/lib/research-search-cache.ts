import { createHash } from 'node:crypto'
import type { ConnectorSearchResult } from './source-connectors.ts'

export type ResearchSearchCacheValue = {
  rows: ConnectorSearchResult[]
  hasMore: boolean
}

const MAX_ENTRIES = 256
const MAX_ENTRY_BYTES = 1_000_000
const entries = new Map<string, { expiresAt: number; value: ResearchSearchCacheValue }>()

export function makeResearchSearchCacheKey(input: {
  connectorId: string
  query: string
  language?: string
  country?: string
  page?: number
}): string {
  const normalized = JSON.stringify({
    connectorId: input.connectorId,
    query: input.query.trim().toLocaleLowerCase(),
    language: input.language ?? '',
    country: input.country ?? '',
    page: input.page ?? 0,
  })
  return createHash('sha256').update(normalized).digest('hex')
}

export function getResearchSearchCache(key: string, now = Date.now()): ResearchSearchCacheValue | null {
  const entry = entries.get(key)
  if (!entry) return null
  if (entry.expiresAt <= now) {
    entries.delete(key)
    return null
  }
  entries.delete(key)
  entries.set(key, entry)
  return structuredClone(entry.value)
}

export function setResearchSearchCache(
  key: string,
  value: ResearchSearchCacheValue,
  ttlSeconds: number,
  now = Date.now(),
): boolean {
  if (!Number.isFinite(ttlSeconds) || ttlSeconds <= 0 || value.rows.length === 0) return false
  if (Buffer.byteLength(JSON.stringify(value), 'utf8') > MAX_ENTRY_BYTES) return false

  entries.delete(key)
  entries.set(key, {
    expiresAt: now + Math.min(ttlSeconds, 3600) * 1000,
    value: structuredClone(value),
  })
  while (entries.size > MAX_ENTRIES) {
    const oldestKey = entries.keys().next().value
    if (oldestKey === undefined) break
    entries.delete(oldestKey)
  }
  return true
}

export function clearResearchSearchCache(): void {
  entries.clear()
}
