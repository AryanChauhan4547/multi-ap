'use client'

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowRight, RefreshCw } from 'lucide-react'
import { AnimatedNumber } from '@/components/motion/app-interactions/AnimatedNumber'
import { useMotion } from '@/providers/MotionProvider'

type MonthlyUsage = {
  requestCount: number
  used: string
  allowance: string | null
  percentUsed: number | null
  tokens: { input: string; output: string }
}

export function MonthlyUsageCard({ planName }: { planName?: string | null }) {
  const { effectiveQuality } = useMotion()
  const isStaticMotion = effectiveQuality === 'static'
  const [usage, setUsage] = useState<MonthlyUsage | null>(null)
  const [error, setError] = useState('')
  const [refreshing, setRefreshing] = useState(false)
  const pendingRef = useRef(false)
  const abortRef = useRef<AbortController | null>(null)

  const refresh = useCallback(async (force = false) => {
    if (pendingRef.current) return
    if (!force && typeof document !== 'undefined' && document.hidden) return

    pendingRef.current = true
    setRefreshing(true)
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller

    try {
      const response = await fetch('/api/usage/summary', {
        cache: 'no-store',
        signal: controller.signal,
      })
      if (!response.ok) {
        setError(
          response.status === 402
            ? 'Usage requires an active subscription or trial.'
            : 'Could not refresh usage.',
        )
        return
      }
      const summary: MonthlyUsage = await response.json()
      if (controller.signal.aborted) return
      setUsage(summary)
      setError('')
    } catch {
      if (!controller.signal.aborted) setError('Could not refresh usage.')
    } finally {
      pendingRef.current = false
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    const initialTimer = window.setTimeout(() => {
      void refresh(true)
    }, 0)
    const timer = window.setInterval(() => {
      if (!document.hidden) {
        void refresh(false)
      }
    }, 60_000)
    const onVisibilityChange = () => {
      if (!document.hidden) {
        void refresh(false)
      }
    }
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      window.clearTimeout(initialTimer)
      abortRef.current?.abort()
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [refresh])

  const percent = usage?.percentUsed ?? null
  const quotaBarStyle =
    percent !== null && percent >= 90
      ? 'bg-[var(--ds-danger)]'
      : percent !== null && percent >= 75
        ? 'bg-[var(--ds-warning)]'
        : 'bg-[var(--ds-info)]'

  const quotaTextClass =
    percent !== null && percent >= 90
      ? 'text-[var(--ds-danger)]'
      : percent !== null && percent >= 75
        ? 'text-[var(--ds-warning)]'
        : 'text-[var(--ds-text)]'

  const inputTokensNum = usage ? Number(usage.tokens.input) : 0
  const outputTokensNum = usage ? Number(usage.tokens.output) : 0
  const isInputSafe = Number.isSafeInteger(inputTokensNum)
  const isOutputSafe = Number.isSafeInteger(outputTokensNum)

  return (
    <section data-motion-id="MOTION-000245" className="ds-panel flex flex-col justify-between p-4">
      <div>
        <div className="flex items-start justify-between gap-2 border-b border-[var(--ds-line)] pb-3">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-[13px] font-semibold text-[var(--ds-text)]">Account &amp; Usage</h3>
              {planName && (
                <span className="rounded border border-[var(--ds-line-strong)] bg-[var(--ds-panel-2)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--ds-text-2)]">
                  {planName}
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-[var(--ds-text-2)]">Monthly token allowance</p>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => void refresh(true)}
              disabled={refreshing}
              aria-label="Refresh usage"
              title="Refresh usage"
              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-[var(--ds-text-3)] transition-colors duration-150 hover:bg-[var(--ds-hover)] hover:text-[var(--ds-text)] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} strokeWidth={1.75} aria-hidden="true" />
            </button>
            <Link
              href="/workspace/usage"
              className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium text-[var(--ds-text-2)] transition-colors duration-150 hover:bg-[var(--ds-hover)] hover:text-[var(--ds-text)]"
            >
              Details
              <ArrowRight className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
            </Link>
          </div>
        </div>

        {error && (
          <p role="status" className="mt-3 rounded-md border border-[var(--ds-line)] bg-[var(--ds-warning-soft)] px-3 py-2 text-xs text-[var(--ds-warning)]">
            {error}
          </p>
        )}

        {usage ? (
          <div className="mt-4 space-y-4">
            <dl className="grid grid-cols-3 divide-x divide-[var(--ds-line)] rounded-md border border-[var(--ds-line)] bg-[var(--ds-panel-2)]/60">
              <div className="px-3 py-2.5">
                <dt className="text-[11px] text-[var(--ds-text-3)]">Requests</dt>
                <dd className="mt-1 font-mono text-sm font-semibold tabular-nums text-[var(--ds-text)]">
                  <AnimatedNumber value={usage.requestCount} />
                </dd>
              </div>
              <div className="px-3 py-2.5">
                <dt className="text-[11px] text-[var(--ds-text-3)]">Input</dt>
                <dd className="mt-1 font-mono text-sm font-semibold tabular-nums text-[var(--ds-text)]">
                  {isInputSafe ? (
                    <AnimatedNumber value={inputTokensNum} />
                  ) : (
                    BigInt(usage.tokens.input).toLocaleString()
                  )}
                </dd>
              </div>
              <div className="px-3 py-2.5">
                <dt className="text-[11px] text-[var(--ds-text-3)]">Output</dt>
                <dd className="mt-1 font-mono text-sm font-semibold tabular-nums text-[var(--ds-text)]">
                  {isOutputSafe ? (
                    <AnimatedNumber value={outputTokensNum} />
                  ) : (
                    BigInt(usage.tokens.output).toLocaleString()
                  )}
                </dd>
              </div>
            </dl>

            {usage.percentUsed !== null && (
              <div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[var(--ds-text-2)]">Monthly quota</span>
                  <span className={`font-mono font-medium tabular-nums ${quotaTextClass}`}>
                    <AnimatedNumber value={usage.percentUsed} decimals={1} suffix="%" />
                  </span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--ds-panel-3)]">
                  <div
                    className={`h-full rounded-full ${
                      isStaticMotion ? '' : 'transition-[width] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]'
                    } ${quotaBarStyle}`}
                    style={{ width: `${Math.min(usage.percentUsed, 100)}%` }}
                  />
                </div>
                <progress
                  aria-label="Monthly allowance used"
                  className="sr-only"
                  max={100}
                  value={Math.min(usage.percentUsed, 100)}
                />
              </div>
            )}
          </div>
        ) : (
          !error && (
            <p role="status" className="mt-4 text-xs text-[var(--ds-text-3)]">
              Loading recorded usage…
            </p>
          )
        )}
      </div>

      <div className="mt-4 flex items-center justify-between gap-2 border-t border-[var(--ds-line)] pt-3 text-xs">
        <Link
          href="/workspace/usage"
          className="font-medium text-[var(--ds-text-2)] transition-colors duration-150 hover:text-[var(--ds-text)]"
        >
          Usage telemetry
        </Link>
        <Link
          href="/workspace/premium"
          className="inline-flex items-center gap-1 font-medium text-[var(--ds-text-2)] transition-colors duration-150 hover:text-[var(--ds-text)]"
        >
          Plans &amp; models
          <ArrowRight className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
        </Link>
      </div>
    </section>
  )
}
