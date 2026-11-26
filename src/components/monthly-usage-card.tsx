'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'

type MonthlyUsage = {
  requestCount: number
  used: string
  allowance: string | null
  percentUsed: number | null
  tokens: { input: string; output: string }
}

export function MonthlyUsageCard() {
  const [usage, setUsage] = useState<MonthlyUsage | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    let pending = false

    async function refresh() {
      if (pending || document.hidden) return
      pending = true
      try {
        const response = await fetch('/api/usage/summary', {
          cache: 'no-store',
          signal: controller.signal,
        })
        if (!response.ok) {
          setError(response.status === 402
            ? 'Usage requires an active subscription or trial.'
            : 'Could not refresh usage.')
          return
        }
        const summary: MonthlyUsage = await response.json()
        if (controller.signal.aborted) return
        setUsage(summary)
        setError('')
      } catch {
        if (!controller.signal.aborted) setError('Could not refresh usage.')
      } finally {
        pending = false
      }
    }

    void refresh()
    const timer = window.setInterval(refresh, 15_000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      controller.abort()
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])

  return (
    <section className="rounded-2xl border border-border bg-sidebar p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-semibold">Usage this month</h3>
          <p className="mt-1 text-xs text-text-secondary">Recorded requests · Updates every 15 seconds</p>
        </div>
        <Link href="/workspace/usage" className="text-xs font-medium text-primary">View usage</Link>
      </div>
      {error && <p role="status" className="mt-4 text-sm text-text-secondary">{error}</p>}
      {usage ? (
        <div className="mt-5 space-y-4">
          <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
            <div><dt className="text-text-secondary">Requests</dt><dd className="font-semibold">{usage.requestCount.toLocaleString()}</dd></div>
            <div><dt className="text-text-secondary">Input tokens</dt><dd className="font-semibold">{BigInt(usage.tokens.input).toLocaleString()}</dd></div>
            <div><dt className="text-text-secondary">Output tokens</dt><dd className="font-semibold">{BigInt(usage.tokens.output).toLocaleString()}</dd></div>
          </dl>
          {usage.percentUsed !== null && (
            <div>
              <p className="text-sm text-text-secondary">{usage.percentUsed.toFixed(1)}% of monthly allowance used</p>
              <progress aria-label="Monthly allowance used" className="mt-1 h-2 w-full accent-primary" max={100} value={Math.min(usage.percentUsed, 100)} />
            </div>
          )}
        </div>
      ) : !error && <p role="status" className="mt-5 text-sm text-text-secondary">Loading recorded usage…</p>}
    </section>
  )
}
