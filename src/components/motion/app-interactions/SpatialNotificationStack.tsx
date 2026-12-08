'use client'

import { useState } from 'react'
import { X } from 'lucide-react'
import { useMotion } from '@/providers/MotionProvider'
import { CSS_EASE, type BaseEffectProps } from '@/lib/motion'

export interface SpatialNotificationItem {
  id: string
  title: string
  detail?: string
  tone?: 'neutral' | 'success' | 'warning'
}

export interface SpatialNotificationStackProps extends BaseEffectProps {
  items: readonly SpatialNotificationItem[]
  onDismiss?: (id: string) => void
  className?: string
}

/**
 * Effect 96 — Spatial Notification Stack
 * Depth-layered toast stack that fans out smoothly on hover/focus and dismisses cleanly.
 */
export function SpatialNotificationStack({
  items,
  onDismiss,
  enabled = true,
  qualityOverride,
  className = '',
}: SpatialNotificationStackProps) {
  const { effectiveQuality } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality
  const [expanded, setExpanded] = useState(false)

  if (items.length === 0) return null

  return (
    <div
      role="status"
      aria-live="polite"
      onMouseEnter={() => setExpanded(true)}
      onMouseLeave={() => setExpanded(false)}
      onFocus={() => setExpanded(true)}
      onBlur={() => setExpanded(false)}
      data-effect="spatial-notification-stack"
      data-effect-number="96"
      data-quality={quality}
      className={`relative flex flex-col gap-2 ${className}`}
    >
      {items.slice(0, 3).map((item, idx) => {
        const collapsedOffset = idx === 0 ? 0 : -idx * 10
        const scale = quality === 'static' || expanded ? 1 : Math.max(0.92, 1 - idx * 0.035)
        const translateY = quality === 'static' || expanded ? 0 : collapsedOffset
        return (
          <div
            key={item.id}
            style={{
              transform: `translateY(${translateY}px) scale(${scale})`,
              zIndex: items.length - idx,
              transition: quality === 'static' ? 'none' : `transform 260ms ${CSS_EASE.osmoExpo}`,
            }}
            className="flex items-start justify-between gap-3 rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] px-3.5 py-2.5 shadow-sm"
          >
            <div>
              <div className="text-xs font-medium text-[var(--ds-text)]">{item.title}</div>
              {item.detail && <div className="mt-0.5 text-[11px] text-[var(--ds-text-2)]">{item.detail}</div>}
            </div>
            {onDismiss && (
              <button
                type="button"
                onClick={() => onDismiss(item.id)}
                aria-label={`Dismiss ${item.title}`}
                className="rounded p-1 text-[var(--ds-text-3)] hover:bg-[var(--ds-hover)] hover:text-[var(--ds-text)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )
      })}
    </div>
  )
}
