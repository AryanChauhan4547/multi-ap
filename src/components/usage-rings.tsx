'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  resolveCombinedPoolQuota,
  resolveModelQuotaSpec,
  type QuotaModelInput,
} from '@/lib/model-quota-registry'

type RingSummary = { used: string; limit: string; percent: number; requests: number; resetsAt: string }
type BucketCounter = { requests: number; units: string }
type WindowBuckets = { daily: BucketCounter; weekly: BucketCounter; monthly: BucketCounter }

type RingsPayload = {
  planKey?: string
  planName?: string
  daily: RingSummary
  weekly?: RingSummary
  monthly: RingSummary
  byModel?: Record<string, WindowBuckets>
  byProvider?: Record<string, WindowBuckets>
  resetsAt?: { daily: string; weekly: string; monthly: string }
}

type OptimisticDelta = {
  modelId?: string
  providerKey?: string
  requests?: number
}

export interface UsageRingsProps {
  mode?: 'chat' | 'image'
  selectedModel?: QuotaModelInput | null
  allModels?: QuotaModelInput[]
  isAuto?: boolean
  refreshKey?: unknown
}

function compactNumber(n: number): string {
  if (!Number.isFinite(n)) return '0'
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (n >= 10_000) return `${Math.round(n / 1_000)}K`
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`
  return String(Math.round(n))
}

function shortModelLabel(name?: string | null, isAuto?: boolean, mode?: 'chat' | 'image'): string {
  if (isAuto) return 'Auto Pool'
  if (!name) return mode === 'image' ? 'Image Pool' : 'All Models'
  const cleaned = name
    .replace(/\s*\(free\)|\s*·\s*free\b|:free\b/gi, '')
    .replace(/^(?:OpenRouter|NVIDIA|Groq|Cohere|SambaNova|Mistral|Cloudflare)\s*·\s*/i, '')
    .trim()
  return cleaned.length > 20 ? `${cleaned.slice(0, 19)}…` : cleaned
}

function calcPercent(used: number, limit: number): number {
  if (limit <= 0) return 0
  return Math.min(100, Math.round((used / limit) * 1000) / 10)
}

function CircleGauge({
  label,
  used,
  limit,
  unitLabel,
  resetsAt,
}: {
  label: string
  used: number
  limit: number
  unitLabel: string
  resetsAt?: string
}) {
  const percent = calcPercent(used, limit)
  const r = 10
  const c = 2 * Math.PI * r
  const tone =
    percent >= 90
      ? 'var(--ds-danger, #ef4444)'
      : percent >= 70
        ? 'var(--ds-warning, #f59e0b)'
        : 'var(--ds-accent, #6366f1)'
  const resets = resetsAt
    ? new Date(resetsAt).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
    : ''

  return (
    <div
      className="flex items-center gap-1.5"
      title={`${label}: ${used.toLocaleString()} / ${limit.toLocaleString()} ${unitLabel} (${percent}%)${resets ? ` · resets ${resets}` : ''}`}
    >
      <svg width="26" height="26" viewBox="0 0 26 26" className="shrink-0" role="img" aria-label={`${label} usage ${percent}%`}>
        <circle cx="13" cy="13" r={r} fill="none" stroke="var(--ds-line, #e5e7eb)" strokeWidth="2.75" />
        <circle
          cx="13"
          cy="13"
          r={r}
          fill="none"
          stroke={tone}
          strokeWidth="2.75"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c - (c * Math.max(percent, used > 0 ? 3 : 0)) / 100}
          transform="rotate(-90 13 13)"
          style={{ transition: 'stroke-dashoffset 320ms ease' }}
        />
      </svg>
      <span className="flex flex-col leading-tight">
        <span className="font-mono text-[10px] font-semibold tabular-nums text-[var(--ds-text,var(--omni-text))]">
          {percent}% <span className="font-normal text-[var(--ds-text-2,var(--omni-text-muted))]">· {compactNumber(used)}/{compactNumber(limit)}</span>
        </span>
        <span className="text-[9px] text-[var(--ds-text-3,var(--omni-text-subtle))]">{label}</span>
      </span>
    </div>
  )
}

/**
 * Per-model (and Auto Pool) circular usage rings showing BOTH percentage (%)
 * and exact used / limit numbers across Daily, Weekly, and Monthly windows.
 */
export function UsageRings({
  mode = 'chat',
  selectedModel = null,
  allModels = [],
  isAuto = false,
  refreshKey,
}: UsageRingsProps) {
  const [data, setData] = useState<RingsPayload | null>(null)
  const [optimistic, setOptimistic] = useState<Record<string, number>>({})
  const [popoverOpen, setPopoverOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/usage/rings', { cache: 'no-store' })
      if (res.ok) {
        const json = (await res.json()) as RingsPayload
        setData(json)
        setOptimistic({})
      }
    } catch {
      /* indicator is optional */
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load, refreshKey])

  useEffect(() => {
    const t = window.setInterval(() => void load(), 60_000)
    return () => window.clearInterval(t)
  }, [load])

  useEffect(() => {
    const onOptimistic = (event: Event) => {
      const detail = (event as CustomEvent<OptimisticDelta>).detail
      if (!detail) return
      const inc = typeof detail.requests === 'number' && detail.requests > 0 ? detail.requests : 1
      setOptimistic((prev) => {
        const next = { ...prev }
        if (detail.modelId) next[`m:${detail.modelId}`] = (next[`m:${detail.modelId}`] ?? 0) + inc
        if (detail.providerKey) next[`p:${detail.providerKey}`] = (next[`p:${detail.providerKey}`] ?? 0) + inc
        next[`pool:${mode}`] = (next[`pool:${mode}`] ?? 0) + inc
        return next
      })
    }
    window.addEventListener('omni:usage-optimistic', onOptimistic)
    return () => window.removeEventListener('omni:usage-optimistic', onOptimistic)
  }, [mode])

  useEffect(() => {
    if (!popoverOpen) return
    const onClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setPopoverOpen(false)
      }
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [popoverOpen])

  const computed = useMemo(() => {
    if (!data) return null

    const planKey = data.planKey ?? 'ultra'
    const planName = data.planName ?? 'Ultra'
    const usePool = isAuto || !selectedModel
    const spec = usePool
      ? resolveCombinedPoolQuota(allModels, mode, planKey)
      : resolveModelQuotaSpec(selectedModel, mode, planKey)

    let dayUsed = 0
    let weekUsed = 0
    let monthUsed = 0

    if (usePool) {
      if (allModels.length > 0) {
        for (const m of allModels) {
          const mb = data.byModel?.[m.id]
          dayUsed += mb?.daily.requests ?? 0
          weekUsed += mb?.weekly.requests ?? 0
          monthUsed += mb?.monthly.requests ?? 0
        }
      } else {
        dayUsed = data.daily.requests
        weekUsed = data.weekly?.requests ?? data.daily.requests
        monthUsed = data.monthly.requests
      }
      const opt = optimistic[`pool:${mode}`] ?? 0
      dayUsed += opt
      weekUsed += opt
      monthUsed += opt
    } else {
      const mb = data.byModel?.[selectedModel.id]
      const opt = optimistic[`m:${selectedModel.id}`] ?? 0
      dayUsed = (mb?.daily.requests ?? 0) + opt
      weekUsed = (mb?.weekly.requests ?? 0) + opt
      monthUsed = (mb?.monthly.requests ?? 0) + opt
    }

    const sharedDailyUsed = spec.sharedProviderKey
      ? (data.byProvider?.[spec.sharedProviderKey]?.daily.requests ?? 0) + (optimistic[`p:${spec.sharedProviderKey}`] ?? 0)
      : null
    const sharedMonthlyUsed = spec.sharedProviderKey
      ? (data.byProvider?.[spec.sharedProviderKey]?.monthly.requests ?? 0) + (optimistic[`p:${spec.sharedProviderKey}`] ?? 0)
      : null

    return {
      spec,
      planKey,
      planName,
      sharedDailyUsed,
      sharedMonthlyUsed,
      planTokensUsed: Number(data.monthly.used || '0'),
      planTokensLimit: Number(data.monthly.limit || '0'),
      planTokensPercent: data.monthly.percent,
      modelBadge: shortModelLabel(selectedModel?.displayName, isAuto, mode),
      fullModelName: isAuto ? 'Auto Route (Combined Pool)' : selectedModel?.displayName ?? (mode === 'image' ? 'Image Models' : 'All Models'),
      daily: { used: dayUsed, limit: spec.dailyLimit, resetsAt: data.resetsAt?.daily ?? data.daily.resetsAt },
      weekly: { used: weekUsed, limit: spec.weeklyLimit, resetsAt: data.resetsAt?.weekly ?? data.weekly?.resetsAt },
      monthly: { used: monthUsed, limit: spec.monthlyLimit, resetsAt: data.resetsAt?.monthly ?? data.monthly.resetsAt },
    }
  }, [data, isAuto, selectedModel, allModels, mode, optimistic])

  if (!computed) return null

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        data-testid="usage-rings"
        onClick={() => setPopoverOpen((v) => !v)}
        aria-expanded={popoverOpen}
        className="flex cursor-pointer items-center gap-2 rounded-lg border border-[var(--ds-line,var(--omni-border))] bg-[var(--ds-panel,var(--omni-surface))] px-2.5 py-1 text-left transition-colors hover:border-[var(--ds-line-strong,var(--omni-border-strong))]"
      >
        <span
          data-testid="usage-rings-model"
          className="inline-block max-w-[116px] truncate rounded bg-[var(--ds-panel-2,var(--omni-surface-2))] px-1.5 py-0.5 text-[10px] font-medium text-[var(--ds-text-2,var(--omni-text-muted))]"
          title={`${computed.fullModelName} (${computed.planName} Plan)`}
        >
          {computed.modelBadge}
        </span>
        <CircleGauge
          label="Daily"
          used={computed.daily.used}
          limit={computed.daily.limit}
          unitLabel={computed.spec.unitLabel}
          resetsAt={computed.daily.resetsAt}
        />
        <CircleGauge
          label="Weekly"
          used={computed.weekly.used}
          limit={computed.weekly.limit}
          unitLabel={computed.spec.unitLabel}
          resetsAt={computed.weekly.resetsAt}
        />
        <span className="hidden lg:flex">
          <CircleGauge
            label="Monthly"
            used={computed.monthly.used}
            limit={computed.monthly.limit}
            unitLabel={computed.spec.unitLabel}
            resetsAt={computed.monthly.resetsAt}
          />
        </span>
      </button>

      {popoverOpen && (
        <div
          role="dialog"
          aria-label="Model quota breakdown"
          className="absolute right-0 top-full z-40 mt-2 w-80 rounded-xl border border-[var(--ds-line,var(--omni-border))] bg-[var(--ds-panel,var(--omni-surface))] p-3.5 shadow-xl"
        >
          <div className="flex items-start justify-between gap-2 border-b border-[var(--ds-line,var(--omni-border))] pb-2">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-[var(--ds-text,var(--omni-text))]">
                {computed.fullModelName}
              </p>
              <p className="text-[10px] text-[var(--ds-text-3,var(--omni-text-subtle))]">
                {computed.spec.scopeLabel}
              </p>
            </div>
            <span className="shrink-0 rounded-full bg-[var(--ds-accent-soft,var(--omni-accent-soft))] px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-[var(--ds-accent,var(--omni-accent))]">
              {computed.planName}
            </span>
          </div>
          <div className="mt-2.5 space-y-2 text-xs">
            {[
              { label: 'Daily', ...computed.daily },
              { label: 'Weekly', ...computed.weekly },
              { label: 'Monthly', ...computed.monthly },
            ].map((row) => {
              const p = calcPercent(row.used, row.limit)
              return (
                <div key={row.label} className="space-y-1">
                  <div className="flex items-center justify-between font-mono text-[11px] tabular-nums">
                    <span className="font-sans font-medium text-[var(--ds-text-2,var(--omni-text-muted))]">{row.label}</span>
                    <span className="text-[var(--ds-text,var(--omni-text))]">
                      {p}% · {row.used.toLocaleString()} / {row.limit.toLocaleString()} {computed.spec.unitLabel}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--ds-line,var(--omni-border))]">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${Math.min(100, Math.max(p, row.used > 0 ? 2 : 0))}%`,
                        backgroundColor:
                          p >= 90 ? 'var(--ds-danger, #ef4444)' : p >= 70 ? 'var(--ds-warning, #f59e0b)' : 'var(--ds-accent, #6366f1)',
                      }}
                    />
                  </div>
                </div>
              )
            })}

            {computed.spec.sharedProviderKey && (
              <p className="rounded-md bg-[var(--ds-panel-2,var(--omni-surface-2))] px-2 py-1 text-[10px] text-[var(--ds-text-2,var(--omni-text-muted))]">
                Shared upstream pool ({computed.spec.sharedProviderKey}):{' '}
                {computed.spec.sharedMonthlyLimit
                  ? `${computed.sharedMonthlyUsed?.toLocaleString() ?? 0} / ${computed.spec.sharedMonthlyLimit.toLocaleString()} monthly`
                  : `${computed.sharedDailyUsed?.toLocaleString() ?? 0} / ${(computed.spec.sharedDailyLimit ?? 50).toLocaleString()} daily`}
              </p>
            )}

            <div className="border-t border-[var(--ds-line,var(--omni-border))] pt-2">
              <div className="flex items-center justify-between font-mono text-[11px] tabular-nums">
                <span className="font-sans font-medium text-[var(--ds-text-2,var(--omni-text-muted))]">Plan Token Pool</span>
                <span className="text-[var(--ds-text,var(--omni-text))]">
                  {computed.planTokensPercent}% · {compactNumber(computed.planTokensUsed)} / {compactNumber(computed.planTokensLimit)} toks
                </span>
              </div>
              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[var(--ds-line,var(--omni-border))]">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                  style={{
                    width: `${Math.min(100, Math.max(computed.planTokensPercent, computed.planTokensUsed > 0 ? 2 : 0))}%`,
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
