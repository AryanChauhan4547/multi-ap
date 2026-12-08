'use client'

import { useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import type { BaseEffectProps } from '@/lib/motion'

export interface InteractiveComparisonSliderProps extends BaseEffectProps {
  before: ReactNode
  after: ReactNode
  beforeLabel?: string
  afterLabel?: string
  initialPercent?: number
  className?: string
}

/**
 * Effect 97 — Interactive Comparison Slider
 * Precision split-curtain before/after comparison handle with pointer drag and keyboard stepping.
 */
export function InteractiveComparisonSlider({
  before,
  after,
  beforeLabel = 'Before',
  afterLabel = 'After',
  initialPercent = 50,
  enabled = true,
  qualityOverride,
  className = '',
}: InteractiveComparisonSliderProps) {
  const { effectiveQuality } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality

  const [percent, setPercent] = useState(initialPercent)
  const containerRef = useRef<HTMLDivElement>(null)
  const draggingRef = useRef(false)

  const updateFromClientX = (clientX: number) => {
    const el = containerRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const pct = Math.max(4, Math.min(96, ((clientX - rect.left) / Math.max(1, rect.width)) * 100))
    setPercent(Math.round(pct))
  }

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    draggingRef.current = true
    e.currentTarget.setPointerCapture(e.pointerId)
    updateFromClientX(e.clientX)
  }

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return
    updateFromClientX(e.clientX)
  }

  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return
    draggingRef.current = false
    try {
      e.currentTarget.releasePointerCapture(e.pointerId)
    } catch {
      // Ignore
    }
  }

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault()
      setPercent((p) => Math.max(4, p - 5))
    } else if (e.key === 'ArrowRight') {
      e.preventDefault()
      setPercent((p) => Math.min(96, p + 5))
    }
  }

  return (
    <div
      ref={containerRef}
      role="slider"
      tabIndex={0}
      aria-label="Before and after comparison slider"
      aria-valuemin={4}
      aria-valuemax={96}
      aria-valuenow={percent}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      data-effect="interactive-comparison-slider"
      data-effect-number="97"
      data-quality={quality}
      className={`relative cursor-ew-resize overflow-hidden rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ds-accent)] ${className}`}
    >
      <div className="relative w-full">{after}</div>
      <div
        className="pointer-events-none absolute inset-0"
        style={{ clipPath: `inset(0 ${(100 - percent).toFixed(1)}% 0 0)` }}
      >
        {before}
      </div>
      <div
        aria-hidden="true"
        style={{ left: `${percent}%` }}
        className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-[var(--ds-text)]"
      >
        <div className="absolute left-1/2 top-1/2 flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-[var(--ds-line)] bg-[var(--ds-panel)] text-[10px] font-mono text-[var(--ds-text)] shadow-sm">
          ↔
        </div>
      </div>
      <span className="pointer-events-none absolute left-2.5 top-2.5 rounded bg-[var(--ds-panel)]/90 px-2 py-0.5 text-[10px] font-medium text-[var(--ds-text-2)]">
        {beforeLabel}
      </span>
      <span className="pointer-events-none absolute right-2.5 top-2.5 rounded bg-[var(--ds-panel)]/90 px-2 py-0.5 text-[10px] font-medium text-[var(--ds-text-2)]">
        {afterLabel}
      </span>
    </div>
  )
}
