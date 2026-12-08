'use client'

import { useState } from 'react'
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Database,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Tag,
  Trash2,
} from 'lucide-react'
import type { ImageMonitoringDashboardPayload } from '@/lib/image-engine/monitoring'
import { AdminNoticeBanner, AdminPageHeader, AdminPanelCard } from './admin-ui'
import { DomainAuditSection } from './DomainAuditSection'

function formatTs(iso: string | null): string {
  if (!iso) return 'Never'
  try {
    return new Date(iso).toLocaleString()
  } catch {
    return iso
  }
}

function formatDelay(sec: number | null): string {
  if (sec === null) return 'N/A'
  if (sec < 60) return `${sec}s`
  if (sec < 3600) return `${Math.round(sec / 60)}m`
  if (sec < 86400) return `${(sec / 3600).toFixed(1)}h`
  return `${(sec / 86400).toFixed(1)}d`
}

const STATUS_BADGE: Record<string, string> = {
  ACTIVE: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
  CONFIGURED: 'border-sky-500/30 bg-sky-500/10 text-sky-600 dark:text-sky-400',
  FAILING: 'border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400',
  RATE_LIMITED: 'border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400',
  AUTH_REQUIRED: 'border-[var(--omni-accent)]/30 bg-[var(--omni-accent-soft)] text-[var(--omni-accent)]',
  BLOCKED: 'border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400',
  UNSUPPORTED: 'border-[var(--omni-border)] bg-[var(--omni-surface-2)] text-[var(--omni-text-muted)]',
}

export function ImageMonitoringClient({
  initialData,
  canWrite = false,
}: {
  initialData: ImageMonitoringDashboardPayload
  canWrite?: boolean
}) {
  const [data, setData] = useState<ImageMonitoringDashboardPayload>(initialData)
  const [busyAction, setBusyAction] = useState<string | null>(null)
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)
  const [statusFilter, setStatusFilter] = useState<string>('ALL')
  const [newTopic, setNewTopic] = useState<string>('')

  const refreshDashboard = async () => {
    const res = await fetch('/api/admin/image-monitoring', { cache: 'no-store' })
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string }
      throw new Error(body.error || 'Failed to refresh dashboard data.')
    }
    const next = (await res.json()) as ImageMonitoringDashboardPayload
    setData(next)
  }

  const runAction = async (
    action: string,
    extra?: { domain?: string; creatorSlug?: string; topicName?: string },
  ) => {
    const key = extra?.domain
      ? `${action}:${extra.domain}`
      : extra?.creatorSlug
        ? `${action}:${extra.creatorSlug}`
        : action
    setBusyAction(key)
    setNotice(null)
    try {
      const res = await fetch('/api/admin/image-monitoring', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action, ...extra }),
      })
      const json = (await res.json()) as { error?: string }
      if (!res.ok) throw new Error(json.error || `Action ${action} failed.`)
      await refreshDashboard()
      if (action === 'add_topic') setNewTopic('')
      setNotice({ tone: 'success', text: `Completed "${action}" successfully.` })
    } catch (err) {
      setNotice({ tone: 'error', text: err instanceof Error ? err.message : 'Action failed.' })
    } finally {
      setBusyAction(null)
    }
  }

  const { metrics, queueStatus, failingSourceDetails, sources, monitoredCreators, topQueries, realtimeProviders, discoveryMetrics } = data
  const activeRealtimeProviders = (realtimeProviders ?? []).filter((p) => p.status === 'ACTIVE')

  const filteredSources =
    statusFilter === 'ALL' ? sources : sources.filter((s) => s.status === statusFilter)

  return (
    <div data-motion-id="MOTION-000341" className="omni-section-settle space-y-6">
      <AdminPageHeader
        eyebrow="MAU Image Search Infrastructure"
        title="Backend Source Monitoring"
        description={`Live database-verified telemetry. Static Tranco catalog (${metrics.catalogDomainsCount.toLocaleString()} domains) is tracked separately from verified active connectors.`}
        actions={
          canWrite ? (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void runAction('run_audit')}
                className="omni-btn-secondary px-3 py-2 text-xs"
              >
                <Activity className={`h-3.5 w-3.5 ${busyAction === 'run_audit' ? 'animate-spin' : ''}`} />
                Run Source Audit
              </button>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void runAction('run_ingestion')}
                className="omni-btn-secondary px-3 py-2 text-xs"
              >
                <Database className={`h-3.5 w-3.5 ${busyAction === 'run_ingestion' ? 'animate-spin' : ''}`} />
                Run Ingestion Now
              </button>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void runAction('retry_failed_jobs')}
                className="omni-btn-secondary px-3 py-2 text-xs"
              >
                <RotateCcw className={`h-3.5 w-3.5 ${busyAction === 'retry_failed_jobs' ? 'animate-spin' : ''}`} />
                Retry Failed Jobs
              </button>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void runAction('run_daily_refresh')}
                className="omni-btn-primary px-3.5 py-2 text-xs"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${busyAction === 'run_daily_refresh' ? 'animate-spin' : ''}`} />
                Full Daily Refresh
              </button>
            </div>
          ) : undefined
        }
      />

      {notice && (
        <AdminNoticeBanner tone={notice.tone} message={notice.text} onDismiss={() => setNotice(null)} />
      )}

      {/* 12 Live Metrics Grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        <MetricCard
          label="Configured Sources"
          value={metrics.configuredSources.toLocaleString()}
          sub={`${metrics.authRequiredSources} auth required · ${metrics.unsupportedSources} unsupported`}
        />
        <MetricCard
          label="Active Sources (Verified)"
          value={metrics.activeSources.toLocaleString()}
          accent="emerald"
          sub={`${metrics.indexedSources} contributed images`}
        />
        <MetricCard
          label="Failing Sources"
          value={metrics.failingSources.toLocaleString()}
          accent={metrics.failingSources > 0 ? 'rose' : 'default'}
          sub={`${metrics.rateLimitedSources} rate-limited · ${metrics.blockedSources} blocked`}
        />
        <MetricCard label="Last Successful Fetch" value={formatTs(metrics.lastSuccessfulFetch)} compact />
        <MetricCard label="Newly Indexed Today" value={metrics.newlyIndexedToday.toLocaleString()} accent="primary" />
        <MetricCard
          label="Total Unique Indexed Images"
          value={metrics.totalUniqueIndexedImages.toLocaleString()}
          accent="primary"
        />
        <MetricCard label="Duplicate Images Rejected" value={metrics.duplicateImagesRejected.toLocaleString()} />
        <MetricCard label="Images Indexed / Hour" value={metrics.imagesIndexedPerHour.toLocaleString()} />
        <MetricCard
          label="Avg Discovery Delay"
          value={formatDelay(metrics.avgDiscoveryDelaySec)}
          sub="Measured (discovered - published)"
        />
        <MetricCard
          label="Provider Rate-Limit Errors"
          value={metrics.providerRateLimitErrors.toLocaleString()}
          accent={metrics.providerRateLimitErrors > 0 ? 'amber' : 'default'}
        />
        <MetricCard
          label="Background Queue Status"
          value={`${queueStatus.running} running · ${queueStatus.queued} queued`}
          sub={`${queueStatus.retrying} retrying · ${queueStatus.failed} failed · ${queueStatus.completed24h} done (24h)`}
          compact
        />
        <MetricCard label="Last Completed Daily Refresh" value={formatTs(metrics.lastCompletedDailyRefresh)} compact />
      </div>

      {/* 30,000 Verified Image Domains Pipeline */}
      {discoveryMetrics && (
        <AdminPanelCard
          title="30,000 Verified Image Domains Pipeline"
          description="PostgreSQL-backed genuine domain verification (DNS + SSRF + robots.txt + binary image signatures + >=300x200 & >=10KB + >=3 distinct images)."
          actions={
            <div className="flex flex-wrap items-center gap-2">
              {canWrite && (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void runAction('verify_domains_batch')}
                  className="omni-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${busyAction === 'verify_domains_batch' ? 'animate-spin' : ''}`} />
                  {busyAction === 'verify_domains_batch' ? 'Verifying…' : 'Verify Batch (30)'}
                </button>
              )}
              <a
                href="/api/admin/image-monitoring?export=verified"
                className="omni-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
              >
                Export Verified (.txt)
              </a>
            </div>
          }
        >
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <MetricCard
              label="Verified Active Domains"
              value={discoveryMetrics.totalVerifiedDomains.toLocaleString()}
              sub={`Target: ${discoveryMetrics.targetVerifiedDomains.toLocaleString()}`}
              accent="emerald"
            />
            <MetricCard
              label="Active Low-Volume (1–2 imgs)"
              value={discoveryMetrics.activeLowVolumeDomains.toLocaleString()}
            />
            <MetricCard
              label="Total Discovered Domains"
              value={discoveryMetrics.totalDiscoveredDomains.toLocaleString()}
            />
            <MetricCard
              label="Awaiting Verification"
              value={discoveryMetrics.awaitingVerification.toLocaleString()}
            />
            <MetricCard
              label="Remaining Toward 30K"
              value={discoveryMetrics.remainingTo30k.toLocaleString()}
              sub={`Rejected: ${discoveryMetrics.totalRejectedDomains.toLocaleString()}`}
            />
          </div>
        </AdminPanelCard>
      )}

      {/* Real-Time Image Search Providers */}
      <AdminPanelCard
        title="Real-Time Image Search Providers"
        description="Live engines queried by /api/media/image-search when a user runs a search."
        actions={
          <span className="omni-badge inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium">
            <CheckCircle2 className="h-3 w-3 text-emerald-500" />
            {activeRealtimeProviders.length} / {(realtimeProviders ?? []).length} Active in Live Search
          </span>
        }
      >
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {(realtimeProviders ?? []).map((provider) => (
            <div
              key={provider.id}
              className="flex flex-col justify-between gap-1.5 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)] p-3 text-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-[var(--omni-text)]">{provider.name}</p>
                  <p className="truncate font-mono text-[10px] text-[var(--omni-text-muted)]">{provider.endpoint}</p>
                </div>
                <span
                  className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                    STATUS_BADGE[provider.status] ?? ''
                  }`}
                >
                  {provider.status}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 pt-1 text-[11px] text-[var(--omni-text-muted)]">
                <span className="truncate">{provider.note}</span>
                <span className="shrink-0 rounded bg-[var(--omni-surface)] px-1.5 py-0.5 text-[10px]">
                  {provider.kind}
                </span>
              </div>
            </div>
          ))}
        </div>
      </AdminPanelCard>

      {/* Custom Topic Monitors */}
      <AdminPanelCard
        title="Custom Topic Monitors"
        description="Add any custom topic or query to monitor on demand across permitted public sources (Wikimedia Commons, Openverse, Flickr, Reddit)."
        actions={
          <span className="omni-badge inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px]">
            <Tag className="h-3 w-3 text-[var(--omni-accent)]" />
            {monitoredCreators.length} {monitoredCreators.length === 1 ? 'topic' : 'topics'}
          </span>
        }
      >
        {canWrite && (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (!newTopic.trim() || busyAction !== null) return
              void runAction('add_topic', { topicName: newTopic.trim() })
            }}
            className="mb-4 flex flex-wrap items-center gap-2"
          >
            <input
              type="text"
              value={newTopic}
              onChange={(e) => setNewTopic(e.target.value)}
              placeholder="Add custom topic or query (e.g. architecture, wildlife, space)..."
              className="omni-input min-w-[240px] flex-1 rounded-xl px-3 py-1.5 text-xs"
            />
            <button
              type="submit"
              disabled={!newTopic.trim() || busyAction !== null}
              className="omni-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Topic
            </button>
          </form>
        )}

        {monitoredCreators.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[var(--omni-border)] bg-[var(--omni-surface-2)]/50 p-4 text-center text-xs text-[var(--omni-text-muted)]">
            No custom topics monitored yet. Add a topic above to track it on demand.
          </p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {monitoredCreators.map((topic) => (
              <div
                key={topic.id}
                className="space-y-2 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)] p-3.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-[var(--omni-text)]">{topic.name}</p>
                    <p className="text-[11px] text-[var(--omni-text-muted)]">
                      Refresh delay: ~{Math.round(topic.achievableRefreshDelaySec / 60)} min · Indexed:{' '}
                      {topic.totalIndexedImages}
                    </p>
                  </div>
                  {canWrite && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => void runAction('sync_creator', { creatorSlug: topic.slug })}
                        className="omni-btn-secondary rounded-lg px-2.5 py-1 text-[11px]"
                      >
                        <Sparkles className="h-3 w-3" />
                        Sync Now
                      </button>
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => void runAction('remove_topic', { creatorSlug: topic.slug })}
                        className="omni-btn-secondary rounded-lg px-2 py-1 text-[11px] text-rose-500 hover:text-rose-600"
                        title="Remove topic"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap gap-3 text-[11px] text-[var(--omni-text-muted)]">
                  <span>Last checked: {formatTs(topic.lastCheckedAt)}</span>
                  <span>Last new image: {formatTs(topic.lastNewImageAt)}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </AdminPanelCard>

      {/* Failing / Rate-Limited Sources Alert Panel */}
      {failingSourceDetails.length > 0 && (
        <section className="rounded-lg border border-[var(--ds-danger)]/30 bg-[var(--ds-danger-soft)] p-4">
          <div className="mb-3 flex items-center gap-2 text-rose-600 dark:text-rose-400">
            <AlertTriangle className="h-4 w-4" />
            <h2 className="text-sm font-semibold">
              Failing, Rate-Limited, or Blocked Sources ({failingSourceDetails.length})
            </h2>
          </div>
          <div className="space-y-2">
            {failingSourceDetails.map((src) => (
              <div
                key={src.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/20 bg-[var(--omni-surface)] px-3.5 py-2.5 text-xs"
              >
                <div className="space-y-0.5">
                  <p className="font-medium text-[var(--omni-text)]">
                    {src.name}{' '}
                    <span className="font-mono text-[11px] text-[var(--omni-text-muted)]">({src.domain})</span>
                  </p>
                  <p className="text-[11px] text-rose-600 dark:text-rose-400">{src.lastError || src.status}</p>
                  <p className="text-[10px] text-[var(--omni-text-muted)]">
                    Failures: {src.failureCount} · Retry: {src.retryStatus} · Next check: {formatTs(src.nextCheckAt)}
                  </p>
                </div>
                {canWrite && (
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void runAction('retry_source', { domain: src.domain })}
                    className="omni-btn-secondary rounded-lg px-2.5 py-1 text-[11px]"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Retry Source
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Full Source Registry Table */}
      <AdminPanelCard
        title={`Source Health Registry (${filteredSources.length})`}
        actions={
          <div className="flex flex-wrap gap-1.5 text-[11px]">
            {['ALL', 'ACTIVE', 'FAILING', 'RATE_LIMITED', 'AUTH_REQUIRED', 'UNSUPPORTED'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-full border px-2.5 py-1 font-medium transition-colors ${
                  statusFilter === st
                    ? 'border-[var(--omni-accent)] bg-[var(--omni-accent-solid)] text-white'
                    : 'border-[var(--omni-border)] bg-[var(--omni-surface-2)] text-[var(--omni-text-muted)] hover:text-[var(--omni-text)]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--omni-border)] text-[10px] uppercase tracking-wider text-[var(--omni-text-muted)]">
                <th className="py-2 pr-3">Source</th>
                <th className="py-2 pr-3">Connector</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 pr-3">Unique Images</th>
                <th className="py-2 pr-3">Last Checked</th>
                <th className="py-2 pr-3">Last Error</th>
                {canWrite && <th className="py-2 text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--omni-border)]">
              {filteredSources.map((src) => (
                <tr key={src.id} className="transition-colors hover:bg-[var(--omni-surface-2)]/60">
                  <td className="py-2.5 pr-3">
                    <div className="font-medium text-[var(--omni-text)]">{src.name}</div>
                    <div className="font-mono text-[10px] text-[var(--omni-text-muted)]">{src.domain}</div>
                  </td>
                  <td className="py-2.5 pr-3 font-mono text-[11px] text-[var(--omni-text-muted)]">
                    {src.connectorType}
                  </td>
                  <td className="py-2.5 pr-3">
                    <span
                      className={`inline-flex rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold ${
                        STATUS_BADGE[src.status] ?? STATUS_BADGE.UNSUPPORTED
                      }`}
                    >
                      {src.status}
                    </span>
                  </td>
                  <td className="py-2.5 pr-3 font-mono tabular-nums text-[var(--omni-text)]">
                    {src.uniqueImagesCount.toLocaleString()}
                  </td>
                  <td className="py-2.5 pr-3 text-[11px] text-[var(--omni-text-muted)]">
                    {formatTs(src.lastCheckedAt)}
                  </td>
                  <td
                    className="max-w-xs truncate py-2.5 pr-3 text-[11px] text-[var(--omni-text-muted)]"
                    title={src.lastError ?? ''}
                  >
                    {src.lastError ?? '—'}
                  </td>
                  {canWrite && (
                    <td className="py-2.5 text-right">
                      {src.connectorType !== 'federated_web_index' && (
                        <button
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() => void runAction('retry_source', { domain: src.domain })}
                          className="omni-btn-secondary rounded-lg px-2.5 py-1 text-[11px]"
                        >
                          Check
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </AdminPanelCard>

      {/* Recent Background Jobs & Top Search Queries */}
      <div className="grid gap-4 lg:grid-cols-2">
        <AdminPanelCard
          title="Recent Ingestion Jobs"
          actions={<Clock className="h-4 w-4 text-[var(--omni-accent)]" />}
        >
          <div className="space-y-2 text-xs">
            {queueStatus.recentJobs.length === 0 ? (
              <p className="text-[var(--omni-text-muted)]">No background jobs recorded yet.</p>
            ) : (
              queueStatus.recentJobs.map((job) => (
                <div
                  key={job.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)] px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-[var(--omni-text)]">
                      {job.jobType} {job.targetKey ? `· ${job.targetKey}` : ''}
                    </p>
                    <p className="text-[10px] text-[var(--omni-text-muted)]">
                      +{job.imagesIndexed} indexed · {job.duplicatesRejected} dups rejected ·{' '}
                      {formatTs(job.completedAt ?? job.createdAt)}
                    </p>
                  </div>
                  <span className="omni-badge inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px]">
                    {job.status === 'COMPLETED' ? (
                      <CheckCircle2 className="h-3 w-3 text-emerald-500" />
                    ) : job.status === 'FAILED' ? (
                      <ShieldAlert className="h-3 w-3 text-rose-500" />
                    ) : null}
                    {job.status}
                  </span>
                </div>
              ))
            )}
          </div>
        </AdminPanelCard>

        <AdminPanelCard title="Real Search Query Demand (Feeds Trending)">
          <div className="space-y-2 text-xs">
            {topQueries.length === 0 ? (
              <p className="text-[var(--omni-text-muted)]">No search queries recorded yet.</p>
            ) : (
              topQueries.map((q) => (
                <div
                  key={q.query}
                  className="flex items-center justify-between rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)] px-3 py-2"
                >
                  <span className="font-medium text-[var(--omni-text)]">{q.query}</span>
                  <span className="font-mono text-[11px] tabular-nums text-[var(--omni-text-muted)]">
                    {q.recent24hCount} (24h) · {q.searchCount} total
                  </span>
                </div>
              ))
            )}
          </div>
        </AdminPanelCard>
      </div>

      {/* 100K Domain Audit Section */}
      <DomainAuditSection
        canWrite={canWrite}
        onSourcesUpdated={refreshDashboard}
        realtimeProviders={realtimeProviders}
        totalActiveDbSources={metrics.activeSources}
        totalIndexedDbSources={metrics.indexedSources}
        totalUniqueIndexedImages={metrics.totalUniqueIndexedImages}
      />
    </div>
  )
}

function MetricCard({
  label,
  value,
  sub,
  accent = 'default',
  compact = false,
}: {
  label: string
  value: string
  sub?: string
  accent?: 'default' | 'emerald' | 'rose' | 'amber' | 'primary'
  compact?: boolean
}) {
  const color =
    accent === 'emerald'
      ? 'text-emerald-600 dark:text-emerald-400'
      : accent === 'rose'
        ? 'text-rose-600 dark:text-rose-400'
        : accent === 'amber'
          ? 'text-amber-600 dark:text-amber-400'
          : accent === 'primary'
            ? 'text-[var(--omni-accent)]'
            : 'text-[var(--omni-text)]'

  return (
    <div data-motion-id="MOTION-000350" className="ds-panel omni-tab-enter p-4">
      <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--omni-text-muted)]">{label}</p>
      <p className={`mt-1.5 font-mono font-semibold tabular-nums ${compact ? 'text-xs' : 'text-lg'} ${color}`}>
        {value}
      </p>
      {sub && <p className="mt-1 text-[11px] text-[var(--omni-text-muted)]">{sub}</p>}
    </div>
  )
}
