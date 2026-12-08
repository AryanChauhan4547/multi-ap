import fs from 'node:fs/promises'
import path from 'node:path'

interface AuditRecord {
  domain: string
  status: string
  httpStatus: number | null
  imageCount: number
  sampleImage: string | null
  finalUrl: string | null
  checkedAt: string | null
  ms: number | null
  error: string | null
}

async function probeDomain(domain: string): Promise<AuditRecord> {
  const startedAt = Date.now()
  const tryFetch = async (url: string) => {
    return fetch(url, {
      method: 'GET',
      redirect: 'follow',
      signal: AbortSignal.timeout(3500),
      headers: {
        'user-agent': 'OmniAI-SourceAudit/1.0 (+https://omniai.local)',
        accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5',
      },
    })
  }

  let res: Response | null = null
  let lastErr: unknown = null
  for (const proto of ['https://', 'http://']) {
    try {
      res = await tryFetch(`${proto}${domain}`)
      break
    } catch (err) {
      lastErr = err
    }
  }

  const ms = Date.now() - startedAt
  const checkedAt = new Date().toISOString()

  if (!res) {
    const msg = lastErr instanceof Error ? lastErr.message : String(lastErr)
    const lower = msg.toLowerCase()
    const status =
      lower.includes('enotfound') || lower.includes('getaddrinfo')
        ? 'DNS_FAIL'
        : lower.includes('cert') || lower.includes('tls') || lower.includes('ssl')
          ? 'TLS_ERROR'
          : lower.includes('abort') || lower.includes('timeout')
            ? 'TIMEOUT'
            : 'OTHER'
    return {
      domain,
      status,
      httpStatus: null,
      imageCount: 0,
      sampleImage: null,
      finalUrl: null,
      checkedAt,
      ms,
      error: msg.slice(0, 140),
    }
  }

  const httpStatus = res.status
  const finalUrl = res.url || `https://${domain}`
  if (httpStatus === 401 || httpStatus === 403) {
    return { domain, status: 'BLOCKED', httpStatus, imageCount: 0, sampleImage: null, finalUrl, checkedAt, ms, error: `HTTP ${httpStatus}` }
  }
  if (httpStatus === 429) {
    return { domain, status: 'RATE_LIMITED', httpStatus, imageCount: 0, sampleImage: null, finalUrl, checkedAt, ms, error: 'HTTP 429' }
  }
  if (httpStatus >= 400) {
    return { domain, status: 'OTHER', httpStatus, imageCount: 0, sampleImage: null, finalUrl, checkedAt, ms, error: `HTTP ${httpStatus}` }
  }

  const contentType = (res.headers.get('content-type') || '').toLowerCase()
  if (!contentType.includes('text/html') && !contentType.includes('application/xhtml')) {
    return { domain, status: 'NOT_HTML', httpStatus, imageCount: 0, sampleImage: null, finalUrl, checkedAt, ms, error: contentType || 'non-html' }
  }

  const html = (await res.text().catch(() => '')).slice(0, 120_000)
  const imgMatches = Array.from(html.matchAll(/<img[^>]+src=["']([^"']+)["']/gi))
    .map((m) => m[1])
    .filter((src) => src && !src.startsWith('data:'))
  const ogMatch = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i)?.[1]
  const firstImg = imgMatches[0] || ogMatch || null
  let sampleImage: string | null = null
  if (firstImg) {
    try {
      sampleImage = new URL(firstImg, finalUrl).toString()
    } catch {
      sampleImage = firstImg
    }
  }
  const imageCount = imgMatches.length + (ogMatch && imgMatches.length === 0 ? 1 : 0)

  return {
    domain,
    status: imageCount > 0 ? 'ACTIVE' : 'NO_IMAGES',
    httpStatus,
    imageCount,
    sampleImage,
    finalUrl,
    checkedAt,
    ms,
    error: null,
  }
}

export async function recheckTimedOutAuditBatch(limit = 40): Promise<{
  checked: number
  newlyActive: number
  resolved: number
}> {
  const auditDir = path.join(process.cwd(), 'data', 'source-audit')
  let files: string[] = []
  try {
    files = (await fs.readdir(auditDir)).filter((f) => /^shard-.*\.jsonl$/.test(f)).sort()
  } catch {
    return { checked: 0, newlyActive: 0, resolved: 0 }
  }

  const targets: Array<{ file: string; lineIndex: number; record: AuditRecord }> = []
  const fileLines = new Map<string, string[]>()

  for (const file of files) {
    if (targets.length >= limit) break
    const fullPath = path.join(auditDir, file)
    const raw = await fs.readFile(fullPath, 'utf8')
    const lines = raw.split('\n')
    fileLines.set(file, lines)
    for (let i = 0; i < lines.length && targets.length < limit; i++) {
      const line = lines[i]?.trim()
      if (!line) continue
      try {
        const rec = JSON.parse(line) as AuditRecord
        if (rec.status === 'TIMEOUT' && rec.domain) {
          targets.push({ file, lineIndex: i, record: rec })
        }
      } catch {
        // skip malformed line
      }
    }
  }

  if (targets.length === 0) return { checked: 0, newlyActive: 0, resolved: 0 }

  let newlyActive = 0
  let resolved = 0
  const concurrency = 8
  for (let i = 0; i < targets.length; i += concurrency) {
    const batch = targets.slice(i, i + concurrency)
    const results = await Promise.all(batch.map((t) => probeDomain(t.record.domain)))
    results.forEach((updated, idx) => {
      const target = batch[idx]
      const lines = fileLines.get(target.file)
      if (lines) {
        lines[target.lineIndex] = JSON.stringify(updated)
      }
      if (updated.status !== 'TIMEOUT') resolved++
      if (updated.status === 'ACTIVE') newlyActive++
    })
  }

  const touchedFiles = new Set(targets.map((t) => t.file))
  for (const file of touchedFiles) {
    const lines = fileLines.get(file)
    if (lines) {
      await fs.writeFile(path.join(auditDir, file), lines.join('\n'), 'utf8')
    }
  }

  return { checked: targets.length, newlyActive, resolved }
}
