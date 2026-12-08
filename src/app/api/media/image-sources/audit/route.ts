import fs from 'node:fs/promises'
import path from 'node:path'
import { NextResponse } from 'next/server'
import { getAdminViewerContext } from '@/lib/admin-auth'
import { hasAdminPermission } from '@/lib/admin-permissions'
import { isTrustedSameOriginRead } from '@/lib/http-security'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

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

export interface DomainAuditRecord {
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

export interface DomainAuditSummary {
  totalDomains: number
  totalChecked: number
  totalRemaining: number
  counts: {
    ACTIVE: number
    NO_IMAGES: number
    BLOCKED: number
    RATE_LIMITED: number
    ROBOTS_DISALLOWED: number
    NOT_HTML: number
    DNS_FAIL: number
    TIMEOUT: number
    TLS_ERROR: number
    OTHER: number
  }
  updatedAt: string | null
}

interface CachedAuditData {
  signature: string
  records: DomainAuditRecord[]
  summary: DomainAuditSummary
  activeTxt: string
}

let cachedAuditData: CachedAuditData | null = null
let cachedInputDomainsCount: { mtimeMs: number; count: number } | null = null

function createEmptyCounts(): DomainAuditSummary['counts'] {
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

async function getTotalInputDomains(): Promise<number> {
  const inputPath = path.join(process.cwd(), 'data', 'image-sources-100k.txt')
  try {
    const stat = await fs.stat(inputPath)
    if (cachedInputDomainsCount && cachedInputDomainsCount.mtimeMs === stat.mtimeMs) {
      return cachedInputDomainsCount.count
    }
    const raw = await fs.readFile(inputPath, 'utf8')
    let count = 0
    for (const line of raw.split(/\r?\n/)) {
      if (line.trim().length > 0) count++
    }
    cachedInputDomainsCount = { mtimeMs: stat.mtimeMs, count }
    return count
  } catch {
    return 0
  }
}

function isValidSummary(raw: unknown): raw is DomainAuditSummary {
  if (!raw || typeof raw !== 'object') return false
  const obj = raw as Record<string, unknown>
  return (
    typeof obj.totalDomains === 'number' &&
    typeof obj.totalChecked === 'number' &&
    typeof obj.totalRemaining === 'number' &&
    typeof obj.counts === 'object' &&
    obj.counts !== null
  )
}

async function loadAuditDataset(): Promise<CachedAuditData> {
  const auditDir = path.join(process.cwd(), 'data', 'source-audit')
  const totalDomains = await getTotalInputDomains()

  let entries: string[] = []
  try {
    entries = await fs.readdir(auditDir)
  } catch {
    return {
      signature: `empty:${totalDomains}`,
      records: [],
      summary: {
        totalDomains,
        totalChecked: 0,
        totalRemaining: totalDomains,
        counts: createEmptyCounts(),
        updatedAt: null,
      },
      activeTxt: '',
    }
  }

  const shardNames = entries.filter((name) => /^shard-.*\.jsonl$/i.test(name)).sort()
  const shardStats = await Promise.all(
    shardNames.map(async (name) => {
      const fullPath = path.join(auditDir, name)
      const stat = await fs.stat(fullPath)
      return { name, fullPath, mtimeMs: stat.mtimeMs, size: stat.size }
    }),
  )

  const summaryPath = path.join(auditDir, 'summary.json')
  const summaryStat = await fs.stat(summaryPath).catch(() => null)
  const activeTxtPath = path.join(auditDir, 'active-sources.txt')
  const activeTxtStat = await fs.stat(activeTxtPath).catch(() => null)

  const signature = [
    `domains:${totalDomains}`,
    ...shardStats.map((s) => `${s.name}:${s.mtimeMs}:${s.size}`),
    `summary:${summaryStat?.mtimeMs ?? 0}`,
    `txt:${activeTxtStat?.mtimeMs ?? 0}`,
  ].join('|')

  if (cachedAuditData && cachedAuditData.signature === signature) {
    return cachedAuditData
  }

  const byDomain = new Map<string, DomainAuditRecord>()
  let maxShardMtime = 0

  for (const shard of shardStats) {
    if (shard.mtimeMs > maxShardMtime) maxShardMtime = shard.mtimeMs
    const raw = await fs.readFile(shard.fullPath, 'utf8')
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim()
      if (!trimmed) continue
      try {
        const parsed = JSON.parse(trimmed) as Partial<DomainAuditRecord>
        if (!parsed || typeof parsed.domain !== 'string' || !parsed.domain) continue
        const rec: DomainAuditRecord = {
          domain: parsed.domain,
          status: typeof parsed.status === 'string' ? parsed.status : 'OTHER',
          httpStatus: typeof parsed.httpStatus === 'number' ? parsed.httpStatus : null,
          imageCount: typeof parsed.imageCount === 'number' ? parsed.imageCount : 0,
          sampleImage: typeof parsed.sampleImage === 'string' ? parsed.sampleImage : null,
          finalUrl: typeof parsed.finalUrl === 'string' ? parsed.finalUrl : null,
          checkedAt: typeof parsed.checkedAt === 'string' ? parsed.checkedAt : null,
          ms: typeof parsed.ms === 'number' ? parsed.ms : null,
          error: typeof parsed.error === 'string' ? parsed.error : null,
        }
        const existing = byDomain.get(rec.domain)
        if (!existing || (rec.checkedAt && (!existing.checkedAt || rec.checkedAt >= existing.checkedAt))) {
          byDomain.set(rec.domain, rec)
        }
      } catch {
        // Ignore truncated trailing line
      }
    }
  }

  const records = Array.from(byDomain.values())
  records.sort((a, b) => b.imageCount - a.imageCount || a.domain.localeCompare(b.domain))

  let summary: DomainAuditSummary | null = null
  if (summaryStat && summaryStat.mtimeMs >= maxShardMtime) {
    try {
      const rawSummary = JSON.parse(await fs.readFile(summaryPath, 'utf8')) as unknown
      if (isValidSummary(rawSummary)) {
        summary = rawSummary
      }
    } catch {
      summary = null
    }
  }

  if (!summary) {
    const counts = createEmptyCounts()
    let latestCheckedAt: string | null = null
    for (const rec of records) {
      if (KNOWN_STATUSES.has(rec.status)) {
        counts[rec.status as keyof DomainAuditSummary['counts']]++
      } else {
        counts.OTHER++
      }
      if (rec.checkedAt && (!latestCheckedAt || rec.checkedAt > latestCheckedAt)) {
        latestCheckedAt = rec.checkedAt
      }
    }
    const totalChecked = records.length
    summary = {
      totalDomains,
      totalChecked,
      totalRemaining: Math.max(0, totalDomains - totalChecked),
      counts,
      updatedAt: latestCheckedAt,
    }
  }

  let activeTxt = ''
  if (activeTxtStat && activeTxtStat.mtimeMs >= maxShardMtime) {
    activeTxt = await fs.readFile(activeTxtPath, 'utf8').catch(() => '')
  } else {
    const activeDomains = records
      .filter((r) => r.status === 'ACTIVE')
      .map((r) => r.domain)
      .sort((a, b) => a.localeCompare(b))
    activeTxt = activeDomains.length > 0 ? `${activeDomains.join('\n')}\n` : ''
  }

  cachedAuditData = { signature, records, summary, activeTxt }
  return cachedAuditData
}

export async function GET(request: Request) {
  if (!isTrustedSameOriginRead(request)) {
    return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  }

  const adminCtx = await getAdminViewerContext()
  if (!adminCtx || (!adminCtx.isOwner && !hasAdminPermission(adminCtx.permissions, 'providers.read'))) {
    return NextResponse.json(
      { error: 'Missing required admin permission: providers.read' },
      { status: 403, headers: { 'Cache-Control': 'no-store' } },
    )
  }

  try {
    const dataset = await loadAuditDataset()
    const { searchParams } = new URL(request.url)

    if (searchParams.get('download') === 'txt') {
      return new NextResponse(dataset.activeTxt, {
        status: 200,
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'Content-Disposition': 'attachment; filename="active-sources.txt"',
          'Cache-Control': 'no-store',
        },
      })
    }

    const q = (searchParams.get('q') ?? '').trim().toLowerCase().slice(0, 100)
    const statusFilter = (searchParams.get('status') ?? 'ALL').trim().toUpperCase()
    const page = Math.max(1, Number(searchParams.get('page') ?? 1) || 1)
    const limit = Math.max(1, Math.min(200, Number(searchParams.get('limit') ?? 200) || 200))

    let filtered = dataset.records
    if (statusFilter && statusFilter !== 'ALL') {
      if (statusFilter === 'OTHER') {
        filtered = filtered.filter((r) => !KNOWN_STATUSES.has(r.status))
      } else {
        filtered = filtered.filter((r) => r.status === statusFilter)
      }
    }

    if (q) {
      filtered = filtered.filter(
        (r) =>
          r.domain.toLowerCase().includes(q) ||
          (r.sampleImage && r.sampleImage.toLowerCase().includes(q)) ||
          (r.error && r.error.toLowerCase().includes(q)),
      )
    }

    const filteredCount = filtered.length
    const totalPages = Math.max(1, Math.ceil(filteredCount / limit))
    const safePage = Math.min(page, totalPages)
    const start = (safePage - 1) * limit
    const items = filtered.slice(start, start + limit)

    return NextResponse.json(
      {
        summary: dataset.summary,
        filteredCount,
        page: safePage,
        limit,
        totalPages,
        items,
      },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load domain audit data.'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
