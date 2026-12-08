import fs from 'node:fs'
import path from 'node:path'

const ACTIVE_SOURCES_FILE = path.join(process.cwd(), 'data', 'source-audit', 'active-sources.txt')

let cachedActiveDomains: string[] | null = null
let cachedMtimeMs = 0

/**
 * Loads the verified ACTIVE domains produced by the 100K domain audit
 * (`data/source-audit/active-sources.txt`), cached in memory with mtime invalidation.
 */
export function getVerifiedActiveDomains(): string[] {
  try {
    if (!fs.existsSync(ACTIVE_SOURCES_FILE)) return []
    const stat = fs.statSync(ACTIVE_SOURCES_FILE)
    if (cachedActiveDomains && stat.mtimeMs === cachedMtimeMs) {
      return cachedActiveDomains
    }
    const domains = fs
      .readFileSync(ACTIVE_SOURCES_FILE, 'utf8')
      .split(/\r?\n/)
      .map((line) => line.trim().toLowerCase())
      .filter((line) => Boolean(line) && !line.startsWith('#'))
    cachedActiveDomains = domains
    cachedMtimeMs = stat.mtimeMs
    return domains
  } catch {
    return cachedActiveDomains ?? []
  }
}

/**
 * Builds a rotating `site:d1 OR site:d2 ...` filter across the 39,131+ verified ACTIVE
 * domains so live image search actively queries across the verified pool.
 */
export function buildVerifiedActiveSiteBatchFilter(batchIndex: number, batchSize = 5): string {
  const domains = getVerifiedActiveDomains()
  if (domains.length === 0) return ''
  const start = (Math.abs(batchIndex) * batchSize) % domains.length
  const picked: string[] = []
  for (let i = 0; i < Math.min(batchSize, domains.length); i++) {
    picked.push(`site:${domains[(start + i) % domains.length]}`)
  }
  return `(${picked.join(' OR ')})`
}
