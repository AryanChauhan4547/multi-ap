import test from 'node:test'
import assert from 'node:assert/strict'
import { applyResearchSourceFilters } from '../src/lib/research-source-filters.ts'

const sources = [
  { id: 1, url: 'https://example.edu/paper', publishedAt: '2022-04-01' },
  { id: 2, url: 'https://journal.example.edu/paper', publishedAt: '2024' },
  { id: 3, url: 'https://example.com/paper', publishedAt: '2020' },
  { id: 4, url: 'https://new.example.edu/paper', publishedAt: undefined },
]

test('domain filters include exact hosts and subdomains, then exclude requested hosts', () => {
  const result = applyResearchSourceFilters(sources, {
    includeDomains: ['example.edu'],
    excludeDomains: ['journal.example.edu'],
  })
  assert.deepEqual(result.map((source) => source.id), [1, 4])
})

test('publication-year filters include bounds and omit records without a publication year', () => {
  const result = applyResearchSourceFilters(sources, { fromYear: 2022, toYear: 2024 })
  assert.deepEqual(result.map((source) => source.id), [1, 2])
})

test('domain matching does not accept lookalike suffixes or malformed URLs', () => {
  const result = applyResearchSourceFilters([
    { id: 1, url: 'https://notexample.edu/paper' },
    { id: 2, url: 'javascript:alert(1)' },
    { id: 3, url: 'https://example.edu/paper' },
  ], { includeDomains: ['example.edu'] })
  assert.deepEqual(result.map((source) => source.id), [3])
})
