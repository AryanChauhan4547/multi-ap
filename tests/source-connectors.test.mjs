import test from 'node:test'
import assert from 'node:assert/strict'
import { SOURCE_CONNECTORS, listSourceConnectorsSummary } from '../src/lib/source-connectors.ts'
import { researchSearchCoverage } from '../src/lib/research-search.ts'

test('source connector registry declares required metadata for all connectors', () => {
  assert.ok(SOURCE_CONNECTORS.length >= 10)
  for (const connector of SOURCE_CONNECTORS) {
    assert.ok(connector.id.length > 0)
    assert.ok(connector.name.length > 0)
    assert.ok(connector.categories.length > 0)
    assert.ok(connector.operations.length > 0)
    assert.ok(connector.usageRights.length > 0)
    assert.ok(connector.rateLimit.length > 0)
    assert.equal(typeof connector.isConfigured(), 'boolean')
    assert.ok(['ready', 'awaiting_credentials', 'degraded'].includes(connector.healthStatus()))
  }
})

test('public research connectors are ready without API credentials', () => {
  const summary = listSourceConnectorsSummary()
  const requiredReady = ['wikipedia', 'wikidata', 'openalex', 'crossref', 'pubmed', 'europepmc', 'arxiv', 'openlibrary', 'hackernews']
  for (const id of requiredReady) {
    const entry = summary.find((c) => c.id === id)
    assert.ok(entry, `Expected connector ${id}`)
    assert.equal(entry.health, 'ready')
    assert.equal(entry.authRequired, false)
  }
})

test('researchSearchCoverage reports active and awaiting connectors accurately', () => {
  const coverage = researchSearchCoverage()
  assert.match(coverage, /Active indexes:/)
  assert.match(coverage, /Wikipedia/)
  assert.match(coverage, /PubMed/)
  assert.match(coverage, /arXiv/)
})

test('academic connectors retain authorship and DOI metadata from provider records', async () => {
  const originalFetch = globalThis.fetch
  globalThis.fetch = async (input) => {
    const url = String(input)
    const body = url.includes('api.openalex.org')
      ? { results: [{ id: 'https://openalex.org/W1', doi: 'https://doi.org/10.5555/example', title: 'OpenAlex study', publication_year: 2024, authorships: [{ author: { display_name: 'First Author' } }, { author: { display_name: 'Second Author' } }] }] }
      : { message: { items: [{ URL: 'https://doi.org/10.5555/crossref', DOI: '10.5555/crossref', title: ['Crossref study'], author: [{ given: 'Ada', family: 'Researcher' }], published: { 'date-parts': [[2023]] } }] } }
    return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } })
  }
  try {
    const signal = AbortSignal.timeout(1000)
    const [openalex, crossref] = await Promise.all([
      SOURCE_CONNECTORS.find((c) => c.id === 'openalex').search('example', signal, 2),
      SOURCE_CONNECTORS.find((c) => c.id === 'crossref').search('example', signal, 2),
    ])
    assert.deepEqual(openalex[0].authors, ['First Author', 'Second Author'])
    assert.equal(openalex[0].doi, 'https://doi.org/10.5555/example')
    assert.deepEqual(crossref[0].authors, ['Ada Researcher'])
    assert.equal(crossref[0].publishedAt, '2023')
    assert.equal(crossref[0].doi, '10.5555/crossref')
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('Brave search receives locale preferences and its zero-based page offset', async () => {
  const originalFetch = globalThis.fetch
  const originalKey = process.env.BRAVE_SEARCH_API_KEY
  const requestedUrls = []
  let pageInfo
  process.env.BRAVE_SEARCH_API_KEY = 'test-only-key'
  globalThis.fetch = async (input) => {
    requestedUrls.push(String(input))
    return new Response(JSON.stringify({ web: { results: [] }, query: { pages: {}, more_results_available: true } }), { status: 200, headers: { 'content-type': 'application/json' } })
  }
  try {
    const brave = SOURCE_CONNECTORS.find((connector) => connector.id === 'brave-web')
    assert.ok(brave)
    await brave.search('climate policy', AbortSignal.timeout(1000), 3, { language: 'hi', country: 'IN', page: 2, onPageInfo: (info) => { pageInfo = info } })
    const url = new URL(requestedUrls[0])
    assert.equal(url.searchParams.get('q'), 'climate policy')
    assert.equal(url.searchParams.get('count'), '3')
    assert.equal(url.searchParams.get('search_lang'), 'hi')
    assert.equal(url.searchParams.get('country'), 'IN')
    assert.equal(url.searchParams.get('offset'), '2')
    assert.deepEqual(pageInfo, { hasMore: true })
    const wikipedia = SOURCE_CONNECTORS.find((connector) => connector.id === 'wikipedia')
    assert.ok(wikipedia)
    await wikipedia.search('climate policy', AbortSignal.timeout(1000), 3, { language: 'hi', country: 'IN' })
    const wikiUrl = new URL(requestedUrls[1])
    assert.equal(wikiUrl.hostname, 'en.wikipedia.org')
    assert.equal(wikiUrl.searchParams.has('country'), false)
    assert.equal(wikiUrl.searchParams.has('search_lang'), false)
  } finally {
    globalThis.fetch = originalFetch
    if (originalKey === undefined) delete process.env.BRAVE_SEARCH_API_KEY
    else process.env.BRAVE_SEARCH_API_KEY = originalKey
  }
})

test('general-purpose video connector returns YouTube metadata links only', async () => {
  const originalFetch = globalThis.fetch
  const originalKey = process.env.YOUTUBE_API_KEY
  let requestedUrl
  process.env.YOUTUBE_API_KEY = 'test-only-key'
  globalThis.fetch = async (input) => {
    requestedUrl = new URL(String(input))
    return new Response(JSON.stringify({ items: [{
      id: { videoId: 'fixtureVideo123' },
      snippet: { title: 'Climate policy lecture', description: 'An educational discussion.', channelTitle: 'Example University', publishedAt: '2025-10-15T12:00:00Z' },
    }] }), { status: 200, headers: { 'content-type': 'application/json' } })
  }
  try {
    const youtube = SOURCE_CONNECTORS.find((connector) => connector.id === 'youtube-data')
    assert.ok(youtube)
    const results = await youtube.search('climate policy', AbortSignal.timeout(1000), 4)
    assert.equal(requestedUrl.hostname, 'www.googleapis.com')
    assert.equal(requestedUrl.pathname, '/youtube/v3/search')
    assert.equal(requestedUrl.searchParams.get('type'), 'video')
    assert.equal(results.length, 1)
    assert.equal(results[0].category, 'video')
    assert.equal(results[0].url, 'https://www.youtube.com/watch?v=fixtureVideo123')
    assert.match(results[0].text, /Example University/)
    assert.equal('thumbnailUrl' in results[0], false)
  } finally {
    globalThis.fetch = originalFetch
    if (originalKey === undefined) delete process.env.YOUTUBE_API_KEY
    else process.env.YOUTUBE_API_KEY = originalKey
  }
})
