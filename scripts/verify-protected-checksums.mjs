#!/usr/bin/env node
/**
 * Verifies SHA-256 checksums of all frozen protected files against
 * docs/redesign/protected-checksums.sha256.
 *
 * Exits non-zero on any mismatch or missing file. Never rewrites the manifest.
 */
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const ROOT = process.cwd()
const MANIFEST_PATH = resolve(ROOT, 'docs/redesign/protected-checksums.sha256')

const raw = readFileSync(MANIFEST_PATH, 'utf8')
const lines = raw
  .split(/\r?\n/)
  .map((l) => l.trim())
  .filter((l) => l.length > 0 && !l.startsWith('#'))

let passed = 0
let failed = 0

for (const line of lines) {
  const match = /^([0-9a-f]{64})\s+(.+)$/i.exec(line)
  if (!match) {
    console.error(`INVALID MANIFEST LINE: ${line}`)
    failed += 1
    continue
  }
  const [, expectedHash, relPath] = match
  const absPath = resolve(ROOT, relPath)
  try {
    const data = readFileSync(absPath)
    const actualHash = createHash('sha256').update(data).digest('hex')
    if (actualHash === expectedHash.toLowerCase()) {
      passed += 1
    } else {
      console.error(`MISMATCH: ${relPath}`)
      console.error(`  expected: ${expectedHash}`)
      console.error(`  actual:   ${actualHash}`)
      failed += 1
    }
  } catch (err) {
    console.error(`MISSING OR UNREADABLE: ${relPath} (${err.message})`)
    failed += 1
  }
}

console.log(`Protected checksum verification: ${passed}/${lines.length} passed, ${failed} failed.`)
if (failed > 0 || passed !== lines.length) {
  process.exit(1)
}
