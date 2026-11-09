// Isolated parser: receives bounded bytes on stdin, never a path or remote URL.
import yauzl from 'yauzl'

const extension = process.argv[2]
const formats = ['pdf', 'docx', 'pptx', 'xlsx', 'odt', 'odp', 'ods', 'rtf', 'epub']
const MAX_BYTES = 10_000_000, MAX_EXPANDED_BYTES = 32_000_000, MAX_TEXT = 200_000
console.log = console.warn = console.error = () => {}
globalThis.fetch = async () => { throw new Error('NETWORK_DISABLED') }

async function inspectArchive(bytes) {
  await new Promise((resolve, reject) => {
    yauzl.fromBuffer(bytes, { lazyEntries: true, validateEntrySizes: true }, (error, zip) => {
      if (error) return reject(new Error('INVALID_DOCUMENT'))
      let count = 0, expanded = 0, failed = false
      const names = new Set()
      function fail() { if (!failed) { failed = true; zip.close(); reject(new Error('UNSAFE_ARCHIVE')) } }
      zip.on('error', fail)
      zip.on('end', () => {
        const expected = { docx: 'word/document.xml', pptx: 'ppt/presentation.xml', xlsx: 'xl/workbook.xml', odt: 'content.xml', ods: 'content.xml', odp: 'content.xml', epub: 'META-INF/container.xml' }[extension]
        if (!names.has(expected)) return fail()
        resolve()
      })
      zip.on('entry', (entry) => {
        if (failed) return
        const name = entry.fileName
        if (++count > 2000 || entry.generalPurposeBitFlag & 1 || entry.uncompressedSize > MAX_EXPANDED_BYTES || name.startsWith('/') || name.split(/[\\/]/).includes('..') || names.has(name) || /(?:vbaProject\.bin|vbaData\.xml)$/i.test(name)) return fail()
        names.add(name)
        if (name.endsWith('/')) return zip.readEntry()
        zip.openReadStream(entry, (error, stream) => {
          if (error) return fail()
          stream.on('error', fail)
          stream.on('data', (chunk) => { expanded += chunk.length; if (expanded > MAX_EXPANDED_BYTES) { stream.destroy(); fail() } })
          stream.on('end', () => { if (!failed) zip.readEntry() })
          stream.resume()
        })
      })
      zip.readEntry()
    })
  })
}

try {
  if (!formats.includes(extension)) throw new Error('UNSUPPORTED_DOCUMENT')
  const chunks = []
  let length = 0
  for await (const chunk of process.stdin) {
    length += chunk.length
    if (length > MAX_BYTES) throw new Error('DOCUMENT_TOO_LARGE')
    chunks.push(chunk)
  }
  const bytes = Buffer.concat(chunks)
  if (!bytes.length) throw new Error('INVALID_DOCUMENT')
  if (extension === 'pdf') {
    if (!bytes.subarray(0, 1024).includes(Buffer.from('%PDF-'))) throw new Error('INVALID_DOCUMENT')
  } else if (extension === 'rtf') {
    if (!bytes.subarray(0, 16).toString().trimStart().startsWith('{\\rtf')) throw new Error('INVALID_DOCUMENT')
  } else {
    if (bytes.readUInt32LE(0) !== 0x04034b50) throw new Error('INVALID_DOCUMENT')
    await inspectArchive(bytes)
  }
  const { OfficeParser } = await import('officeparser')
  const ast = await OfficeParser.parseOffice(bytes, {
    fileType: extension, ocr: false, extractAttachments: false, ignoreNotes: false,
    pdfParserConfig: { extractTextColor: false }, signal: AbortSignal.timeout(18_000),
  })
  if (ast.type !== extension) throw new Error('INVALID_DOCUMENT')
  const output = await ast.to('text')
  const text = String(output.value).replace(/\0/g, '').trim()
  if (!text) throw new Error('NO_DOCUMENT_TEXT')
  if (text.length > MAX_TEXT) throw new Error('DOCUMENT_TEXT_TOO_LARGE')
  process.stdout.write(JSON.stringify({ text, format: extension }))
} catch (error) {
  const known = ['INVALID_DOCUMENT', 'UNSAFE_ARCHIVE', 'DOCUMENT_TOO_LARGE', 'DOCUMENT_TEXT_TOO_LARGE', 'NO_DOCUMENT_TEXT']
  process.stdout.write(JSON.stringify({ error: known.includes(error?.message) ? error.message : 'DOCUMENT_PARSE_FAILED' }))
  process.exitCode = 1
}
