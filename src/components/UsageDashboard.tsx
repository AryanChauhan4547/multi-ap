'use client'

import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { USAGE_FEATURES, type UsageFeature } from '@/lib/usage-features'
import {
  ArrowDownTrayIcon,
  MagnifyingGlassIcon,
  FunnelIcon,
  XMarkIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CurrencyRupeeIcon,
  CurrencyDollarIcon,
  ClockIcon,
  CpuChipIcon,
  ArrowPathIcon,
  ExclamationTriangleIcon,
  CheckCircleIcon,
  InformationCircleIcon,
  SparklesIcon,
} from '@heroicons/react/24/outline'
import { Button } from './ui/button'
import { Input } from './ui/input'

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

function StatCard({ label, value, icon: IconComponent, trend, className = '' }: {
  label: string
  value: string | number
  icon: React.ComponentType<{ className?: string }>
  trend?: { value: string; positive: boolean }
  className?: string
}) {
  return (
    <div className={`rounded-xl border border-[var(--border)] bg-[var(--sidebar)] p-5 ${className}`}>
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-[var(--text-secondary)]">{label}</p>
          <p className="mt-1 text-2xl font-semibold text-[var(--text-primary)]">{value}</p>
          {trend && (
            <p className={`mt-1 text-xs font-medium ${trend.positive ? 'text-[var(--success)]' : 'text-[var(--error)]'}`}>
              {trend.value}
            </p>
          )}
        </div>
        <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-[var(--primary)]/10 text-[var(--primary)]">
          <IconComponent className="h-6 w-6" aria-hidden="true" />
        </div>
      </div>
    </div>
  )
}

function ModelBreakdownTable({ data }: { data: UsageSummary['byModel'] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm" role="table">
        <thead>
          <tr className="border-b border-[var(--border)] text-left text-[var(--text-secondary)]">
            <th className="pb-2 font-medium">Model</th>
            <th className="pb-2 font-medium text-right">Requests</th>
            <th className="pb-2 font-medium text-right">Input Tokens</th>
            <th className="pb-2 font-medium text-right">Output Tokens</th>
            <th className="pb-2 font-medium text-right">Total Units</th>
            <th className="pb-2 font-medium text-right">Est. Cost</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border)]">
          {data.map((row, i) => (
            <tr key={`${row.modelId}-${i}`} className="hover:bg-[var(--sidebar)] transition-colors">
              <td className="py-3 font-medium text-[var(--text-primary)]">{row.modelName}</td>
              <td className="py-3 text-right text-[var(--text-secondary)]">{row.requestCount}</td>
              <td className="py-3 text-right text-[var(--text-secondary)]">{formatNumber(row.inputTokens)}</td>
              <td className="py-3 text-right text-[var(--text-secondary)]">{formatNumber(row.outputTokens)}</td>
              <td className="py-3 text-right font-medium text-[var(--text-primary)]">{formatNumber(row.billableUnits)}</td>
              <td className="py-3 text-right text-[var(--text-secondary)]">
                {row.providerCost ? formatCurrency(Math.round(parseFloat(row.providerCost) * 100), 'USD') : '—'}
              </td>
            </tr>
          ))}
          {!data.length && (
            <tr>
              <td colSpan={6} className="py-8 text-center text-[var(--text-secondary)]">No usage data for this period</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  )
}

function ProviderBreakdownTable({ data }: { data: UsageSummary['byProvider'] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm" role="table">
        <thead>
          <tr className="border-b border-[var(--border)] text-left text-[var(--text-secondary)]">
            <th className="pb-2 font-medium">Provider</th>
            <th className="pb-2 font-medium text-right">Requests</th>
            <th className="pb-2 font-medium text-right">Input Tokens</th>
            <th className="pb-2 font-medium text-right">Output Tokens</th>
            <th className="pb-2 font-medium text-right">Total Units</th>
            <th className="pb-2 font-medium text-right">Est. Cost</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border)]">
          {data.map((row, i) => (
            <tr key={`${row.providerKey}-${i}`} className="hover:bg-[var(--sidebar)] transition-colors">
              <td className="py-3 font-medium text-[var(--text-primary)] capitalize">{row.providerKey}</td>
              <td className="py-3 text-right text-[var(--text-secondary)]">{row.requestCount}</td>
              <td className="py-3 text-right text-[var(--text-secondary)]">{formatNumber(row.inputTokens)}</td>
              <td className="py-3 text-right text-[var(--text-secondary)]">{formatNumber(row.outputTokens)}</td>
              <td className="py-3 text-right font-medium text-[var(--text-primary)]">{formatNumber(row.billableUnits)}</td>
              <td className="py-3 text-right text-[var(--text-secondary)]">
                {row.providerCost ? formatCurrency(Math.round(parseFloat(row.providerCost) * 100), 'USD') : '—'}
              </td>
            </tr>
          ))}
          {!data.length && (
            <tr>
              <td colSpan={6} className="py-8 text-center text-[var(--text-secondary)]">No usage data for this period</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  )
}

function SimpleBarChart({ data, maxValue, height = 120, labelKey = 'label', valueKey = 'value', color = 'var(--primary)' }: {
  data: Array<Record<string, unknown>>
  maxValue: number
  height?: number
  labelKey?: string
  valueKey?: string
  color?: string
}) {
  if (!data.length || maxValue === 0) {
    return <div className="h-[120px] flex items-center justify-center text-[var(--text-secondary)]">No data</div>
  }

  return (
    <div className="flex items-end justify-center gap-2 h-[120px]" style={{ height }} role="img" aria-label="Usage chart">
      {data.slice(0, 8).map((item, i) => {
        const value = Number(item[valueKey] ?? 0)
        const barHeight = maxValue > 0 ? (value / maxValue) * 100 : 0
        return (
          <div key={i} className="flex flex-col items-center gap-1 flex-1 min-w-0" title={`${item[labelKey]}: ${formatNumber(value)}`}>
            <div
              className="w-full rounded-t transition-all duration-300"
              style={{
                height: `${barHeight}%`,
                backgroundColor: color,
              }}
            />
            <span className="text-[10px] text-[var(--text-tertiary)] truncate w-full text-center" style={{ maxWidth: '60px' }}>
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
  onExport,
}: {
  records: UsageRecord[]
  pagination: HistoryResponse['pagination']
  onPageChange: (page: number) => void
  onPageSizeChange: (size: number) => void
  onSort: (field: string) => void
  sortField: string
  sortOrder: 'asc' | 'desc'
  onExport: () => void
}) {
  const sortableFields = ['createdAt', 'billableUnits', 'inputTokens', 'outputTokens', 'providerCost', 'latencyMs', 'modelName', 'providerName', 'success']

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-2">
          <label htmlFor="page-size" className="text-sm text-[var(--text-secondary)]">Rows per page:</label>
          <select
            id="page-size"
            value={pagination.pageSize}
            onChange={e => onPageSizeChange(Number(e.target.value))}
            className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-1.5 text-sm text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
          >
            <option value={10}>10</option>
            <option value={20}>20</option>
            <option value={50}>50</option>
            <option value={100}>100</option>
          </select>
        </div>
        <Button variant="outline" size="sm" onClick={onExport} className="flex items-center gap-2">
          <ArrowDownTrayIcon className="h-4 w-4" aria-hidden="true" />
          Export CSV
        </Button>
      </div>

      <div className="overflow-x-auto rounded-lg border border-[var(--border)]">
        <table className="w-full text-sm" role="table">
          <thead className="bg-[var(--sidebar)]">
            <tr className="border-b border-[var(--border)] text-left text-[var(--text-secondary)]">
              <th className="p-3 font-medium">
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-auto p-0 text-left"
                  onClick={() => onSort('createdAt')}
                >
                  Date & Time {sortField === 'createdAt' && (sortOrder === 'asc' ? '↑' : '↓')}
                </Button>
              </th>
              <th className="p-3 font-medium">
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-auto p-0 text-left"
                  onClick={() => onSort('modelName')}
                >
                  Model {sortField === 'modelName' && (sortOrder === 'asc' ? '↑' : '↓')}
                </Button>
              </th>
              <th className="p-3 font-medium">
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-auto p-0 text-left"
                  onClick={() => onSort('providerName')}
                >
                  Provider {sortField === 'providerName' && (sortOrder === 'asc' ? '↑' : '↓')}
                </Button>
              </th>
              <th className="p-3 font-medium text-right">
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-auto p-0"
                  onClick={() => onSort('inputTokens')}
                >
                  Input {sortField === 'inputTokens' && (sortOrder === 'asc' ? '↑' : '↓')}
                </Button>
              </th>
              <th className="p-3 font-medium text-right">
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-auto p-0"
                  onClick={() => onSort('outputTokens')}
                >
                  Output {sortField === 'outputTokens' && (sortOrder === 'asc' ? '↑' : '↓')}
                </Button>
              </th>
              <th className="p-3 font-medium text-right">
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-auto p-0"
                  onClick={() => onSort('billableUnits')}
                >
                  Total Units {sortField === 'billableUnits' && (sortOrder === 'asc' ? '↑' : '↓')}
                </Button>
              </th>
              <th className="p-3 font-medium text-right">
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-auto p-0"
                  onClick={() => onSort('providerCost')}
                >
                  Cost {sortField === 'providerCost' && (sortOrder === 'asc' ? '↑' : '↓')}
                </Button>
              </th>
              <th className="p-3 font-medium text-center">
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-auto p-0"
                  onClick={() => onSort('success')}
                >
                  Status {sortField === 'success' && (sortOrder === 'asc' ? '↑' : '↓')}
                </Button>
              </th>
              <th className="p-3 font-medium text-right">
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-auto p-0"
                  onClick={() => onSort('latencyMs')}
                >
                  Latency {sortField === 'latencyMs' && (sortOrder === 'asc' ? '↑' : '↓')}
                </Button>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)]">
            {records.map((record) => (
              <tr key={record.id} className="hover:bg-[var(--sidebar)] transition-colors">
                <td className="p-3 text-[var(--text-primary)]">{formatDate(record.createdAt)}</td>
                <td className="p-3 text-[var(--text-primary)]">{record.modelName}<span className="block text-xs text-[var(--text-secondary)]">{USAGE_FEATURES[record.feature as UsageFeature] ?? record.feature}</span></td>
                <td className="p-3 text-[var(--text-secondary)] capitalize">{record.providerName}</td>
                <td className="p-3 text-right text-[var(--text-secondary)]">{formatNumber(record.inputTokens ?? '0')}</td>
                <td className="p-3 text-right text-[var(--text-secondary)]">{formatNumber(record.outputTokens ?? '0')}</td>
                <td className="p-3 text-right font-medium text-[var(--text-primary)]">{formatNumber(record.billableUnits)}</td>
                <td className="p-3 text-right text-[var(--text-secondary)]">
                  {record.providerCost ? formatCurrency(Math.round(parseFloat(record.providerCost) * 100), record.providerCostCurrency ?? 'USD') : '—'}
                </td>
                <td className="p-3 text-center">
                  {record.success ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--success)]/10 px-2 py-0.5 text-xs font-medium text-[var(--success)]">
                      <CheckCircleIcon className="h-3 w-3" aria-hidden="true" />
                      Success
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--error)]/10 px-2 py-0.5 text-xs font-medium text-[var(--error)]">
                      <ExclamationTriangleIcon className="h-3 w-3" aria-hidden="true" />
                      Failed
                    </span>
                  )}
                </td>
                <td className="p-3 text-right text-[var(--text-secondary)]">
                  {record.latencyMs ? `${record.latencyMs}ms` : '—'}
                </td>
              </tr>
            ))}
            {!records.length && (
              <tr>
                <td colSpan={9} className="px-6 py-12 text-center text-[var(--text-secondary)]">No usage records found</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {pagination.totalPages > 1 && (
        <div className="flex items-center justify-between gap-4">
          <p className="text-sm text-[var(--text-secondary)]">
            Page {pagination.page} of {pagination.totalPages} · {pagination.total} total records
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={pagination.page === 1}
              onClick={() => onPageChange(pagination.page - 1)}
            >
              <ChevronLeftIcon className="h-4 w-4" aria-hidden="true" />
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={pagination.page === pagination.totalPages}
              onClick={() => onPageChange(pagination.page + 1)}
            >
              Next
              <ChevronRightIcon className="h-4 w-4" aria-hidden="true" />
            </Button>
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
  const [expanded, setExpanded] = useState(false)

  return (
    <details className={`rounded-xl border border-[var(--border)] bg-[var(--sidebar)] ${expanded ? 'open' : ''}`}>
      <summary className="flex items-center justify-between p-4 cursor-pointer list-none">
        <div className="flex items-center gap-2">
          <FunnelIcon className="h-5 w-5 text-[var(--text-secondary)]" aria-hidden="true" />
          <span className="font-medium text-[var(--text-primary)]">Filters</span>
          {(filters.dateFrom || filters.dateTo || filters.modelId || filters.providerKey || filters.feature || filters.projectId || filters.success || filters.minTokens || filters.maxTokens) && (
            <span className="rounded-full bg-[var(--primary)]/10 px-2 py-0.5 text-xs font-medium text-[var(--primary)]">
              Active
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <ArrowPathIcon className={`h-5 w-5 text-[var(--text-secondary)] transition-transform ${expanded ? 'rotate-180' : ''}`} aria-hidden="true" />
        </div>
      </summary>
      <div className="px-4 pb-4 space-y-4 animate-slide-down">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="date-from" className="block text-xs font-medium text-[var(--text-secondary)] mb-1">From Date</label>
            <Input id="date-from" type="date" value={filters.dateFrom} onChange={e => onFilterChange('dateFrom', e.target.value)} />
          </div>
          <div>
            <label htmlFor="date-to" className="block text-xs font-medium text-[var(--text-secondary)] mb-1">To Date</label>
            <Input id="date-to" type="date" value={filters.dateTo} onChange={e => onFilterChange('dateTo', e.target.value)} />
          </div>
          <div>
            <label htmlFor="model-filter" className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Model</label>
            <Input id="model-filter" placeholder="Model ID" value={filters.modelId} onChange={e => onFilterChange('modelId', e.target.value)} />
          </div>
          <div>
            <label htmlFor="provider-filter" className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Provider</label>
            <Input id="provider-filter" placeholder="Provider key" value={filters.providerKey} onChange={e => onFilterChange('providerKey', e.target.value)} />
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="feature-filter" className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Feature</label>
            <select
              id="feature-filter"
              value={filters.feature}
              onChange={e => onFilterChange('feature', e.target.value)}
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
            >
              <option value="">All features</option>
              <option value="other">Chat and other model activity</option>
              <option value="image">Image Studio</option>
              <option value="video">Video Studio</option>
            </select>
          </div>
          <div>
            <label htmlFor="project-filter" className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Project ID</label>
            <Input id="project-filter" placeholder="Project ID" value={filters.projectId} onChange={e => onFilterChange('projectId', e.target.value)} />
          </div>
          <div>
            <label htmlFor="success-filter" className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Status</label>
            <select
              id="success-filter"
              value={filters.success}
              onChange={e => onFilterChange('success', e.target.value)}
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
            >
              <option value="">All</option>
              <option value="true">Success</option>
              <option value="false">Failed</option>
            </select>
          </div>
          <div>
            <label htmlFor="min-tokens" className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Min Tokens</label>
            <Input id="min-tokens" type="number" placeholder="Min" value={filters.minTokens} onChange={e => onFilterChange('minTokens', e.target.value)} />
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="max-tokens" className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Max Tokens</label>
            <Input id="max-tokens" type="number" placeholder="Max" value={filters.maxTokens} onChange={e => onFilterChange('maxTokens', e.target.value)} />
          </div>
          <div className="flex items-end">
            <Button variant="outline" size="sm" onClick={onClear} className="w-full">
              <XMarkIcon className="mr-2 h-4 w-4" aria-hidden="true" />
              Clear All Filters
            </Button>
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
  const [realtimeData, setRealtimeData] = useState<RealtimeEvent | null>(null)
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

  // Initialize realtime
  useEffect(() => {
    const es = new EventSource('/api/usage/realtime')
    eventSourceRef.current = es

    es.onopen = () => setRealtimeConnected(true)
    es.onerror = () => setRealtimeConnected(false)

    es.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data) as RealtimeEvent
        setRealtimeData(data)
        if (data.type === 'update') {
          void fetchSummary()
          void fetchHistory()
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
  }, [fetchHistory, fetchSummary])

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
      <div className="space-y-6 animate-pulse">
        <div className="grid gap-4 sm:grid-cols-4">
          {[1, 2, 3, 4].map(i => (
            <div key={i} className="rounded-xl border border-[var(--border)] bg-[var(--sidebar)] p-5">
              <div className="h-4 w-3/4 bg-[var(--border)] rounded animate-pulse" />
              <div className="mt-4 h-8 w-1/2 bg-[var(--border)] rounded animate-pulse" />
            </div>
          ))}
        </div>
        <div className="rounded-xl border border-[var(--border)] bg-[var(--sidebar)] p-5">
          <div className="h-6 w-1/4 bg-[var(--border)] rounded animate-pulse" />
          <div className="mt-4 h-64 bg-[var(--border)] rounded animate-pulse" />
        </div>
      </div>
    )
  }

  if (!summary) {
    return (
      <div className="text-center py-12">
        <InformationCircleIcon className="mx-auto h-12 w-12 text-[var(--text-tertiary)]" aria-hidden="true" />
        <p className="mt-4 text-[var(--text-secondary)]">{summaryError ?? 'Unable to load usage data. Please try again later.'}</p>
        <Button variant="outline" onClick={fetchSummary} className="mt-4">Retry</Button>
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
  const creditColor = summary.isUnlimited || (remainingPercent ?? 0) > 40 ? '#6ee7b7' :
    (remainingPercent ?? 0) > 15 ? '#fde047' : '#fda4af'


  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[var(--text-primary)]">Usage Dashboard</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Monitor your credit consumption, model usage, and costs in real time.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${realtimeConnected ? 'bg-[var(--success)]/10 text-[var(--success)]' : 'bg-[var(--error)]/10 text-[var(--error)]'}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${realtimeConnected ? 'bg-[var(--success)]' : 'bg-[var(--error)]'}`} aria-hidden="true" />
            {realtimeConnected ? 'Live' : 'Disconnected'}
          </span>
        </div>
      </div>

      <section className="relative overflow-hidden rounded-2xl bg-slate-950 p-6 text-white shadow-lg sm:p-8">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-br from-indigo-500/30 via-slate-950/0 to-emerald-400/10" />
        <div className="relative">
          <div className="flex flex-wrap items-start justify-between gap-5">
            <div>
              <h2 className="text-lg font-semibold">Monthly credits</h2>
              <p className="mt-1 text-sm text-slate-300">
                {new Date(summary.period.start).toLocaleDateString(undefined, { timeZone: 'UTC' })} – {new Date(summary.period.end).toLocaleDateString(undefined, { timeZone: 'UTC' })} · UTC
              </p>
            </div>
            <span className="rounded-full bg-white/10 px-3 py-1 text-sm font-medium text-slate-100">{creditStatus}</span>
          </div>
          <div className="mt-5 text-4xl font-bold tracking-tight tabular-nums" style={{ color: creditColor }}>
            {summary.isUnlimited ? 'Unlimited' : remainingPercent === null ? 'No allowance' : `${remainingPercent.toFixed(1)}%`}
          </div>
          <p className="mt-1 text-sm text-slate-300">
            {summary.isUnlimited ? 'This account has no monthly credit cap.' : remainingPercent === null ? 'This plan has no monthly credits available.' : `Credits available · ${usedPercent.toFixed(1)}% used · ${formatNumber(summary.reserved)} reserved`}
          </p>
          {remainingPercent !== null && (
            <div className="mt-5 h-3 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-label="Monthly credits available" aria-valuenow={Math.round(remainingPercent)} aria-valuemin={0} aria-valuemax={100}>
              <div className="h-full rounded-full transition-all duration-500" style={{ width: `${remainingPercent}%`, backgroundColor: creditColor }} />
            </div>
          )}
          {summary.isOverAllowance && (
            <p className="mt-4 flex items-center gap-2 text-sm text-rose-300">
              <ExclamationTriangleIcon className="h-5 w-5 shrink-0" aria-hidden="true" />
              Monthly credit allowance exceeded. Some features may be limited.
            </p>
          )}
        </div>
      </section>

      {/* Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Allowance"
          value={summary.isUnlimited ? 'Unlimited' : formatNumber(summary.allowance ?? '0')}
          icon={CpuChipIcon}
        />
        <StatCard
          label="Used This Period"
          value={formatNumber(summary.used)}
          icon={SparklesIcon}
          trend={summary.isOverAllowance ? { value: 'Over allowance', positive: false } : undefined}
        />
        <StatCard
          label="Reserved"
          value={formatNumber(summary.reserved)}
          icon={ArrowPathIcon}
        />
        <StatCard
          label="Remaining"
          value={summary.isUnlimited ? 'Unlimited' : (remainingNum !== null ? formatNumber(remainingNum) : '—')}
          icon={CheckCircleIcon}
          trend={remainingNum !== null && remainingNum < 0 ? { value: `${formatNumber(Math.abs(remainingNum))} over`, positive: false } : undefined}
        />
      </div>

      {/* Token & Cost Breakdown */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Input Tokens"
          value={formatNumber(summary.tokens.input)}
          icon={SparklesIcon}
        />
        <StatCard
          label="Output Tokens"
          value={formatNumber(summary.tokens.output)}
          icon={SparklesIcon}
        />
        <StatCard
          label="Cached Input"
          value={formatNumber(summary.tokens.cachedInput)}
          icon={SparklesIcon}
        />
        <StatCard
          label="Reasoning Tokens"
          value={formatNumber(summary.tokens.reasoning)}
          icon={SparklesIcon}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <StatCard
          label="Estimated Cost"
          value={summary.cost.amount !== null ? formatCurrency(summary.cost.amount, summary.cost.currency) : '—'}
          icon={summary.cost.currency === 'INR' ? CurrencyRupeeIcon : CurrencyDollarIcon}
        />
        <StatCard
          label="Total Requests"
          value={formatNumber(summary.requestCount)}
          icon={ClockIcon}
        />
      </div>

      {/* Charts & Breakdowns */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* By Model */}
        <section className="rounded-xl border border-[var(--border)] bg-[var(--sidebar)] p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-[var(--text-primary)]">By Model</h2>
            <span className="text-xs text-[var(--text-secondary)]">{summary.byModel.length} models</span>
          </div>
          <div className="h-32 mb-4">
            <SimpleBarChart data={modelChartData} maxValue={maxModelValue} color="var(--primary)" />
          </div>
          <ModelBreakdownTable data={summary.byModel} />
        </section>

        {/* By Provider */}
        <section className="rounded-xl border border-[var(--border)] bg-[var(--sidebar)] p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-[var(--text-primary)]">By Provider</h2>
            <span className="text-xs text-[var(--text-secondary)]">{summary.byProvider.length} providers</span>
          </div>
          <div className="h-32 mb-4">
            <SimpleBarChart data={providerChartData} maxValue={maxProviderValue} color="var(--warning)" />
          </div>
          <ProviderBreakdownTable data={summary.byProvider} />
        </section>
      </div>

      {/* Feature Breakdown */}
      {summary.byFeature.length > 0 && (
        <section className="rounded-xl border border-[var(--border)] bg-[var(--sidebar)] p-5">
          <h2 className="font-semibold text-[var(--text-primary)] mb-4">By Feature</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm" role="table">
              <thead>
                <tr className="border-b border-[var(--border)] text-left text-[var(--text-secondary)]">
                  <th className="pb-2 font-medium">Feature</th>
                  <th className="pb-2 font-medium text-right">Requests</th>
                  <th className="pb-2 font-medium text-right">Total Units</th>
                  <th className="pb-2 font-medium text-right">Est. Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {summary.byFeature.map((f) => (
                  <tr key={`${f.feature}`} className="hover:bg-[var(--background)] transition-colors">
                    <td className="py-3 font-medium text-[var(--text-primary)] capitalize">{f.label}</td>
                    <td className="py-3 text-right text-[var(--text-secondary)]">{f.requestCount}</td>
                    <td className="py-3 text-right font-medium text-[var(--text-primary)]">{formatNumber(f.billableUnits)}</td>
                    <td className="py-3 text-right text-[var(--text-secondary)]">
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
        <section className="rounded-xl border border-[var(--border)] bg-[var(--sidebar)] p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-[var(--text-primary)]">Active Reservations</h2>
            <div className="flex items-center gap-4 text-sm text-[var(--text-secondary)]">
              <span>{summary.reservations.count} pending</span>
              <span>{formatNumber(summary.reservations.reservedUnits)} units reserved</span>
            </div>
          </div>
        </section>
      )}

      {/* History Section */}
      <section className="rounded-xl border border-[var(--border)] bg-[var(--sidebar)] p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold text-[var(--text-primary)]">Usage History</h2>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={handleExport} className="flex items-center gap-2">
              <ArrowDownTrayIcon className="h-4 w-4" aria-hidden="true" />
              Export CSV
            </Button>
          </div>
        </div>

        <FilterPanel
          filters={filters}
          onFilterChange={handleFilterChange}
          onClear={handleClearFilters}
        />

        {historyLoading ? (
          <div className="animate-pulse space-y-4">
            {[1, 2, 3, 4, 5].map(i => (
              <div key={i} className="h-12 bg-[var(--border)] rounded animate-pulse" />
            ))}
          </div>
        ) : historyError ? (
          <div className="text-center py-8 text-[var(--error)]">
            <ExclamationTriangleIcon className="mx-auto h-8 w-8 mb-2" aria-hidden="true" />
            <p>{historyError}</p>
            <Button variant="outline" onClick={fetchHistory} className="mt-2">Retry</Button>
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
            onExport={handleExport}
          />
        )}
      </section>
    </div>
  )
}