'use client'

import { useCallback, useEffect, useState } from 'react'

type Ring = { used: string; limit: string; percent: number; requests: number; resetsAt: string }
type Rings = { daily: Ring; weekly?: Ring; monthly: Ring }

function compact(value: string): string {
  const n = Number(value)
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`
  return String(n)
}

function Circle({ label, ring }: { label: string; ring: Ring }) {
  const r = 11
  const c = 2 * Math.PI * r
  const tone = ring.percent >= 90 ? 'var(--ds-danger, #ef4444)' : ring.percent >= 70 ? 'var(--ds-warning, #f59e0b)' : 'var(--ds-accent, #6366f1)'
  const resets = new Date(ring.resetsAt).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
  return (
    <div
      className="flex items-center gap-1.5"
      title={`${label}: ${compact(ring.used)} / ${compact(ring.limit)} tokens (${ring.percent}%) · ${ring.requests} requests · resets ${resets}`}
    >
      <svg width="28" height="28" viewBox="0 0 28 28" role="img" aria-label={`${label} usage ${ring.percent}%`}>
        <circle cx="14" cy="14" r={r} fill="none" stroke="var(--ds-line, #e5e7eb)" strokeWidth="3" />
        <circle
          cx="14" cy="14" r={r} fill="none" stroke={tone} strokeWidth="3" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c - (c * Math.max(ring.percent, ring.percent > 0 ? 2 : 0)) / 100}
          transform="rotate(-90 14 14)" style={{ transition: 'stroke-dashoffset 400ms ease' }}
        />
      </svg>
      <span className="hidden text-[10px] leading-tight text-[var(--ds-text-2)] sm:block">
        <span className="block font-medium text-[var(--ds-text)]">{ring.percent}%</span>
        {label}
      </span>
    </div>
  )
}

/** Combined daily + monthly token consumption across all models, shown as circular gauges. */
export function UsageRings({ refreshKey }: { refreshKey?: unknown }) {
  const [data, setData] = useState<Rings | null>(null)
  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/usage/rings', { cache: 'no-store' })
      if (res.ok) setData(await res.json())
    } catch { /* indicator is optional */ }
  }, [])
  useEffect(() => { void load() }, [load, refreshKey])
  useEffect(() => {
    const t = window.setInterval(() => void load(), 60_000)
    return () => window.clearInterval(t)
  }, [load])
  if (!data) return null
  return (
    <div data-testid="usage-rings" className="flex items-center gap-2.5 rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel)] px-2 py-1">
      <Circle label="Daily" ring={data.daily} />
      {data.weekly && <Circle label="Weekly" ring={data.weekly} />}
      <Circle label="Monthly" ring={data.monthly} />
    </div>
  )
}
