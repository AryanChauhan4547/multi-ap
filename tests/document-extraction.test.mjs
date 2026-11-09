import test from 'node:test'
import assert from 'node:assert/strict'
import { PDFDocument } from 'pdf-lib'
import { zipSync, strToU8 } from 'fflate'
import { extractDocument } from '../src/lib/extract-document.ts'
import { documentFixtures } from './helpers/document-fixtures.mjs'
import { OfficeParser } from 'officeparser'

test('real PDF, DOCX, PPTX, XLSX, OpenDocument, RTF and EPUB files extract readable text', async () => {
  for (const file of await documentFixtures()) {
    const text = await extractDocument(file.bytes, file.extension)
    assert.match(text, /OMNIAI_DOC_MARKER_4287/, file.extension)
    assert.ok(text.length < 200000)
  }
})

test('document parser rejects corrupt, renamed, encrypted/unsafe archives and old binary formats', async () => {
  const [docx] = await documentFixtures()
  for (const [bytes, extension] of [[Buffer.from('not a pdf'), 'pdf'], [Buffer.from('not a zip'), 'pptx'], [docx.bytes, 'xlsx'], [docx.bytes, 'doc']]) {
    await assert.rejects(extractDocument(bytes, extension))
  }
  const malicious = zipSync({ 'word/document.xml': strToU8('<!DOCTYPE a [<!ENTITY x SYSTEM "file:///etc/passwd">]><a>&x;</a>'), 'word/vbaProject.bin': new Uint8Array([1,2,3]) })
  await assert.rejects(extractDocument(malicious, 'docx'))
})

test('document parser rejects zip expansion bombs and empty/scanned PDFs instead of returning a fake success', async () => {
  const bomb = zipSync({ 'word/document.xml': new Uint8Array(33_000_000) })
  await assert.rejects(extractDocument(bomb, 'docx'))
  const pdf = await PDFDocument.create()
  pdf.addPage()
  await assert.rejects(extractDocument(await pdf.save(), 'pdf'), /No readable text/)
})

test('document extraction honors a canceled request', async () => {
  const abort = new AbortController()
  abort.abort()
  await assert.rejects(extractDocument(new Uint8Array([1]), 'pdf', abort.signal), /canceled/)
})

test('large Unicode extraction preserves UTF-8 across process output chunks', async () => {
  const ast = await OfficeParser.parseOffice(Buffer.from('résumé हिन्दी 中文 😀 '.repeat(3000)), { fileType: 'md' })
  const doc = await ast.to('docx')
  const text = await extractDocument(new Uint8Array(doc.value), 'docx')
  assert.match(text, /résumé हिन्दी 中文 😀/)
  assert.doesNotMatch(text, /\uFFFD/)
})

test('overlong document extraction is rejected instead of silently truncating', async () => {
  const ast = await OfficeParser.parseOffice(Buffer.from('x'.repeat(200001)), { fileType: 'md' })
  const doc = await ast.to('docx')
  await assert.rejects(extractDocument(new Uint8Array(doc.value), 'docx'), /exceeds 200,000/)
})

test('bounded document concurrency rejects excess jobs and lets active jobs finish', async () => {
  const file = (await documentFixtures())[0]
  const results = await Promise.allSettled(Array.from({ length: 3 }, () => extractDocument(file.bytes, 'docx')))
  assert.equal(results.filter((result) => result.status === 'fulfilled').length, 2)
  assert.match(results.find((result) => result.status === 'rejected').reason.message, /busy/)
})
