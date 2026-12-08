'use client'

import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { USAGE_FEATURES, type UsageFeature } from '@/lib/usage-features'
import { CommandCenterCard } from '@/components/CommandCenterCard'
import { LiveProgressRing } from '@/components/motion/ai-workflow/LiveProgressRing'
import { AnimatedNumber } from '@/components/motion/app-interactions/AnimatedNumber'
import { ProceduralMotionSurface } from '@/components/motion/ProceduralMotionSurface'
import { useMotion } from '@/providers/MotionProvider'
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Cpu,
  DollarSign,
  Download,
  Filter,
  Info,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react'

type UsageSummary = {
  period: { start: string; end: string }
  allowance: string | null
  used: string
  reserved: string
  remaining: string | null
  percentUsed: number | null
  isOverAllowance: boolean
  isUnlimited: boolean
  isOwner: boolean
  requestCount: number
  tokens: { input: string; output: string; cachedInput: string; reasoning: string }
  cost: { amount: number | null; currency: string }
  byModel: Array<{
    modelId: string | null
    modelName: string
    providerKey: string
    providerName: string
    billableUnits: string
    inputTokens: string
    outputTokens: string
    cachedInputTokens: string
    reasoningTokens: string
    providerCost: string | null
    requestCount: number
  }>
  byProvider: Array<{
    providerKey: string
    billableUnits: string
    inputTokens: string
    outputTokens: string
    providerCost: string | null
    requestCount: number
  }>
  byFeature: Array<{
    feature: string
    label: string
    billableUnits: string
    providerCost: string | null
    requestCount: number
  }>
  reservations: { count: number; reservedUnits: string }
}

type UsageRecord = {
  id: string
  requestId: string
  modelId: string | null
  providerKey: string
  providerModelId: string
  inputTokens: string | null
  outputTokens: string | null
  cachedInputTokens: string | null
  reasoningTokens: string | null
  tokenCountsEstimated: boolean
  providerCost: string | null
  providerCostCurrency: string | null
  billableUnits: string
  platformBillingExempt: boolean
  latencyMs: number | null
  success: boolean
  createdAt: string
  modelName: string
  providerName: string
  feature: string
  conversationTitle: string | null
  projectId: string | null
}

type HistoryResponse = {
  records: UsageRecord[]
  pagination: { page: number; pageSize: number; total: number; totalPages: number }
}

type RealtimeEvent = {
  type: 'snapshot' | 'update' | 'heartbeat'
  timestamp: string
  used?: string
  reserved?: string
  allowance?: string | null
  remaining?: string | null
  percentUsed?: number | null
  isOverAllowance?: boolean
  requestCount?: number
  reservationCount?: number
}

function formatNumber(num: string | number): string {
  const n = typeof num === 'string' ? parseInt(num, 10) : num
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`
  return n.toLocaleString()
}

function formatCurrency(amount: number | null, currency: string): string {
  if (amount === null) return '—'
  const formatter = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: currency === 'INR' ? 'INR' : 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
  return formatter.format(amount / 100)
}

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function StatCard({ label, value, subtext, icon: IconComponent, trend, className = '', style }: {
  label: string
  value: string | number
  subtext?: string
  icon: React.ComponentType<{ className?: string }>
  trend?: { value: string; positive: boolean }
  className?: string
  style?: React.CSSProperties
}) {
  const isNumericValue = typeof value === 'number' || /\d/.test(String(value))
  return (
    <div style={style} className={`omni-tinted-card p-5 ${className}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-[var(--omni-text-muted)]">{label}</p>
          <p
            className={`mt-2 text-2xl font-semibold tracking-tight text-[var(--omni-text)] ${
              isNumericValue ? 'font-mono tabular-nums' : 'font-sans'
            }`}
          >
            {value}
          </p>
          {subtext && (
            <p className="mt-1 font-mono text-[11px] text-[var(--omni-text-subtle)]">{subtext}</p>
          )}
          {trend && (
            <p className={`mt-1 text-xs font-medium ${trend.positive ? 'text-emerald-500' : 'text-rose-500'}`}>
              {trend.value}
            </p>
          )}
        </div>
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--omni-section-accent-soft)] text-[var(--omni-section-accent)] ring-1 ring-inset ring-[var(--omni-section-border)]">
          <IconComponent className="h-4 w-4" aria-hidden="true" />
        </div>
      </div>
    </div>
  )
}

function ModelBreakdownTable({ data }: { data: UsageSummary['byModel'] }) {
  return (
    <div className="omni-tinted-card overflow-x-auto">
      <table className="w-full text-xs" role="table">
        <thead>
          <tr className="border-b border-[var(--omni-border)] bg-[var(--omni-surface-2)]/60 text-left text-[11px] font-semibold uppercase tracking-wider text-[var(--omni-text-subtle)]">
            <th className="px-3 py-2.5">Model</th>
            <th className="px-3 py-2.5 text-right">Req</th>
            <th className="px-3 py-2.5 text-right">Input</th>
            <th className="px-3 py-2.5 text-right">Output</th>
            <th className="px-3 py-2.5 text-right">Units</th>
            <th className="px-3 py-2.5 text-right">Cost</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--omni-border)]">
          {data.map((row, i) => (
            <tr key={`${row.modelId}-${i}`} className="transition-colors hover:bg-[var(--omni-section-accent-soft)]/35">
              <td className="px-3 py-2.5 font-medium text-[var(--omni-text)]">{row.modelName}</td>
              <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[var(--omni-text-muted)]">{row.requestCount}</td>
              <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[var(--omni-text-muted)]">{formatNumber(row.inputTokens)}</td>
              <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[var(--omni-text-muted)]">{formatNumber(row.outputTokens)}</td>
              <td className="px-3 py-2.5 text-right font-mono font-medium tabular-nums text-[var(--omni-text)]">{formatNumber(row.billableUnits)}</td>
              <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[var(--omni-text-muted)]">
                {row.providerCost ? formatCurrency(Math.round(parseFloat(row.providerCost) * 100), 'USD') : '—'}
              </td>
            </tr>
          ))}
          {!data.length && (
            <tr>
              <td colSpan={6} className="px-3 py-8 text-center text-xs text-[var(--omni-text-muted)]">No usage data for this period</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  )
}

function ProviderBreakdownTable({ data }: { data: UsageSummary['byProvider'] }) {
  return (
    <div className="omni-tinted-card overflow-x-auto">
      <table className="w-full text-xs" role="table">
        <thead>
          <tr className="border-b border-[var(--omni-border)] bg-[var(--omni-surface-2)]/60 text-left text-[11px] font-semibold uppercase tracking-wider text-[var(--omni-text-subtle)]">
            <th className="px-3 py-2.5">Provider</th>
            <th className="px-3 py-2.5 text-right">Req</th>
            <th className="px-3 py-2.5 text-right">Input</th>
            <th className="px-3 py-2.5 text-right">Output</th>
            <th className="px-3 py-2.5 text-right">Units</th>
            <th className="px-3 py-2.5 text-right">Cost</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--omni-border)]">
          {data.map((row, i) => (
            <tr key={`${row.providerKey}-${i}`} className="transition-colors hover:bg-[var(--omni-section-accent-soft)]/35">
              <td className="px-3 py-2.5 font-medium capitalize text-[var(--omni-text)]">{row.providerKey}</td>
              <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[var(--omni-text-muted)]">{row.requestCount}</td>
              <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[var(--omni-text-muted)]">{formatNumber(row.inputTokens)}</td>
              <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[var(--omni-text-muted)]">{formatNumber(row.outputTokens)}</td>
              <td className="px-3 py-2.5 text-right font-mono font-medium tabular-nums text-[var(--omni-text)]">{formatNumber(row.billableUnits)}</td>
              <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[var(--omni-text-muted)]">
                {row.providerCost ? formatCurrency(Math.round(parseFloat(row.providerCost) * 100), 'USD') : '—'}
              </td>
            </tr>
          ))}
          {!data.length && (
            <tr>
              <td colSpan={6} className="px-3 py-8 text-center text-xs text-[var(--omni-text-muted)]">No usage data for this period</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  )
}

function SimpleBarChart({ data, maxValue, height = 120, labelKey = 'label', valueKey = 'value', color = 'var(--omni-accent)' }: {
  data: Array<Record<string, unknown>>
  maxValue: number
  height?: number
  labelKey?: string
  valueKey?: string
  color?: string
}) {
  if (!data.length || maxValue === 0) {
    return <div className="flex h-[120px] items-center justify-center text-xs text-[var(--omni-text-muted)]">No data</div>
  }

  return (
    <div className="flex items-end justify-center gap-2.5" style={{ height }} role="img" aria-label="Usage chart">
      {data.slice(0, 8).map((item, i) => {
        const value = Number(item[valueKey] ?? 0)
        const barHeight = maxValue > 0 ? Math.max(4, (value / maxValue) * 100) : 0
        return (
          <div key={i} className="flex h-full min-w-0 flex-1 flex-col items-center gap-1.5" title={`${item[labelKey]}: ${formatNumber(value)}`}>
            <div className="flex min-h-0 w-full flex-1 items-end">
              <div
                className="w-full rounded-t-md transition-all duration-300"
                style={{
                  height: `${barHeight}%`,
                  backgroundColor: color,
                }}
              />
            </div>
            <span className="w-full truncate text-center font-mono text-[10px] text-[var(--omni-text-subtle)]" style={{ maxWidth: '64px' }}>
              {String(item[labelKey] ?? '').slice(0, 12)}
            </span>
          </div>
        )
      })}
    </div>
  )
}

function HistoryTable({
  records,
  pagination,
  onPageChange,
  onSort,
  onPageSizeChange,
  sortField,
  sortOrder,
}: {
  records: UsageRecord[]
  pagination: HistoryResponse['pagination']
  onPageChange: (page: number) => void
  onPageSizeChange: (size: number) => void
  onSort: (field: string) => void
  sortField: string
  sortOrder: 'asc' | 'desc'
}) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <label htmlFor="page-size" className="text-xs font-medium text-[var(--omni-text-muted)]">Rows per page</label>
          <select
            id="page-size"
            value={pagination.pageSize}
            onChange={e => onPageSizeChange(Number(e.target.value))}
            className="omni-input h-8 w-20 py-1 text-xs"
          >
            <option value={10}>10</option>
            <option value={20}>20</option>
            <option value={50}>50</option>
            <option value={100}>100</option>
          </select>
        </div>
        <span className="font-mono text-[11px] text-[var(--omni-text-subtle)]">
          {pagination.total.toLocaleString()} total records
        </span>
      </div>

      <div className="overflow-x-auto rounded-xl border border-[var(--omni-border)]">
        <table className="w-full text-xs" role="table">
          <thead className="bg-[var(--omni-surface-2)]/60">
            <tr className="border-b border-[var(--omni-border)] text-left text-[var(--omni-text-subtle)]">
              <th className="p-3 font-medium">
                <button type="button" className="text-left font-medium hover:text-[var(--omni-text)]" onClick={() => onSort('createdAt')}>
                  Date & Time {sortField === 'createdAt' && (sortOrder === 'asc' ? '↑' : '↓')}
                </button>
              </th>
              <th className="p-3 font-medium">
                <button type="button" className="text-left font-medium hover:text-[var(--omni-text)]" onClick={() => onSort('modelName')}>
                  Model {sortField === 'modelName' && (sortOrder === 'asc' ? '↑' : '↓')}
                </button>
              </th>
              <th className="p-3 font-medium">
                <button type="button" className="text-left font-medium hover:text-[var(--omni-text)]" onClick={() => onSort('providerName')}>
                  Provider {sortField === 'providerName' && (sortOrder === 'asc' ? '↑' : '↓')}
                </button>
              </th>
              <th className="p-3 text-right font-medium">
                <button type="button" className="font-medium hover:text-[var(--omni-text)]" onClick={() => onSort('inputTokens')}>
                  Input {sortField === 'inputTokens' && (sortOrder === 'asc' ? '↑' : '↓')}
                </button>
              </th>
              <th className="p-3 text-right font-medium">
                <button type="button" className="font-medium hover:text-[var(--omni-text)]" onClick={() => onSort('outputTokens')}>
                  Output {sortField === 'outputTokens' && (sortOrder === 'asc' ? '↑' : '↓')}
                </button>
              </th>
              <th className="p-3 text-right font-medium">
                <button type="button" className="font-medium hover:text-[var(--omni-text)]" onClick={() => onSort('billableUnits')}>
                  Units {sortField === 'billableUnits' && (sortOrder === 'asc' ? '↑' : '↓')}
                </button>
              </th>
              <th className="p-3 text-right font-medium">
                <button type="button" className="font-medium hover:text-[var(--omni-text)]" onClick={() => onSort('providerCost')}>
                  Cost {sortField === 'providerCost' && (sortOrder === 'asc' ? '↑' : '↓')}
                </button>
              </th>
              <th className="p-3 text-center font-medium">
                <button type="button" className="font-medium hover:text-[var(--omni-text)]" onClick={() => onSort('success')}>
                  Status {sortField === 'success' && (sortOrder === 'asc' ? '↑' : '↓')}
                </button>
              </th>
              <th className="p-3 text-right font-medium">
                <button type="button" className="font-medium hover:text-[var(--omni-text)]" onClick={() => onSort('latencyMs')}>
                  Latency {sortField === 'latencyMs' && (sortOrder === 'asc' ? '↑' : '↓')}
                </button>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--omni-border)]">
            {records.map((record) => (
              <tr key={record.id} className="transition-colors hover:bg-[var(--omni-surface-2)]/50">
                <td className="p-3 font-mono text-[11px] text-[var(--omni-text-muted)]">{formatDate(record.createdAt)}</td>
                <td className="p-3 font-medium text-[var(--omni-text)]">
                  {record.modelName}
                  <span className="block text-[11px] font-normal text-[var(--omni-text-subtle)]">
                    {USAGE_FEATURES[record.feature as UsageFeature] ?? record.feature}
                  </span>
                </td>
                <td className="p-3 capitalize text-[var(--omni-text-muted)]">{record.providerName}</td>
                <td className="p-3 text-right font-mono tabular-nums text-[var(--omni-text-muted)]">{formatNumber(record.inputTokens ?? '0')}</td>
                <td className="p-3 text-right font-mono tabular-nums text-[var(--omni-text-muted)]">{formatNumber(record.outputTokens ?? '0')}</td>
                <td className="p-3 text-right font-mono font-medium tabular-nums text-[var(--omni-text)]">{formatNumber(record.billableUnits)}</td>
                <td className="p-3 text-right font-mono tabular-nums text-[var(--omni-text-muted)]">
                  {record.providerCost ? formatCurrency(Math.round(parseFloat(record.providerCost) * 100), record.providerCostCurrency ?? 'USD') : '—'}
                </td>
                <td className="p-3 text-center">
                  {record.success ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                      Success
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/25 bg-rose-500/10 px-2 py-0.5 text-[11px] font-medium text-rose-700 dark:text-rose-400">
                      <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                      Failed
                    </span>
                  )}
                </td>
                <td className="p-3 text-right font-mono tabular-nums text-[var(--omni-text-muted)]">
                  {record.latencyMs ? `${record.latencyMs}ms` : '—'}
                </td>
              </tr>
            ))}
            {!records.length && (
              <tr>
                <td colSpan={9} className="px-6 py-12 text-center text-xs text-[var(--omni-text-muted)]">No usage records found</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {pagination.totalPages > 1 && (
        <div className="flex items-center justify-between gap-4">
          <p className="font-mono text-xs text-[var(--omni-text-muted)]">
            Page {pagination.page} of {pagination.totalPages} · {pagination.total} records
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="omni-btn-secondary h-8 px-3 text-xs"
              disabled={pagination.page === 1}
              onClick={() => onPageChange(pagination.page - 1)}
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Previous
            </button>
            <button
              type="button"
              className="omni-btn-secondary h-8 px-3 text-xs"
              disabled={pagination.page === pagination.totalPages}
              onClick={() => onPageChange(pagination.page + 1)}
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function FilterPanel({ filters, onFilterChange, onClear }: {
  filters: {
    dateFrom: string
    dateTo: string
    modelId: string
    providerKey: string
    feature: string
    projectId: string
    success: string
    minTokens: string
    maxTokens: string
  }
  onFilterChange: (key: string, value: string) => void
  onClear: () => void
}) {
  const hasActive = Boolean(
    filters.dateFrom || filters.dateTo || filters.modelId || filters.providerKey || filters.feature || filters.projectId || filters.success || filters.minTokens || filters.maxTokens
  )

  return (
    <details className="group mb-4 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)]/40">
      <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3">
        <div className="flex items-center gap-2">
          <Filter className="h-4 w-4 text-[var(--omni-text-muted)]" aria-hidden="true" />
          <span className="text-xs font-semibold text-[var(--omni-text)]">Filters</span>
          {hasActive && (
            <span className="rounded-full bg-[var(--omni-accent-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--omni-accent)]">
              Active
            </span>
          )}
        </div>
        <ChevronDown className="h-4 w-4 text-[var(--omni-text-subtle)] transition-transform duration-150 group-open:rotate-180" aria-hidden="true" />
      </summary>
      <div className="space-y-3 border-t border-[var(--omni-border)] px-4 py-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="date-from" className="mb-1 block text-[11px] font-medium text-[var(--omni-text-muted)]">From Date</label>
            <input id="date-from" type="date" className="omni-recessed-input h-9 w-full rounded-xl px-3 py-1.5 text-xs" value={filters.dateFrom} onChange={e => onFilterChange('dateFrom', e.target.value)} />
          </div>
          <div>
            <label htmlFor="date-to" className="mb-1 block text-[11px] font-medium text-[var(--omni-text-muted)]">To Date</label>
            <input id="date-to" type="date" className="omni-recessed-input h-9 w-full rounded-xl px-3 py-1.5 text-xs" value={filters.dateTo} onChange={e => onFilterChange('dateTo', e.target.value)} />
          </div>
          <div>
            <label htmlFor="model-filter" className="mb-1 block text-[11px] font-medium text-[var(--omni-text-muted)]">Model</label>
            <input id="model-filter" className="omni-recessed-input h-9 w-full rounded-xl px-3 py-1.5 text-xs" placeholder="Model ID" value={filters.modelId} onChange={e => onFilterChange('modelId', e.target.value)} />
          </div>
          <div>
            <label htmlFor="provider-filter" className="mb-1 block text-[11px] font-medium text-[var(--omni-text-muted)]">Provider</label>
            <input id="provider-filter" className="omni-recessed-input h-9 w-full rounded-xl px-3 py-1.5 text-xs" placeholder="Provider key" value={filters.providerKey} onChange={e => onFilterChange('providerKey', e.target.value)} />
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="feature-filter" className="mb-1 block text-[11px] font-medium text-[var(--omni-text-muted)]">Feature</label>
            <select
              id="feature-filter"
              value={filters.feature}
              onChange={e => onFilterChange('feature', e.target.value)}
              className="omni-recessed-input h-9 w-full rounded-xl px-3 py-1.5 text-xs"
            >
              <option value="">All features</option>
              <option value="other">Chat and other model activity</option>
              <option value="image">Image Studio</option>
              <option value="video">Video generation</option>
            </select>
          </div>
          <div>
            <label htmlFor="project-filter" className="mb-1 block text-[11px] font-medium text-[var(--omni-text-muted)]">Project ID</label>
            <input id="project-filter" className="omni-recessed-input h-9 w-full rounded-xl px-3 py-1.5 text-xs" placeholder="Project ID" value={filters.projectId} onChange={e => onFilterChange('projectId', e.target.value)} />
          </div>
          <div>
            <label htmlFor="success-filter" className="mb-1 block text-[11px] font-medium text-[var(--omni-text-muted)]">Status</label>
            <select
              id="success-filter"
              value={filters.success}
              onChange={e => onFilterChange('success', e.target.value)}
              className="omni-recessed-input h-9 w-full rounded-xl px-3 py-1.5 text-xs"
            >
              <option value="">All</option>
              <option value="true">Success</option>
              <option value="false">Failed</option>
            </select>
          </div>
          <div>
            <label htmlFor="min-tokens" className="mb-1 block text-[11px] font-medium text-[var(--omni-text-muted)]">Min Tokens</label>
            <input id="min-tokens" type="number" className="omni-recessed-input h-9 w-full rounded-xl px-3 py-1.5 text-xs" placeholder="Min" value={filters.minTokens} onChange={e => onFilterChange('minTokens', e.target.value)} />
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="max-tokens" className="mb-1 block text-[11px] font-medium text-[var(--omni-text-muted)]">Max Tokens</label>
            <input id="max-tokens" type="number" className="omni-recessed-input h-9 w-full rounded-xl px-3 py-1.5 text-xs" placeholder="Max" value={filters.maxTokens} onChange={e => onFilterChange('maxTokens', e.target.value)} />
          </div>
          <div className="flex items-end">
            <button type="button" onClick={onClear} className="omni-btn-secondary h-9 w-full text-xs">
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              Clear All Filters
            </button>
          </div>
        </div>
      </div>
    </details>
  )
}

export function UsageDashboard() {
  return <UsageDashboardContent />
}

function UsageDashboardContent() {
  const router = useRouter()
  const searchParams = useSearchParams()

  // Summary state
  const [summary, setSummary] = useState<UsageSummary | null>(null)
  const [summaryLoading, setSummaryLoading] = useState(true)
  const [summaryError, setSummaryError] = useState<string | null>(null)

  // History state
  const [history, setHistory] = useState<UsageRecord[]>([])
  const [historyLoading, setHistoryLoading] = useState(true)
  const [historyError, setHistoryError] = useState<string | null>(null)
  const [pagination, setPagination] = useState({ page: 1, pageSize: 20, total: 0, totalPages: 0 })
  const [sortField, setSortField] = useState('createdAt')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc')

  // Filters
  const [filters, setFilters] = useState({
    dateFrom: searchParams.get('dateFrom') ?? '',
    dateTo: searchParams.get('dateTo') ?? '',
    modelId: searchParams.get('modelId') ?? '',
    providerKey: searchParams.get('providerKey') ?? '',
    feature: searchParams.get('feature') ?? '',
    projectId: searchParams.get('projectId') ?? '',
    success: searchParams.get('success') ?? '',
    minTokens: searchParams.get('minTokens') ?? '',
    maxTokens: searchParams.get('maxTokens') ?? '',
  })

  // Realtime
  const [realtimeConnected, setRealtimeConnected] = useState(false)
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(null)
  const eventSourceRef = useRef<EventSource | null>(null)

  // Fetch summary
  const fetchSummary = useCallback(async () => {
    try {
      setSummaryLoading(true)
      const res = await fetch('/api/usage/summary', { cache: 'no-store' })
      if (!res.ok) throw new Error('Failed to fetch usage summary')
      const data = await res.json()
      setSummary(data)
      setSummaryError(null)
    } catch (err) {
      setSummaryError(err instanceof Error ? err.message : 'Failed to load usage summary')
    } finally {
      setSummaryLoading(false)
    }
  }, [])

  // Fetch history
  const fetchHistory = useCallback(async () => {
    try {
      setHistoryLoading(true)
      const params = new URLSearchParams()
      params.set('page', String(pagination.page))
      params.set('pageSize', String(pagination.pageSize))
      params.set('sort', sortField)
      params.set('order', sortOrder)
      Object.entries(filters).forEach(([key, value]) => {
        if (value) params.set(key, value)
      })
      const res = await fetch(`/api/usage/history?${params.toString()}`, { cache: 'no-store' })
      if (!res.ok) throw new Error('Failed to fetch usage history')
      const data = await res.json()
      setHistory(data.records)
      setPagination(data.pagination)
      setHistoryError(null)
    } catch (err) {
      setHistoryError(err instanceof Error ? err.message : 'Failed to load usage history')
    } finally {
      setHistoryLoading(false)
    }
  }, [pagination.page, pagination.pageSize, sortField, sortOrder, filters])

  const fetchSummaryRef = useRef(fetchSummary)
  const fetchHistoryRef = useRef(fetchHistory)
  useEffect(() => {
    fetchSummaryRef.current = fetchSummary
  }, [fetchSummary])
  useEffect(() => {
    fetchHistoryRef.current = fetchHistory
  }, [fetchHistory])

  // Initialize realtime SSE once — never tear down on pagination/sort/filter changes
  useEffect(() => {
    const es = new EventSource('/api/usage/realtime')
    eventSourceRef.current = es

    es.onopen = () => setRealtimeConnected(true)
    es.onerror = () => setRealtimeConnected(false)

    es.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data) as RealtimeEvent
        if (data.timestamp) setLastUpdatedAt(data.timestamp)
        if (data.type === 'update') {
          void fetchSummaryRef.current()
          void fetchHistoryRef.current()
        }
        if (data.type === 'update' || data.type === 'snapshot') {
          setSummary(prev => prev ? {
            ...prev,
            used: data.used ?? prev.used,
            reserved: data.reserved ?? prev.reserved,
            remaining: data.remaining ?? prev.remaining,
            percentUsed: data.percentUsed ?? prev.percentUsed,
            isOverAllowance: data.isOverAllowance ?? prev.isOverAllowance,
            requestCount: data.requestCount ?? prev.requestCount,
            reservations: {
              ...prev.reservations,
              count: data.reservationCount ?? prev.reservations.count,
              reservedUnits: data.reserved ?? prev.reservations.reservedUnits,
            },
          } : null)
        }
      } catch {
        // Ignore parse errors
      }
    }

    return () => {
      es.close()
      setRealtimeConnected(false)
    }
  }, [])

  // Load initial data
  useEffect(() => {
    void Promise.resolve().then(fetchSummary)
  }, [fetchSummary])

  useEffect(() => {
    void Promise.resolve().then(fetchHistory)
  }, [fetchHistory])

  // Handle filter changes
  const handleFilterChange = (key: string, value: string) => {
    setFilters(prev => ({ ...prev, [key]: value }))
    const params = new URLSearchParams(searchParams.toString())
    if (value) params.set(key, value)
    else params.delete(key)
    params.set('page', '1')
    router.push(`/workspace/usage?${params.toString()}`, { scroll: false })
    setPagination(prev => ({ ...prev, page: 1 }))
  }

  const handleClearFilters = () => {
    setFilters({
      dateFrom: '',
      dateTo: '',
      modelId: '',
      providerKey: '',
      feature: '',
      projectId: '',
      success: '',
      minTokens: '',
      maxTokens: '',
    })
    router.push('/workspace/usage', { scroll: false })
    setPagination(prev => ({ ...prev, page: 1 }))
  }

  const handleSort = (field: string) => {
    if (sortField === field) {
      setSortOrder(prev => prev === 'asc' ? 'desc' : 'asc')
    } else {
      setSortField(field)
      setSortOrder('desc')
    }
  }

  const handlePageChange = (page: number) => {
    const params = new URLSearchParams(searchParams.toString())
    params.set('page', String(page))
    router.push(`/workspace/usage?${params.toString()}`, { scroll: false })
    setPagination(prev => ({ ...prev, page }))
  }

  const handleExport = async () => {
    const params = new URLSearchParams()
    Object.entries(filters).forEach(([key, value]) => {
      if (value) params.set(key, value)
    })
    window.open(`/api/usage/export?${params.toString()}`, '_blank')
  }

  // Determine currency symbol
  const { effectiveQuality } = useMotion()
  const isStaticMotion = effectiveQuality === 'static'
  const currencySymbol = summary?.cost.currency === 'INR' ? '₹' : '$'

  // Chart data for models
  const modelChartData = useMemo(() =>
    (summary?.byModel ?? []).slice(0, 6).map(m => ({
      label: m.modelName,
      value: parseInt(m.billableUnits, 10),
    })),
    [summary?.byModel]
  )
  const maxModelValue = useMemo(() =>
    Math.max(...modelChartData.map(d => d.value), 1),
    [modelChartData]
  )

  // Chart data for providers
  const providerChartData = useMemo(() =>
    (summary?.byProvider ?? []).map(p => ({
      label: p.providerKey,
      value: parseInt(p.billableUnits, 10),
    })),
    [summary?.byProvider]
  )
  const maxProviderValue = useMemo(() =>
    Math.max(...providerChartData.map(d => d.value), 1),
    [providerChartData]
  )


  if (summaryLoading) {
    return (
      <div className="min-h-screen bg-[var(--ds-bg)] text-[var(--ds-text)]">
        <header className="sticky top-0 z-20 flex h-13 items-center justify-between border-b border-[var(--ds-line)] bg-[var(--ds-bg)] px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/workspace"
              className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-[var(--omni-text-muted)] transition-colors hover:bg-[var(--omni-surface-2)] hover:text-[var(--omni-text)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Overview</span>
            </Link>
            <span className="h-4 w-px bg-[var(--omni-border-strong)]" aria-hidden="true" />
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-[var(--omni-section-accent)]" />
              <h1 className="text-sm font-semibold tracking-tight text-[var(--omni-text)]">Usage & Telemetry</h1>
            </div>
          </div>
        </header>
        <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
          <div className="omni-ambient-panel p-6">
            <div className="omni-top-hairline" aria-hidden="true" />
            <div className="omni-skeleton h-5 w-40 rounded" />
            <div className="omni-skeleton mt-4 h-10 w-32 rounded" />
            <div className="omni-skeleton mt-5 h-2.5 w-full rounded-full" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map(i => (
              <div key={i} className="omni-tinted-card p-5">
                <div className="omni-skeleton h-3.5 w-24 rounded" />
                <div className="omni-skeleton mt-3 h-7 w-20 rounded" />
              </div>
            ))}
          </div>
        </div>
      </div>
    )
  }

  if (!summary) {
    return (
      <div className="min-h-screen bg-[var(--ds-bg)] px-4 py-16 text-center text-[var(--ds-text)]">
        <div className="omni-tinted-card mx-auto max-w-md p-8">
          <Info className="mx-auto h-10 w-10 text-[var(--omni-text-subtle)]" aria-hidden="true" />
          <p className="mt-4 text-sm text-[var(--omni-text-muted)]">{summaryError ?? 'Unable to load usage data. Please try again later.'}</p>
          <button type="button" onClick={fetchSummary} className="omni-btn-secondary mt-5 h-9 px-4 text-xs">Retry</button>
        </div>
      </div>
    )
  }

  const usedNum = parseInt(summary.used, 10)
  const allowanceNum = summary.allowance ? parseInt(summary.allowance, 10) : null
  const remainingNum = summary.remaining ? parseInt(summary.remaining, 10) : null

  const remainingPercent = allowanceNum !== null && allowanceNum > 0 && remainingNum !== null
    ? Math.max(0, Math.min(100, remainingNum / allowanceNum * 100))
    : null
  const usedPercent = allowanceNum !== null && allowanceNum > 0 ? usedNum / allowanceNum * 100 : 0
  const creditStatus = summary.isUnlimited ? 'Unlimited allowance' : remainingPercent === null ? 'No credits' :
    remainingPercent <= 15 ? 'Critical balance' : remainingPercent <= 40 ? 'Low balance' : 'Healthy balance'
  const creditColor = summary.isUnlimited || (remainingPercent ?? 0) > 40 ? '#10b981' :
    (remainingPercent ?? 0) > 15 ? '#f59e0b' : '#f43f5e'

  return (
    <div className="min-h-screen bg-[var(--ds-bg)] text-[var(--ds-text)]">
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-20 flex h-13 items-center justify-between gap-3 border-b border-[var(--ds-line)] bg-[var(--ds-bg)] px-4 sm:px-6">
        <div className="flex items-center gap-3">
          <Link
            href="/workspace"
            className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-[var(--omni-text-muted)] transition-colors hover:bg-[var(--omni-surface-2)] hover:text-[var(--omni-text)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Overview</span>
          </Link>
          <span className="h-4 w-px bg-[var(--omni-border-strong)]" aria-hidden="true" />
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-[var(--omni-section-accent)]" />
            <h1 className="text-sm font-semibold tracking-tight text-[var(--omni-text)]">Usage & Telemetry</h1>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-2 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
              realtimeConnected
                ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                : 'border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-400'
            }`}
            title={realtimeConnected
              ? `Connected to live telemetry stream${lastUpdatedAt ? ` · Last event ${new Date(lastUpdatedAt).toLocaleTimeString()}` : ''}`
              : 'Telemetry stream disconnected'}
          >
            <span className="relative flex h-2 w-2 items-center justify-center" aria-hidden="true">
              {realtimeConnected && (
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60 motion-reduce:animate-none" />
              )}
              <span className={`relative inline-flex h-1.5 w-1.5 rounded-full ${realtimeConnected ? 'bg-emerald-500' : 'bg-amber-500'}`} />
            </span>
            {realtimeConnected ? 'Live' : 'Not Live'}
          </span>
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        {/* Monthly Credits Hero — Ambient Sapphire KPI Panel */}
        <section
          className="omni-ambient-panel relative overflow-hidden p-6 sm:p-7"
          data-motion-id="MOTION-000403"
          data-motion-tier="S+"
        >
          <div className="pointer-events-none absolute inset-0 opacity-20 dark:opacity-30" aria-hidden="true">
            <ProceduralMotionSurface
              recipe="quantum-interference"
              className="h-full w-full"
              intensity={0.62}
            />
          </div>
          <div className="omni-top-hairline" aria-hidden="true" />
          <div
            className="relative z-10 flex flex-wrap items-start justify-between gap-4"
            data-motion-id="MOTION-000404"
            data-motion-tier="S"
          >
            <div>
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--omni-text-subtle)]">
                Billing Period · {new Date(summary.period.start).toLocaleDateString(undefined, { timeZone: 'UTC' })} – {new Date(summary.period.end).toLocaleDateString(undefined, { timeZone: 'UTC' })} UTC
              </p>
              <div className="mt-2 flex items-center gap-3">
                {remainingPercent !== null && (
                  <LiveProgressRing
                    value={remainingPercent}
                    max={100}
                    size={42}
                    strokeWidth={3.5}
                  />
                )}
                <span
                  className={`text-3xl font-semibold tracking-tight text-[var(--omni-text)] sm:text-4xl ${
                    summary.isUnlimited || remainingPercent === null
                      ? 'font-sans'
                      : 'font-mono tabular-nums'
                  }`}
                >
                  {summary.isUnlimited ? (
                    'Unlimited'
                  ) : remainingPercent === null ? (
                    'No allowance'
                  ) : (
                    <AnimatedNumber value={remainingPercent} decimals={1} suffix="%" />
                  )}
                </span>
                <span className="text-xs font-medium text-[var(--omni-text-muted)]">
                  {summary.isUnlimited
                    ? 'No monthly credit cap'
                    : remainingPercent === null
                      ? 'No monthly credits available'
                      : `available · ${usedPercent.toFixed(1)}% used · ${formatNumber(summary.reserved)} reserved`}
                </span>
              </div>
            </div>
            <span
              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium ${
                summary.isUnlimited || (remainingPercent ?? 0) > 40
                  ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                  : (remainingPercent ?? 0) > 15
                    ? 'border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-400'
                    : 'border-rose-500/25 bg-rose-500/10 text-rose-700 dark:text-rose-400'
              }`}
            >
              <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: creditColor }} />
              {creditStatus}
            </span>
          </div>

          {remainingPercent !== null && (
            <div
              data-motion-id="MOTION-000194"
              className="mt-5 h-2.5 overflow-hidden rounded-full bg-[var(--omni-surface-2)] ring-1 ring-inset ring-[var(--omni-border)]"
              role="progressbar"
              aria-label="Monthly credits available"
              aria-valuenow={Math.round(remainingPercent)}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className={`relative h-full overflow-hidden rounded-full ${
                  isStaticMotion ? '' : 'transition-[width,background-color] duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]'
                }`}
                style={{
                  width: `${remainingPercent}%`,
                  backgroundColor: creditColor,
                }}
              >
                {!isStaticMotion && remainingPercent > 0 && (
                  <span
                    aria-hidden="true"
                    className="omni-progress-silk pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/35 to-transparent"
                  />
                )}
              </div>
            </div>
          )}

          {summary.isOverAllowance && (
            <p className="mt-4 flex items-center gap-2 rounded-xl border border-rose-500/25 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-500">
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              Monthly credit allowance exceeded. Some features may be limited.
            </p>
          )}
        </section>

        {/* Primary KPI Grid — 4 cohesive cards with subtext */}
        <div data-motion-id="MOTION-000193" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Allowance"
            value={summary.isUnlimited ? 'Unlimited' : formatNumber(summary.allowance ?? '0')}
            subtext={`Reserved: ${formatNumber(summary.reserved)}`}
            icon={Cpu}
            className={isStaticMotion ? '' : 'omni-card-stagger'}
            style={isStaticMotion ? undefined : { animationDelay: '0ms' }}
          />
          <StatCard
            label="Used This Period"
            value={formatNumber(summary.used)}
            subtext={summary.isUnlimited ? 'Metered units' : `${usedPercent.toFixed(1)}% of cap`}
            icon={Sparkles}
            trend={summary.isOverAllowance ? { value: 'Over allowance', positive: false } : undefined}
            className={isStaticMotion ? '' : 'omni-card-stagger'}
            style={isStaticMotion ? undefined : { animationDelay: '45ms' }}
          />
          <StatCard
            label="Remaining"
            value={summary.isUnlimited ? 'Unlimited' : (remainingNum !== null ? formatNumber(remainingNum) : '—')}
            subtext={`${summary.requestCount.toLocaleString()} total requests`}
            icon={CheckCircle2}
            trend={remainingNum !== null && remainingNum < 0 ? { value: `${formatNumber(Math.abs(remainingNum))} over`, positive: false } : undefined}
            className={isStaticMotion ? '' : 'omni-card-stagger'}
            style={isStaticMotion ? undefined : { animationDelay: '90ms' }}
          />
          <StatCard
            label="Estimated Cost"
            value={summary.cost.amount !== null ? formatCurrency(summary.cost.amount, summary.cost.currency) : '—'}
            subtext={`Currency: ${summary.cost.currency}`}
            icon={DollarSign}
            className={isStaticMotion ? '' : 'omni-card-stagger'}
            style={isStaticMotion ? undefined : { animationDelay: '135ms' }}
          />
        </div>

        {/* Compact Token Telemetry Bar */}
        <div className="omni-tinted-card grid divide-y divide-[var(--omni-border)] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          <div className="px-5 py-3.5">
            <p className="text-[11px] font-medium text-[var(--omni-text-subtle)]">Input Tokens</p>
            <p className="mt-1 font-mono text-base font-semibold tabular-nums text-[var(--omni-text)]">{formatNumber(summary.tokens.input)}</p>
          </div>
          <div className="px-5 py-3.5">
            <p className="text-[11px] font-medium text-[var(--omni-text-subtle)]">Output Tokens</p>
            <p className="mt-1 font-mono text-base font-semibold tabular-nums text-[var(--omni-text)]">{formatNumber(summary.tokens.output)}</p>
          </div>
          <div className="px-5 py-3.5">
            <p className="text-[11px] font-medium text-[var(--omni-text-subtle)]">Cached Input</p>
            <p className="mt-1 font-mono text-base font-semibold tabular-nums text-[var(--omni-text)]">{formatNumber(summary.tokens.cachedInput)}</p>
          </div>
          <div className="px-5 py-3.5">
            <p className="text-[11px] font-medium text-[var(--omni-text-subtle)]">Reasoning Tokens</p>
            <p className="mt-1 font-mono text-base font-semibold tabular-nums text-[var(--omni-text)]">{formatNumber(summary.tokens.reasoning)}</p>
          </div>
        </div>

        {/* Charts & Breakdowns */}
        <div className="grid gap-4 lg:grid-cols-2">
          <section className="omni-tinted-card p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[var(--omni-text)]">By Model</h2>
              <span className="omni-badge font-mono text-[11px]">{summary.byModel.length} models</span>
            </div>
            <div className="mb-5 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)]/30 p-3">
              <SimpleBarChart data={modelChartData} maxValue={maxModelValue} color="var(--omni-section-accent)" />
            </div>
            <ModelBreakdownTable data={summary.byModel} />
          </section>

          <section className="omni-tinted-card p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[var(--omni-text)]">By Provider</h2>
              <span className="omni-badge font-mono text-[11px]">{summary.byProvider.length} providers</span>
            </div>
            <div className="mb-5 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)]/30 p-3">
              <SimpleBarChart data={providerChartData} maxValue={maxProviderValue} color="#f59e0b" />
            </div>
            <ProviderBreakdownTable data={summary.byProvider} />
          </section>
        </div>

        {/* Feature Breakdown */}
        {summary.byFeature.length > 0 && (
          <section className="omni-tinted-card p-5">
            <h2 className="mb-4 text-sm font-semibold text-[var(--omni-text)]">By Feature</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-xs" role="table">
                <thead>
                  <tr className="border-b border-[var(--omni-border)] text-left text-[var(--omni-text-subtle)]">
                    <th className="pb-2.5 font-medium">Feature</th>
                    <th className="pb-2.5 text-right font-medium">Requests</th>
                    <th className="pb-2.5 text-right font-medium">Total Units</th>
                    <th className="pb-2.5 text-right font-medium">Est. Cost</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--omni-border)]">
                  {summary.byFeature.map((f) => (
                    <tr key={`${f.feature}`} className="transition-colors hover:bg-[var(--omni-section-accent-soft)]/35">
                      <td className="py-2.5 font-medium capitalize text-[var(--omni-text)]">{f.label}</td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-[var(--omni-text-muted)]">{f.requestCount}</td>
                      <td className="py-2.5 text-right font-mono font-medium tabular-nums text-[var(--omni-text)]">{formatNumber(f.billableUnits)}</td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-[var(--omni-text-muted)]">
                        {f.providerCost ? formatCurrency(Math.round(parseFloat(f.providerCost) * 100), 'USD') : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Reservations */}
        {summary.reservations.count > 0 && (
          <section className="omni-tinted-card flex flex-wrap items-center justify-between gap-3 px-5 py-4">
            <div className="flex items-center gap-2.5">
              <RefreshCw className="h-4 w-4 text-[var(--omni-section-accent)]" />
              <h2 className="text-sm font-semibold text-[var(--omni-text)]">Active Reservations</h2>
            </div>
            <div className="flex items-center gap-4 font-mono text-xs text-[var(--omni-text-muted)]">
              <span>{summary.reservations.count} pending</span>
              <span>{formatNumber(summary.reservations.reservedUnits)} units reserved</span>
            </div>
          </section>
        )}

        {/* History Section */}
        <section className="omni-tinted-card p-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-[var(--omni-text-subtle)]" />
              <h2 className="text-sm font-semibold text-[var(--omni-text)]">Usage History</h2>
            </div>
            <button type="button" onClick={handleExport} className="omni-btn-secondary h-8 px-3 text-xs">
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export CSV
            </button>
          </div>

          <FilterPanel
            filters={filters}
            onFilterChange={handleFilterChange}
            onClear={handleClearFilters}
          />

          {historyLoading ? (
            <div className="space-y-3">
              {[1, 2, 3, 4, 5].map(i => (
                <div key={i} className="omni-skeleton h-10 rounded-lg" />
              ))}
            </div>
          ) : historyError ? (
            <div className="py-8 text-center text-xs text-rose-500">
              <AlertTriangle className="mx-auto mb-2 h-7 w-7" aria-hidden="true" />
              <p>{historyError}</p>
              <button type="button" onClick={fetchHistory} className="omni-btn-secondary mt-3 h-8 px-3 text-xs">Retry</button>
            </div>
          ) : (
            <HistoryTable
              records={history}
              pagination={pagination}
              onPageChange={handlePageChange}
              onPageSizeChange={size => setPagination(prev => ({ ...prev, page: 1, pageSize: size }))}
              onSort={handleSort}
              sortField={sortField}
              sortOrder={sortOrder}
            />
          )}
        </section>
        <CommandCenterCard />
      </div>
    </div>
  )
}