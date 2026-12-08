#!/usr/bin/env node
/**
 * Summarizes all sharded 100K domain audit results into summary.json,
 * active-sources.txt, and active-sources.csv.
 *
 * Usage:
 *   node scripts/summarize-source-audit.mjs
 */

import fs from 'node:fs'
import path from 'node:path'

const ROOT = path.resolve(import.meta.dirname, '..')
const INPUT_FILE = path.join(ROOT, 'data', 'image-sources-100k.txt')
const AUDIT_DIR = path.join(ROOT, 'data', 'source-audit')

const KNOWN_STATUSES = new Set([
  'ACTIVE',
  'NO_IMAGES',
  'BLOCKED',
  'RATE_LIMITED',
  'ROBOTS_DISALLOWED',
  'NOT_HTML',
  'DNS_FAIL',
  'TIMEOUT',
  'TLS_ERROR',
])

function createEmptyCounts() {
  return {
    ACTIVE: 0,
    NO_IMAGES: 0,
    BLOCKED: 0,
    RATE_LIMITED: 0,
    ROBOTS_DISALLOWED: 0,
    NOT_HTML: 0,
    DNS_FAIL: 0,
    TIMEOUT: 0,
    TLS_ERROR: 0,
    OTHER: 0,
  }
}

function escapeCsvField(value) {
  const str = value === null || value === undefined ? '' : String(value)
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

function countTotalDomains() {
  if (!fs.existsSync(INPUT_FILE)) return 0
  const raw = fs.readFileSync(INPUT_FILE, 'utf8')
  let count = 0
  for (const line of raw.split(/\r?\n/)) {
    if (line.trim().length > 0) count++
  }
  return count
}

function main() {
  fs.mkdirSync(AUDIT_DIR, { recursive: true })

  const shardFiles = fs
    .readdirSync(AUDIT_DIR)
    .filter((name) => /^shard-.*\.jsonl$/i.test(name))
    .sort()

  const byDomain = new Map()

  for (const fileName of shardFiles) {
    const fullPath = path.join(AUDIT_DIR, fileName)
    const raw = fs.readFileSync(fullPath, 'utf8')
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim()
      if (!trimmed) continue
      try {
        const rec = JSON.parse(trimmed)
        if (!rec || typeof rec.domain !== 'string' || !rec.domain) continue
        const existing = byDomain.get(rec.domain)
        if (!existing || (rec.checkedAt && (!existing.checkedAt || rec.checkedAt >= existing.checkedAt))) {
          byDomain.set(rec.domain, rec)
        }
      } catch {
        // Ignore truncated trailing line
      }
    }
  }

  const counts = createEmptyCounts()
  const activeRecords = []

  for (const rec of byDomain.values()) {
    const status = typeof rec.status === 'string' ? rec.status : 'OTHER'
    if (KNOWN_STATUSES.has(status)) {
      counts[status]++
    } else {
      counts.OTHER++
    }
    if (status === 'ACTIVE') {
      activeRecords.push(rec)
    }
  }

  activeRecords.sort((a, b) => a.domain.localeCompare(b.domain))

  const totalDomains = countTotalDomains()
  const totalChecked = byDomain.size
  const totalRemaining = Math.max(0, totalDomains - totalChecked)
  const updatedAt = new Date().toISOString()

  const summary = {
    totalDomains,
    totalChecked,
    totalRemaining,
    counts,
    updatedAt,
  }

  fs.writeFileSync(path.join(AUDIT_DIR, 'summary.json'), `${JSON.stringify(summary, null, 2)}\n`, 'utf8')

  const txtContent =
    activeRecords.length > 0 ? `${activeRecords.map((r) => r.domain).join('\n')}\n` : ''
  fs.writeFileSync(path.join(AUDIT_DIR, 'active-sources.txt'), txtContent, 'utf8')

  const csvLines = ['domain,imageCount,sampleImage,checkedAt']
  for (const rec of activeRecords) {
    csvLines.push(
      [
        escapeCsvField(rec.domain),
        escapeCsvField(rec.imageCount ?? 0),
        escapeCsvField(rec.sampleImage ?? ''),
        escapeCsvField(rec.checkedAt ?? ''),
      ].join(','),
    )
  }
  fs.writeFileSync(path.join(AUDIT_DIR, 'active-sources.csv'), `${csvLines.join('\n')}\n`, 'utf8')

  console.log(
    `[summarize-source-audit] shards=${shardFiles.length} checked=${totalChecked}/${totalDomains} active=${counts.ACTIVE} remaining=${totalRemaining}`,
  )
}

main()
