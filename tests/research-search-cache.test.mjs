import test from 'node:test'
import assert from 'node:assert/strict'
import {
  clearResearchSearchCache,
  getResearchSearchCache,
  makeResearchSearchCacheKey,
  setResearchSearchCache,
} from '../src/lib/research-search-cache.ts'
import { searchResearchSources } from '../src/lib/research-search.ts'

test('research search cache separates connector, locale and Brave page keys without exposing query text', () => {
  const base = { connectorId: 'brave-web', query: 'Climate Policy', language: 'en', country: 'US', page: 0 }
  const key = makeResearchSearchCacheKey(base)
  assert.match(key, /^[a-f0-9]{64}$/)
  assert.notEqual(key, makeResearchSearchCacheKey({ ...base, connectorId: 'duckduckgo-web' }))
  assert.notEqual(key, makeResearchSearchCacheKey({ ...base, country: 'IN' }))
  assert.notEqual(key, makeResearchSearchCacheKey({ ...base, page: 1 }))
  assert.equal(key.includes('Climate'), false)
})

test('research search cache expires entries and refuses empty or zero-TTL responses', () => {
  clearResearchSearchCache()
  const key = makeResearchSearchCacheKey({ connectorId: 'fixture', query: 'cache ttl' })
  const value = { rows: [{ connectorId: 'fixture', category: 'web', title: 'Cache TTL', url: 'https://example.test/cache', text: 'cache ttl', origin: 'fixture' }], hasMore: true }
  assert.equal(setResearchSearchCache(key, value, 2, 1000), true)
  assert.deepEqual(getResearchSearchCache(key, 2999), value)
  assert.equal(getResearchSearchCache(key, 3000), null)
  assert.equal(setResearchSearchCache(key, { rows: [], hasMore: false }, 60, 1000), false)
  assert.equal(setResearchSearchCache(key, value, 0, 1000), false)
})

test('research search cache is bounded and returns defensive copies', () => {
  clearResearchSearchCache()
  const row = { connectorId: 'fixture', category: 'web', title: 'One', url: 'https://example.test/one', text: 'one', origin: 'fixture' }
  const firstKey = makeResearchSearchCacheKey({ connectorId: 'fixture', query: '0' })
  for (let index = 0; index < 257; index += 1) {
    const key = makeResearchSearchCacheKey({ connectorId: 'fixture', query: String(index) })
    assert.equal(setResearchSearchCache(key, { rows: [{ ...row, title: String(index) }], hasMore: false }, 60, 1000), true)
  }
  assert.equal(getResearchSearchCache(firstKey, 1001), null)
  const lastKey = makeResearchSearchCacheKey({ connectorId: 'fixture', query: '256' })
  const hit = getResearchSearchCache(lastKey, 1001)
  assert.equal(hit.rows[0].title, '256')
  hit.rows[0].title = 'mutated'
  assert.equal(getResearchSearchCache(lastKey, 1001).rows[0].title, '256')
  clearResearchSearchCache()
})

test('connector search reuses cached pages, exposes hits and keeps Brave page offsets separate', async () => {
  clearResearchSearchCache()
  const originalFetch = globalThis.fetch
  const originalKey = process.env.BRAVE_SEARCH_API_KEY
  const requests = []
  process.env.BRAVE_SEARCH_API_KEY = 'test-only-key'
  globalThis.fetch = async (input) => {
    const url = new URL(String(input))
    requests.push(url)
    if (url.hostname === 'api.search.brave.com') {
      return new Response(JSON.stringify({
        query: { more_results_available: url.searchParams.get('offset') === '0' },
        web: { results: [{ title: 'Climate policy outlook', url: `https://example.test/climate-${url.searchParams.get('offset')}`, description: 'Climate policy evidence and climate impacts are summarized.' }] },
      }), { status: 200, headers: { 'content-type': 'application/json' } })
    }
    return new Response('<html></html>', { status: 200, headers: { 'content-type': 'text/html' } })
  }
  try {
    const collect = () => {
      let diagnostics = []
      return { onDiagnostics: (value) => { diagnostics = value }, get diagnostics() { return diagnostics } }
    }
    const first = collect()
    await searchResearchSources('climate policy', AbortSignal.timeout(1000), ['web'], {}, { page: 0, onDiagnostics: first.onDiagnostics })
    assert.equal(first.diagnostics.find((item) => item.id === 'brave-web').cacheStatus, 'miss')
    const second = collect()
    await searchResearchSources('climate policy', AbortSignal.timeout(1000), ['web'], {}, { page: 0, onDiagnostics: second.onDiagnostics })
    assert.equal(second.diagnostics.find((item) => item.id === 'brave-web').cacheStatus, 'hit')
    const nextPage = collect()
    await searchResearchSources('climate policy', AbortSignal.timeout(1000), ['web'], {}, { page: 1, onDiagnostics: nextPage.onDiagnostics })
    assert.equal(nextPage.diagnostics.find((item) => item.id === 'brave-web').cacheStatus, 'miss')
    const braveOffsets = requests.filter((url) => url.hostname === 'api.search.brave.com').map((url) => url.searchParams.get('offset'))
    assert.deepEqual(braveOffsets, [null, '1'])
  } finally {
    globalThis.fetch = originalFetch
    if (originalKey === undefined) delete process.env.BRAVE_SEARCH_API_KEY
    else process.env.BRAVE_SEARCH_API_KEY = originalKey
    clearResearchSearchCache()
  }
})
