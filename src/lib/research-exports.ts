import type { ResearchSource } from './research-search.ts'

export type ResearchExportBundle = {
  topic: string
  report: string
  sources: ResearchSource[]
  audit: { linkedReferences: number[]; unknownReferences: number[]; uncitedSources: number[] }
  images?: Array<{ title: string; source: string; url: string; fullUrl?: string; license?: string }>
  exportedAt: string
}

export function researchMarkdown(bundle: ResearchExportBundle): string {
  const refs = bundle.sources.map((source) => {
    const authors = source.authors?.length ? `${source.authors.join(', ')}. ` : ''
    const year = source.publishedAt ? ` (${source.publishedAt.slice(0, 4)})` : ''
    const doi = source.doi ? ` DOI: ${source.doi}.` : ''
    return `[${source.id}] ${authors}${source.title}${year}. ${source.origin}. ${source.url}${doi}`
  }).join('\n')
  const images = (bundle.images ?? []).map((image, i) => `${i + 1}. ${image.title} — ${image.source}${image.license ? ` (${image.license})` : ''}: ${image.fullUrl || image.url}`).join('\n')
  return `# Research Report: ${bundle.topic}\n\n${bundle.report}\n\n## References\n\n${refs || 'No source records were attached.'}\n\n## Citation integrity\n\n${bundle.audit.linkedReferences.length} report reference labels matched retrieved source records; ${bundle.audit.unknownReferences.length} labels were unresolved; ${bundle.audit.uncitedSources.length} retrieved records were not cited. This checks reference-label integrity only, not factual claim accuracy.\n${images ? `\n## Image attribution\n\n${images}\n` : ''}`
}

export function researchSourcesCsv(sources: ResearchSource[]): string {
  const columns = ['id', 'title', 'url', 'origin', 'category', 'publishedAt', 'authors', 'doi', 'license', 'text'] as const
  const quote = (value: unknown) => `"${String(value ?? '').replaceAll('"', '""').replaceAll('\r', ' ').replaceAll('\n', ' ')}"`
  return [columns.join(','), ...sources.map((source) => columns.map((key) => quote(key === 'authors' ? source.authors?.join('; ') : source[key])).join(','))].join('\r\n')
}

function xmlEscape(value: string): string {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;')
}

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff
  for (const byte of bytes) {
    crc ^= byte
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0)
  }
  return (crc ^ 0xffffffff) >>> 0
}

function makeStoredZip(files: Array<{ name: string; content: string }>): Blob {
  const encoder = new TextEncoder()
  const local: Uint8Array[] = []
  const central: Uint8Array[] = []
  let offset = 0
  const u16 = (view: DataView, at: number, value: number) => view.setUint16(at, value, true)
  const u32 = (view: DataView, at: number, value: number) => view.setUint32(at, value >>> 0, true)
  for (const file of files) {
    const name = encoder.encode(file.name)
    const data = encoder.encode(file.content)
    const crc = crc32(data)
    const header = new Uint8Array(30 + name.length)
    const h = new DataView(header.buffer)
    u32(h, 0, 0x04034b50); u16(h, 4, 20); u16(h, 6, 0x0800); u16(h, 8, 0)
    u32(h, 14, crc); u32(h, 18, data.length); u32(h, 22, data.length); u16(h, 26, name.length); header.set(name, 30)
    local.push(header, data)
    const c = new Uint8Array(46 + name.length)
    const v = new DataView(c.buffer)
    u32(v, 0, 0x02014b50); u16(v, 4, 20); u16(v, 6, 20); u16(v, 8, 0x0800); u16(v, 10, 0)
    u32(v, 16, crc); u32(v, 20, data.length); u32(v, 24, data.length); u16(v, 28, name.length); u32(v, 42, offset); c.set(name, 46)
    central.push(c)
    offset += header.length + data.length
  }
  const centralSize = central.reduce((sum, part) => sum + part.length, 0)
  const end = new Uint8Array(22)
  const endView = new DataView(end.buffer)
  u32(endView, 0, 0x06054b50); u16(endView, 8, files.length); u16(endView, 10, files.length); u32(endView, 12, centralSize); u32(endView, 16, offset)
  const size = [...local, ...central, end].reduce((sum, part) => sum + part.length, 0)
  const zip = new Uint8Array(size)
  let cursor = 0
  for (const part of [...local, ...central, end]) {
    zip.set(part, cursor)
    cursor += part.length
  }
  return new Blob([zip.buffer], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })
}

export function researchDocx(bundle: ResearchExportBundle): Blob {
  const paragraphs = [
    { style: 'Title', text: bundle.topic },
    ...bundle.report.split(/\r?\n/).filter((line) => line.trim()).map((line) => ({ style: /^#{1,2}\s/.test(line) ? 'Heading1' : 'Normal', text: line.replace(/^#{1,6}\s*/, '').replace(/\*\*/g, '').replace(/`/g, '') })),
    { style: 'Heading1', text: 'References' },
    ...(bundle.sources.length ? bundle.sources.map((source) => ({ style: 'Normal', text: `[${source.id}] ${source.authors?.length ? `${source.authors.join(', ')}. ` : ''}${source.title}${source.publishedAt ? ` (${source.publishedAt.slice(0, 4)})` : ''}. ${source.origin}. ${source.url}${source.doi ? ` DOI: ${source.doi}` : ''}` })) : [{ style: 'Normal', text: 'No source records were attached.' }]),
    { style: 'Heading1', text: 'Citation integrity' },
    { style: 'Normal', text: `${bundle.audit.linkedReferences.length} labels linked; ${bundle.audit.unknownReferences.length} unresolved; ${bundle.audit.uncitedSources.length} retrieved sources uncited. This checks reference-label integrity only, not factual claim accuracy.` },
    ...(bundle.images?.length ? [{ style: 'Heading1', text: 'Image attribution' }, ...bundle.images.map((image, i) => ({ style: 'Normal', text: `${i + 1}. ${image.title} — ${image.source}${image.license ? ` (${image.license})` : ''}: ${image.fullUrl || image.url}` }))] : []),
  ]
  const body = paragraphs.map(({ style, text }) => `<w:p><w:pPr><w:pStyle w:val="${style}"/></w:pPr><w:r><w:t xml:space="preserve">${xmlEscape(text)}</w:t></w:r></w:p>`).join('')
  return makeStoredZip([
    { name: '[Content_Types].xml', content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>' },
    { name: '_rels/.rels', content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>' },
    { name: 'word/document.xml', content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:body></w:document>` },
    { name: 'word/styles.xml', content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:rPr><w:rFonts w:ascii="Aptos" w:hAnsi="Aptos"/><w:sz w:val="22"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:rPr><w:b/><w:sz w:val="36"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:rPr><w:b/><w:sz w:val="28"/></w:rPr></w:style></w:styles>' },
  ])
}
