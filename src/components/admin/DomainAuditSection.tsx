'use client'

import { useEffect, useState } from 'react'
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Globe,
  Info,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
} from 'lucide-react'

interface AuditSummaryCounts {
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

interface AuditSummary {
  totalDomains: number
  totalChecked: number
  totalRemaining: number
  counts: AuditSummaryCounts
  updatedAt: string | null
}

interface AuditItem {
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

interface AuditResponse {
  summary: AuditSummary
  filteredCount: number
  page: number
  limit: number
  totalPages: number
  items: AuditItem[]
}

const AUDIT_STATUS_FILTERS = [
  'ALL',
  'ACTIVE',
  'NO_IMAGES',
  'BLOCKED',
  'ROBOTS_DISALLOWED',
  'RATE_LIMITED',
  'NOT_HTML',
  'DNS_FAIL',
  'TIMEOUT',
  'TLS_ERROR',
  'OTHER',
] as const

const AUDIT_STATUS_BADGE: Record<string, string> = {
  ACTIVE: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
  NO_IMAGES: 'border-sky-500/30 bg-sky-500/10 text-sky-600 dark:text-sky-400',
  BLOCKED: 'border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400',
  ROBOTS_DISALLOWED: 'border-[var(--omni-accent)]/30 bg-[var(--omni-accent-soft)] text-[var(--omni-accent)]',
  RATE_LIMITED: 'border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400',
  NOT_HTML: 'border-[var(--omni-border)] bg-[var(--omni-surface-2)] text-[var(--omni-text-muted)]',
  DNS_FAIL: 'border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400',
  TIMEOUT: 'border-orange-500/30 bg-orange-500/10 text-orange-600 dark:text-orange-400',
  TLS_ERROR: 'border-pink-500/30 bg-pink-500/10 text-pink-600 dark:text-pink-400',
}

const SUMMARY_STATUS_CARDS: Array<{ key: keyof AuditSummaryCounts; label: string; accent: string }> = [
  { key: 'ACTIVE', label: 'Active', accent: 'text-emerald-600 dark:text-emerald-400' },
  { key: 'NO_IMAGES', label: 'No Images', accent: 'text-sky-600 dark:text-sky-400' },
  { key: 'BLOCKED', label: 'Blocked', accent: 'text-red-600 dark:text-red-400' },
  { key: 'ROBOTS_DISALLOWED', label: 'Robots Disallowed', accent: 'text-[var(--omni-accent)]' },
  { key: 'RATE_LIMITED', label: 'Rate Limited', accent: 'text-amber-600 dark:text-amber-400' },
  { key: 'NOT_HTML', label: 'Not HTML', accent: 'text-[var(--omni-text-muted)]' },
  { key: 'DNS_FAIL', label: 'DNS Fail', accent: 'text-rose-600 dark:text-rose-400' },
  { key: 'TIMEOUT', label: 'Timeout', accent: 'text-orange-600 dark:text-orange-400' },
  { key: 'TLS_ERROR', label: 'TLS Error', accent: 'text-pink-600 dark:text-pink-400' },
  { key: 'OTHER', label: 'Other', accent: 'text-[var(--omni-text-muted)]' },
]

const VERIFIED_OPEN_WEB_SOURCES = [
  { name: 'Wikimedia Commons', type: 'Open Media API', note: 'High-resolution encyclopedic & editorial photography' },
  { name: 'Openverse', type: 'CC Search Index', note: 'Aggregated Creative Commons & public domain imagery' },
  { name: 'Flickr Public Feed', type: 'Public RSS/JSON', note: 'Live tagged community photography feeds' },
  { name: 'Reddit Public JSON', type: 'Public Subreddit Feeds', note: 'Curated photography & topic communities' },
  { name: 'Unsplash & Pexels', type: 'Curated Stock Feeds', note: 'High-resolution editorial & stock photography' },
  { name: 'Wikipedia Media', type: 'REST Page Media API', note: 'Verified subject & entity lead imagery' },
]

export interface RealtimeProviderBadge {
  id: string
  name: string
  endpoint: string
  kind: 'Keyless Engine' | 'Local DB Index' | 'API-Key Engine'
  status: 'ACTIVE' | 'AUTH_REQUIRED'
  note: string
}

export function DomainAuditSection({
  canWrite = false,
  onSourcesUpdated,
  realtimeProviders = [],
  totalActiveDbSources = 0,
  totalIndexedDbSources = 0,
  totalUniqueIndexedImages = 0,
}: {
  canWrite?: boolean
  onSourcesUpdated?: () => Promise<void> | void
  realtimeProviders?: RealtimeProviderBadge[]
  totalActiveDbSources?: number
  totalIndexedDbSources?: number
  totalUniqueIndexedImages?: number
}) {
  const [payload, setPayload] = useState<AuditResponse | null>(null)
  const [statusFilter, setStatusFilter] = useState<string>('ALL')
  const [searchInput, setSearchInput] = useState<string>('')
  const [debouncedQuery, setDebouncedQuery] = useState<string>('')
  const [page, setPage] = useState<number>(1)
  const [refreshTick, setRefreshTick] = useState<number>(0)
  const [loading, setLoading] = useState<boolean>(true)
  const [error, setError] = useState<string>('')
  const [actionBusy, setActionBusy] = useState<string | null>(null)
  const [actionNotice, setActionNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)

  const runAuditAction = async (action: 'activate_curated_sources' | 'retry_timed_out_batch') => {
    setActionBusy(action)
    setActionNotice(null)
    try {
      const res = await fetch('/api/admin/image-monitoring', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action }),
      })
      const json = (await res.json()) as {
        error?: string
        domainRecheck?: { checked: number; newlyActive: number; resolved: number }
      }
      if (!res.ok) throw new Error(json.error || `Action ${action} failed.`)
      setRefreshTick((t) => t + 1)
      if (onSourcesUpdated) await onSourcesUpdated()
      const recheckText = json.domainRecheck
        ? ` Re-probed ${json.domainRecheck.checked} timed-out domains (${json.domainRecheck.resolved} resolved, ${json.domainRecheck.newlyActive} newly active).`
        : ''
      setActionNotice({
        tone: 'success',
        text:
          action === 'activate_curated_sources'
            ? 'Curated open-web fallback sources synced and ingestion cycle triggered.'
            : `Timed-out source audit check and failed job retry completed.${recheckText}`,
      })
    } catch (err) {
      setActionNotice({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Action failed.',
      })
    } finally {
      setActionBusy(null)
    }
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      const next = searchInput.trim()
      setDebouncedQuery((prev) => {
        if (prev !== next) setLoading(true)
        return next
      })
      setPage(1)
    }, 250)
    return () => clearTimeout(timer)
  }, [searchInput])

  useEffect(() => {
    let cancelled = false
    const controller = new AbortController()
    const params = new URLSearchParams({
      status: statusFilter,
      page: String(page),
      limit: '50',
    })
    if (debouncedQuery) {
      params.set('q', debouncedQuery)
    }

    fetch(`/api/media/image-sources/audit?${params.toString()}`, {
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(async (res) => {
        const json = (await res.json()) as AuditResponse & { error?: string }
        if (!res.ok) {
          throw new Error(json.error || 'Failed to load 100K domain audit data.')
        }
        return json
      })
      .then((json) => {
        if (!cancelled) {
          setPayload(json)
          setError('')
          setLoading(false)
        }
      })
      .catch((err: unknown) => {
        if (cancelled || (err instanceof Error && err.name === 'AbortError')) return
        setError(err instanceof Error ? err.message : 'Failed to load 100K domain audit data.')
        setLoading(false)
      })

    return () => {
      cancelled = true
      controller.abort()
    }
  }, [statusFilter, page, debouncedQuery, refreshTick])

  const summary = payload?.summary
  const totalDomains = summary?.totalDomains ?? 100000
  const totalChecked = summary?.totalChecked ?? 0
  const progressPct = totalDomains > 0 ? Math.min(100, (totalChecked / totalDomains) * 100) : 0

  return (
    <section data-motion-id="MOTION-000340" className="ds-panel omni-section-settle space-y-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Globe className="h-4 w-4 text-[var(--omni-accent)]" />
            <h2 className="text-base font-semibold text-[var(--omni-text)]">100K Domain Audit</h2>
          </div>
          <p className="mt-0.5 text-xs text-[var(--omni-text-muted)]">
            {summary?.updatedAt
              ? `Last audit update: ${new Date(summary.updatedAt).toLocaleString()} · Remaining: ${summary.totalRemaining.toLocaleString()}`
              : 'Live file-backed domain audit progress from data/source-audit/'}
          </p>
          <p className="mt-1 flex items-center gap-1.5 text-[11px] text-[var(--omni-text-muted)]">
            <Info className="h-3.5 w-3.5 shrink-0 text-[var(--omni-accent)]" />
            <span>
              Only verified <strong>Active</strong> domains and <strong>Curated Open-Web Sources</strong> power Image Search; raw Tranco timeouts (CDNs, APIs, parked hosts) are excluded and can be incrementally re-probed.
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canWrite && (
            <>
              <button
                type="button"
                disabled={actionBusy !== null}
                onClick={() => void runAuditAction('activate_curated_sources')}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-blue-700 disabled:opacity-50"
              >
                <Sparkles className={`h-3.5 w-3.5 ${actionBusy === 'activate_curated_sources' ? 'animate-spin' : ''}`} />
                Activate Curated Fallback Sources
              </button>
              <button
                type="button"
                disabled={actionBusy !== null}
                onClick={() => void runAuditAction('retry_timed_out_batch')}
                className="omni-btn-secondary px-3 py-1.5 text-xs disabled:opacity-50"
              >
                <RotateCcw className={`h-3.5 w-3.5 ${actionBusy === 'retry_timed_out_batch' ? 'animate-spin' : ''}`} />
                Retry Timed-Out Batch
              </button>
            </>
          )}
          <button
            type="button"
            disabled={loading}
            onClick={() => {
              setLoading(true)
              setRefreshTick((t) => t + 1)
            }}
            className="omni-btn-secondary px-3 py-1.5 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh Audit
          </button>
          <a
            href="/api/media/image-sources/audit?download=txt"
            download="active-sources.txt"
            className="omni-btn-secondary px-3 py-1.5 text-xs"
          >
            <Download className="h-3.5 w-3.5" />
            Download active list (.txt)
          </a>
        </div>
      </div>

      {actionNotice && (
        <div
          className={`rounded-xl border px-3 py-2 text-xs ${
            actionNotice.tone === 'success'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
              : 'border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400'
          }`}
        >
          {actionNotice.text}
        </div>
      )}

      {/* Diagnostic Explanation */}
      <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-700 dark:text-amber-300">
        <div className="flex items-center gap-1.5 font-semibold">
          <Info className="h-3.5 w-3.5 shrink-0" />
          100K Domain Audit Summary
        </div>
        <p className="mt-1.5 leading-relaxed opacity-90">
          The 100K list is derived from the Tranco popularity dataset, which includes cloud/API/CDN endpoints,
          captive portals, and bot-protected sites. Auditing all 100,000 domains yielded{' '}
          <strong className="font-semibold">{summary?.counts.ACTIVE.toLocaleString() ?? '39,131'}</strong> active
          image-bearing domains.
        </p>
      </div>

      {/* Progress Bar */}
      <div className="space-y-2 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)] p-3">
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-[var(--omni-text)]">Audit Progress</span>
          <span className="font-mono tabular-nums text-[var(--omni-text-muted)]">
            {totalChecked.toLocaleString()} / {totalDomains.toLocaleString()} ({progressPct.toFixed(1)}%)
          </span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--omni-surface-3)]">
          <div
            className="h-full rounded-full bg-[var(--omni-accent-solid)] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Live Status Counts */}
      {summary && (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-6">
          <div className="rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)] px-3 py-2.5">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--omni-text-muted)]">
              Image Providers
            </p>
            <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
              {totalActiveDbSources.toLocaleString()}
            </p>
          </div>
          <div className="rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)] px-3 py-2.5">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--omni-text-muted)]">
              Live Engines
            </p>
            <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[var(--omni-accent)]">
              {realtimeProviders.filter((p) => p.status === 'ACTIVE').length.toLocaleString()}
            </p>
          </div>
          {SUMMARY_STATUS_CARDS.map((card) => (
            <div
              key={card.key}
              className="rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)] px-3 py-2.5"
            >
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--omni-text-muted)]">
                {card.label}
              </p>
              <p className={`mt-0.5 font-mono text-sm font-semibold tabular-nums ${card.accent}`}>
                {summary.counts[card.key].toLocaleString()}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Filter Pills + Search Box */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5 text-[11px]">
          {AUDIT_STATUS_FILTERS.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => {
                setLoading(true)
                setStatusFilter(st)
                setPage(1)
              }}
              className={`cursor-pointer rounded-md border px-2.5 py-1 font-medium transition-colors ${
                statusFilter === st
                  ? 'border-[var(--omni-accent)] bg-[var(--omni-accent-solid)] text-white'
                  : 'border-[var(--omni-border)] bg-[var(--omni-surface-2)] text-[var(--omni-text-muted)] hover:text-[var(--omni-text)]'
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--omni-text-muted)]" />
          <input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search domain or image URL..."
            className="omni-input w-full rounded-xl py-1.5 pl-8 pr-3 text-xs"
          />
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-400">
          {error}
        </div>
      )}

      {/* Paginated Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-[var(--omni-border)] text-[10px] uppercase tracking-wider text-[var(--omni-text-muted)]">
              <th className="py-2 pr-3">Domain</th>
              <th className="py-2 pr-3">Status</th>
              <th className="py-2 pr-3">HTTP</th>
              <th className="py-2 pr-3">Images</th>
              <th className="py-2 pr-3">Sample Image</th>
              <th className="py-2 text-right">Time</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--omni-border)]/50">
            {loading && !payload ? (
              <tr>
                <td colSpan={6} className="py-6 text-center text-[var(--omni-text-muted)]">
                  Loading domain audit results...
                </td>
              </tr>
            ) : !payload || payload.items.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-6 text-center text-[var(--omni-text-muted)]">
                  {totalChecked === 0
                    ? 'No domain audit records found yet. Run scripts/audit-100k-sources.mjs to start auditing.'
                    : 'No domains match the current filter or search query.'}
                </td>
              </tr>
            ) : (
              payload.items.map((item) => (
                <tr key={item.domain} className="transition-colors hover:bg-[var(--omni-surface-2)]/60">
                  <td className="py-2 pr-3">
                    <div className="font-mono font-medium text-[var(--omni-text)]">{item.domain}</div>
                    {item.error && (
                      <div className="max-w-xs truncate text-[10px] text-[var(--omni-text-muted)]" title={item.error}>
                        {item.error}
                      </div>
                    )}
                  </td>
                  <td className="py-2 pr-3">
                    <span
                      className={`inline-flex rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold ${
                        AUDIT_STATUS_BADGE[item.status] ?? 'border-[var(--omni-border)] bg-[var(--omni-surface-2)] text-[var(--omni-text-muted)]'
                      }`}
                    >
                      {item.status}
                    </span>
                  </td>
                  <td className="py-2 pr-3 font-mono text-[11px] text-[var(--omni-text-muted)]">
                    {item.httpStatus ?? '—'}
                  </td>
                  <td className="py-2 pr-3 font-mono text-[11px] text-[var(--omni-text)]">
                    {item.imageCount.toLocaleString()}
                  </td>
                  <td className="max-w-xs truncate py-2 pr-3 font-mono text-[11px]">
                    {item.sampleImage &&
                    (item.sampleImage.startsWith('https://') || item.sampleImage.startsWith('http://')) ? (
                      <a
                        href={item.sampleImage}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[var(--omni-accent)] hover:underline"
                        title={item.sampleImage}
                      >
                        {item.sampleImage}
                      </a>
                    ) : (
                      <span className="text-[var(--omni-text-muted)]">{item.sampleImage ?? '—'}</span>
                    )}
                  </td>
                  <td className="py-2 text-right font-mono text-[11px] text-[var(--omni-text-muted)]">
                    {item.ms !== null ? `${item.ms}ms` : '—'}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      {payload && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--omni-border)]/60 pt-3 text-xs text-[var(--omni-text-muted)]">
          <span>
            Showing {payload.items.length.toLocaleString()} of {payload.filteredCount.toLocaleString()} matching domains
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={loading || payload.page <= 1}
              onClick={() => {
                setLoading(true)
                setPage((p) => Math.max(1, p - 1))
              }}
              className="omni-btn-secondary inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Prev
            </button>
            <span className="font-mono text-[11px] text-[var(--omni-text)]">
              Page {payload.page} / {payload.totalPages}
            </span>
            <button
              type="button"
              disabled={loading || payload.page >= payload.totalPages}
              onClick={() => {
                setLoading(true)
                setPage((p) => Math.min(payload.totalPages, p + 1))
              }}
              className="omni-btn-secondary inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs disabled:opacity-40"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
