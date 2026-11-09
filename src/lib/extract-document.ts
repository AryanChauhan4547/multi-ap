import 'server-only'
import { spawn } from 'node:child_process'
import { join } from 'node:path'
import { OfficeParser } from 'officeparser'
import { DOCUMENT_EXTENSIONS, MAX_DOCUMENT_BYTES, MAX_FILE_TEXT } from './chat-attachments.ts'

let activeParsers = 0
export class DocumentParserBusyError extends Error {}

export async function extractDocument(bytes: Uint8Array, extension: string, signal?: AbortSignal): Promise<string> {
  if (!DOCUMENT_EXTENSIONS.includes(extension) || !bytes.length || bytes.length > MAX_DOCUMENT_BYTES) throw new Error('Unsupported or oversized document.')
  if (activeParsers >= 2) throw new DocumentParserBusyError('Document readers are busy. Try again shortly.')
  if (typeof OfficeParser.parseOffice !== 'function') throw new Error('Document parser is unavailable.')
  if (signal?.aborted) throw new Error('Document upload canceled.')
  activeParsers += 1
  try {
    return await new Promise<string>((resolve, reject) => {
      const child = spawn(process.execPath, ['--max-old-space-size=256', join(process.cwd(), 'scripts/extract-document.mjs'), extension], {
        stdio: ['pipe', 'pipe', 'pipe'], env: { NODE_ENV: 'production', TZ: 'UTC' },
      })
      let output = '', outputBytes = 0, settled = false
      const finish = (error?: Error, text?: string) => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        signal?.removeEventListener('abort', aborted)
        if (error) { child.kill('SIGKILL'); reject(error) } else resolve(text!)
      }
      const aborted = () => finish(new Error('Document upload canceled.'))
      const timer = setTimeout(() => finish(new Error('Document reading timed out. Split it into smaller documents.')), 25_000)
      signal?.addEventListener('abort', aborted, { once: true })
      child.on('error', () => finish(new Error('Could not start the document reader.')))
      child.stdin.on('error', () => {})
      child.stderr.resume()
      child.stdout.setEncoding('utf8')
      child.stdout.on('data', (chunk: string) => {
        outputBytes += Buffer.byteLength(chunk, 'utf8')
        if (outputBytes > 1_500_000) return finish(new Error('Extracted document text is too large.'))
        output += chunk
      })
      child.on('close', (code) => {
        if (settled) return
        try {
          const result = JSON.parse(output)
          if (result.error === 'NO_DOCUMENT_TEXT') return finish(new Error('No readable text found. For scanned PDFs, upload page images or a searchable PDF.'))
          if (result.error === 'DOCUMENT_TEXT_TOO_LARGE') return finish(new Error('This document exceeds 200,000 extracted characters. Split it into smaller files.'))
          if (code !== 0 || typeof result.text !== 'string' || !result.text.trim() || result.text.length > MAX_FILE_TEXT) return finish(new Error('Could not read this document. Check its format; encrypted, macro-enabled, damaged, and oversized archives are unsupported.'))
          finish(undefined, result.text)
        } catch { finish(new Error('Could not read this document. Try a smaller, unencrypted file.')) }
      })
      child.stdin.end(bytes)
    })
  } finally { activeParsers -= 1 }
}
