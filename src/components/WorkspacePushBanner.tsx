'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ArrowUpRight, Megaphone, Sparkles, X } from 'lucide-react'

interface WorkspacePushItem {
  id: string
  title: string
  body: string
  category: string
  severity: string
  ctaLabel: string | null
  ctaUrl: string | null
  read: boolean
}

export function WorkspacePushBanner({ enabled }: { enabled: boolean }) {
  const pathname = usePathname()
  const [item, setItem] = useState<WorkspacePushItem | null>(null)
  const impressedIdsRef = useRef<Set<string>>(new Set())

  const loadPush = useCallback(async () => {
    if (!enabled) return
    try {
      const res = await fetch('/api/notifications', { cache: 'no-store' })
      if (!res.ok) return
      const data = (await res.json()) as { notifications?: WorkspacePushItem[] }
      const unread = (data.notifications ?? []).find((n) => !n.read) ?? null
      setItem(unread)
    } catch {
      // ignore transient network errors
    }
  }, [enabled])

  useEffect(() => {
    void loadPush()
  }, [loadPush, pathname])

  useEffect(() => {
    if (!enabled) return
    const onUpdated = () => {
      void loadPush()
    }
    window.addEventListener('omni:telemetry-updated', onUpdated)
    return () => window.removeEventListener('omni:telemetry-updated', onUpdated)
  }, [enabled, loadPush])

  useEffect(() => {
    if (!item || impressedIdsRef.current.has(item.id)) return
    impressedIdsRef.current.add(item.id)
    if (item.category === 'ad' || item.category === 'promotion') {
      void fetch('/api/user/telemetry', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          type: 'ad_impression',
          path: pathname,
          label: item.title,
          metadata: { notificationId: item.id, category: item.category },
        }),
      }).catch(() => undefined)
    }
  }, [item, pathname])

  if (!enabled || !item) return null

  const isPromo = item.category === 'ad' || item.category === 'promotion'
  const isExternal = Boolean(item.ctaUrl?.startsWith('https://'))

  function trackClick() {
    if (!item) return
    void fetch('/api/user/telemetry', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        type: 'ad_click',
        path: pathname,
        label: item.title,
        metadata: {
          notificationId: item.id,
          category: item.category,
          ctaUrl: item.ctaUrl ?? '',
        },
      }),
    }).catch(() => undefined)
  }

  async function dismiss() {
    if (!item) return
    const id = item.id
    setItem(null)
    await fetch('/api/notifications', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ notificationId: id }),
    }).catch(() => undefined)
  }

  return (
    <div
      role="region"
      aria-label={isPromo ? 'Promotional offer' : 'Workspace announcement'}
      className={`border-b px-4 py-2.5 text-xs sm:px-6 ${
        isPromo
          ? 'border-[var(--ds-accent)]/25 bg-[var(--ds-accent-soft)] text-[var(--ds-text)]'
          : item.severity === 'critical'
            ? 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-200'
            : item.severity === 'warning'
              ? 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-200'
              : 'border-[var(--ds-line)] bg-[var(--ds-panel-2)] text-[var(--ds-text)]'
      }`}
    >
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2.5">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-current/20 bg-[var(--ds-panel)]/80 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider">
            {isPromo ? (
              <Sparkles className="h-3 w-3 text-[var(--ds-accent)]" aria-hidden="true" />
            ) : (
              <Megaphone className="h-3 w-3" aria-hidden="true" />
            )}
            {item.category === 'ad' ? 'Sponsored' : item.category === 'promotion' ? 'Offer' : item.category}
          </span>
          <p className="min-w-0 truncate">
            <strong className="font-semibold">{item.title}:</strong>{' '}
            <span className="opacity-90">{item.body}</span>
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {item.ctaUrl && item.ctaLabel && (
            isExternal ? (
              <a
                href={item.ctaUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={trackClick}
                className="inline-flex h-7 items-center gap-1 rounded-lg bg-[var(--ds-text)] px-2.5 text-[11px] font-semibold text-[var(--ds-bg)] transition-opacity hover:opacity-90"
              >
                <span>{item.ctaLabel}</span>
                <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
              </a>
            ) : (
              <Link
                href={item.ctaUrl}
                onClick={trackClick}
                className="inline-flex h-7 items-center gap-1 rounded-lg bg-[var(--ds-text)] px-2.5 text-[11px] font-semibold text-[var(--ds-bg)] transition-opacity hover:opacity-90"
              >
                <span>{item.ctaLabel}</span>
                <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
              </Link>
            )
          )}
          <button
            type="button"
            onClick={() => void dismiss()}
            aria-label="Dismiss announcement"
            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-[var(--ds-text-2)] transition-colors hover:bg-[var(--ds-panel)]/70 hover:text-[var(--ds-text)]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  )
}
