'use client'

import { useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { CSS_EASE, type BaseEffectProps } from '@/lib/motion'

export interface PanelResizeSpringProps extends BaseEffectProps {
  left: ReactNode
  right: ReactNode
  defaultRatio?: number
  minRatio?: number
  maxRatio?: number
  className?: string
}

/**
 * Effect 98 — Panel Resize Spring
 * Lightweight split-pane drag divider with double-click spring snap back to default ratio.
 */
export function PanelResizeSpring({
  left,
  right,
  defaultRatio = 50,
  minRatio = 28,
  maxRatio = 72,
  enabled = true,
  qualityOverride,
  className = '',
}: PanelResizeSpringProps) {
  const { effectiveQuality } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality

  const [ratio, setRatio] = useState(defaultRatio)
  const [snapping, setSnapping] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)
  const draggingRef = useRef(false)

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    draggingRef.current = true
    setSnapping(false)
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current || !wrapRef.current) return
    const rect = wrapRef.current.getBoundingClientRect()
    const pct = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100
    setRatio(Math.round(Math.max(minRatio, Math.min(maxRatio, pct))))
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

  const resetRatio = () => {
    setSnapping(true)
    setRatio(defaultRatio)
  }

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault()
      setSnapping(false)
      setRatio((r) => Math.max(minRatio, r - 4))
    } else if (e.key === 'ArrowRight') {
      e.preventDefault()
      setSnapping(false)
      setRatio((r) => Math.min(maxRatio, r + 4))
    }
  }

  return (
    <div
      ref={wrapRef}
      data-effect="panel-resize-spring"
      data-effect-number="98"
      data-quality={quality}
      className={`flex flex-col gap-3 md:flex-row md:gap-0 ${className}`}
    >
      <div
        style={{
          flexBasis: `${ratio}%`,
          transition: snapping && quality !== 'static' ? `flex-basis 280ms ${CSS_EASE.springSoft}` : 'none',
        }}
        className="min-w-0 md:pr-2"
      >
        {left}
      </div>
      <div
        role="separator"
        tabIndex={0}
        aria-orientation="vertical"
        aria-label="Resize workspace panels (double-click to reset)"
        aria-valuenow={ratio}
        aria-valuemin={minRatio}
        aria-valuemax={maxRatio}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onDoubleClick={resetRatio}
        onKeyDown={onKeyDown}
        className="hidden w-3 shrink-0 cursor-col-resize items-center justify-center focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--ds-accent)] md:flex"
      >
        <span className="h-8 w-1 rounded-full bg-[var(--ds-line-strong)] transition-colors hover:bg-[var(--ds-accent)]" />
      </div>
      <div className="min-w-0 flex-1 md:pl-2">{right}</div>
    </div>
  )
}
