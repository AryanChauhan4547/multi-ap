import test from 'node:test'
import assert from 'node:assert/strict'
import { extractReportCitationPassages, summarizeSourceMetadataCoverage } from '../src/lib/research-claim-links.ts'

const sources = [
  { id: 8, title: 'Eight', url: 'https://example.test/8', origin: 'Example' },
  { id: 21, title: 'Twenty-one', url: 'https://example.test/21', origin: 'Journal' },
]

test('report passages resolve labels against source IDs rather than array positions', () => {
  const rows = extractReportCitationPassages('Finding [21] and [8].\n\nUncited paragraph.\n\n## References\n\n[21] Bibliography entry', sources)
  assert.equal(rows.length, 1)
  assert.deepEqual(rows[0].references.map((source) => source.id), [8, 21])
  assert.deepEqual(rows[0].unresolvedReferenceIds, [])
})

test('unresolved references stay visible and are not silently mapped', () => {
  const [row] = extractReportCitationPassages('Claim [404] and [8].', sources)
  assert.deepEqual(row.references.map((source) => source.id), [8])
  assert.deepEqual(row.unresolvedReferenceIds, [404])
})

test('citation passage extraction is bounded and ignores invalid limits', () => {
  assert.equal(extractReportCitationPassages('A [8].\n\nB [21].', sources, 1).length, 1)
  assert.deepEqual(extractReportCitationPassages('A [8].', sources, 0), [])
  assert.deepEqual(extractReportCitationPassages('Plain statement.', sources), [])
})

test('source metadata coverage counts provenance fields without scoring truth or reliability', () => {
  assert.deepEqual(summarizeSourceMetadataCoverage([
    { url: 'https://www.example.org/a', publishedAt: '2024-01-01', authors: ['A. Author'], doi: '10.1/a', license: 'CC BY' },
    { url: 'https://example.org/b', publishedAt: 'not-a-date' },
    { url: 'https://archive.example.net/doc' },
  ]), { sourceCount: 3, distinctDomains: 2, withPublicationDate: 1, withAuthors: 1, withDoi: 1, withLicense: 1 })
})
