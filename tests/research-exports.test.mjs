import test from 'node:test'
import assert from 'node:assert/strict'
import { researchDocx, researchMarkdown, researchSourcesCsv } from '../src/lib/research-exports.ts'

const bundle = {
  topic: 'Water quality',
  report: 'Evidence supports the measure [1].',
  sources: [{ id: 1, title: 'Water study', url: 'https://example.org/paper', origin: 'Example Journal', text: 'abstract', category: 'academic', publishedAt: '2024-05-01', doi: '10.1000/example', authors: ['A. Author'] }],
  audit: { linkedReferences: [1], unknownReferences: [], uncitedSources: [] },
  images: [{ title: 'Sampling site', source: 'Open archive', url: 'https://images.example.org/thumb.jpg', fullUrl: 'https://images.example.org/full.jpg', license: 'CC BY' }],
  exportedAt: '2026-12-04T00:00:00.000Z',
}

test('Markdown export retains report citations, source metadata, integrity note, and image attribution', () => {
  const result = researchMarkdown(bundle)
  assert.match(result, /Evidence supports the measure \[1\]/)
  assert.match(result, /10\.1000\/example/)
  assert.match(result, /not factual claim accuracy/)
  assert.match(result, /CC BY/)
})

test('CSV export correctly quotes cells containing commas and quotes', () => {
  const csv = researchSourcesCsv([{ ...bundle.sources[0], title: 'Study, "revised"' }])
  assert.match(csv, /"Study, ""revised"""/)
  assert.match(csv, /"A\. Author"/)
})

test('DOCX export creates an OOXML zip with report, references and image attribution', async () => {
  const data = new Uint8Array(await researchDocx(bundle).arrayBuffer())
  const content = new TextDecoder().decode(data)
  assert.equal(new DataView(data.buffer).getUint32(0, true), 0x04034b50)
  assert.match(content, /word\/document\.xml/)
  assert.match(content, /Sampling site/)
  assert.match(content, /10\.1000\/example/)
  assert.match(content, /Citation integrity/)
})
