import assert from 'node:assert/strict'
import test from 'node:test'
import { expandQuery, searchResearchMedia } from '../research-media.ts'

test('expandQuery generates related queries for short input', () => {
  const queries = expandQuery('cats')
  assert.ok(queries.includes('cats'))
  assert.ok(queries.length >= 4)
  assert.ok(queries.some(q => q.includes('cute') || q.includes('kittens')))
})

test('expandQuery returns single query for very short input', () => {
  const queries = expandQuery('a')
  assert.deepEqual(queries, ['a'])
})

test('expandQuery truncates long queries', () => {
  const longQuery = 'a'.repeat(200)
  const queries = expandQuery(longQuery)
  assert.ok(queries[0].length <= 140)
})

test('searchResearchMedia deduplicates across queries', async () => {
  const results = await searchResearchMedia('test', new AbortController().signal, {
    limit: 10,
    expandedQueries: ['test', 'test cute', 'test hd']
  })
  const urls = results.map(r => r.url)
  const uniqueUrls = new Set(urls)
  assert.equal(urls.length, uniqueUrls.size)
})