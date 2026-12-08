'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { useElementVisibility } from '../useElementVisibility'
import type { BaseEffectProps } from '@/lib/motion'

export interface ElasticCursorProps extends BaseEffectProps {
  children: ReactNode
  ringSizePx?: number
}

/**
 * Effect 22 — Elastic Cursor
 * Scoped custom cursor ring stretching elastically along its velocity vector inside creative surfaces.
 */
export function ElasticCursor({
  children,
  ringSizePx = 30,
  enabled = true,
  intensity = 0.8,
  qualityOverride,
  className = '',
}: ElasticCursorProps) {
  const { effectiveQuality, capabilities, isPageVisible } = useMotion()
  const quality =
    !enabled || capabilities.isTouchPrimary ? 'static' : qualityOverride ?? effectiveQuality

  const containerRef = useRef<HTMLDivElement>(null)
  const ringRef = useRef<HTMLDivElement>(null)
  const isVisible = useElementVisibility(containerRef)

  useEffect(() => {
    if (quality === 'static' || !isVisible || !isPageVisible) return
    const container = containerRef.current
    const ring = ringRef.current
    if (!container || !ring) return

    let tx = 0
    let ty = 0
    let cx = 0
    let cy = 0
    let active = false
    let rafId = 0

    const tick = () => {
      const dx = tx - cx
      const dy = ty - cy
      cx += dx * 0.22
      cy += dy * 0.22
      const speed = Math.min(48, Math.hypot(dx, dy))
      const angle = Math.atan2(dy, dx) * (180 / Math.PI)
      const stretch = 1 + (speed / 48) * 0.55 * intensity
      const squash = 1 / Math.sqrt(stretch)

      ring.style.transform = `translate3d(${(cx - ringSizePx / 2).toFixed(1)}px, ${(cy - ringSizePx / 2).toFixed(1)}px, 0) rotate(${angle.toFixed(1)}deg) scale(${stretch.toFixed(3)}, ${squash.toFixed(3)})`

      if (active || speed > 0.25) {
        rafId = requestAnimationFrame(tick)
      } else {
        rafId = 0
      }
    }

    const start = () => {
      if (!rafId) rafId = requestAnimationFrame(tick)
    }

    const onMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect()
      tx = e.clientX - rect.left
      ty = e.clientY - rect.top
      if (!active) {
        cx = tx
        cy = ty
        active = true
        ring.style.opacity = '1'
      }
      start()
    }

    const onLeave = () => {
      active = false
      ring.style.opacity = '0'
    }

    container.addEventListener('pointermove', onMove, { passive: true })
    container.addEventListener('pointerleave', onLeave, { passive: true })
    return () => {
      if (rafId) cancelAnimationFrame(rafId)
      container.removeEventListener('pointermove', onMove)
      container.removeEventListener('pointerleave', onLeave)
    }
  }, [intensity, isPageVisible, isVisible, quality, ringSizePx])

  return (
    <div
      ref={containerRef}
      data-effect="elastic-cursor"
      data-effect-number="22"
      data-quality={quality}
      className={`relative ${className}`}
    >
      {children}
      {quality !== 'static' && (
        <div
          ref={ringRef}
          aria-hidden="true"
          className="pointer-events-none absolute left-0 top-0 z-30 rounded-full border border-[var(--ds-accent)]/70 opacity-0 transition-opacity duration-150 will-change-transform"
          style={{ width: ringSizePx, height: ringSizePx }}
        />
      )}
    </div>
  )
}
