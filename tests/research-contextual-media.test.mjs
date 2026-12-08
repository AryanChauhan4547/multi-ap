import test from 'node:test'
import assert from 'node:assert/strict'
import { dedupeContextualMediaSections, extractContextualImageQueries, splitResearchReportSections } from '../src/lib/research-contextual-media.ts'

test('splits report at H2/H3 boundaries without treating fenced headings as sections', () => {
  const sections = splitResearchReportSections('Intro\n\n## Solar cells\nEvidence\n```md\n## not a section\n```\n\n### Efficiency\nDetails')
  assert.deepEqual(sections.map(({ heading }) => heading), [null, 'Solar cells', 'Efficiency'])
  assert.match(sections[1].markdown, /## not a section/)
  assert.equal(sections[2].markdown, '### Efficiency\nDetails')
})

test('extracts bounded, distinct report headings and skips generic sections', () => {
  const queries = extractContextualImageQueries(
    '# Report\n## Summary\n## Solar cell efficiency\n## Manufacturing constraints\n### Conclusion\n## Field deployment\n## Extra',
    'Perovskite solar cells',
  )
  assert.deepEqual(queries.map((item) => item.heading), [
    'Solar cell efficiency',
    'Manufacturing constraints',
    'Field deployment',
  ])
  assert.equal(queries[0].query, 'Perovskite solar cells Solar cell efficiency')
})

test('does not query without a topic or with an invalid heading budget', () => {
  assert.deepEqual(extractContextualImageQueries('## A section', ''), [])
  assert.deepEqual(extractContextualImageQueries('## A section', 'topic', 0), [])
})

test('contextual media keeps image results with safe URLs and de-duplicates sources', () => {
  const image = (source, overrides = {}) => ({
    id: source,
    kind: 'image',
    title: source,
    url: 'https://images.example.test/thumb.jpg',
    source,
    sourceLabel: 'Example Archive',
    provider: 'Openverse',
    ...overrides,
  })
  const result = dedupeContextualMediaSections([
    { heading: 'First', query: 'topic first', media: [image('https://archive.example.test/a'), image('https://archive.example.test/b')] },
    { heading: 'Second', query: 'topic second', media: [image('https://archive.example.test/a'), image('https://archive.example.test/c', { url: 'http://unsafe.example.test/x' })] },
  ])
  assert.deepEqual(result.map((section) => section.media.map((item) => item.source)), [
    ['https://archive.example.test/a', 'https://archive.example.test/b'],
  ])
})
