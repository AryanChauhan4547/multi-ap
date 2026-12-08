'use client'

import { useEffect, useId, useRef, type ReactNode } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { useElementVisibility } from '../useElementVisibility'
import type { BaseEffectProps } from '@/lib/motion'

export interface GooeyCursorTrailProps extends BaseEffectProps {
  children?: ReactNode
  accentColor?: string
}

const NODE_COUNT = 8

/**
 * Effect 24 — Gooey Cursor Trail
 * SVG feColorMatrix alpha-threshold metaball chain trailing pointer motion inside a bounded stage.
 */
export function GooeyCursorTrail({
  children,
  accentColor = '#3B82F6',
  enabled = true,
  qualityOverride,
  className = '',
}: GooeyCursorTrailProps) {
  const { effectiveQuality, capabilities, isPageVisible } = useMotion()
  const quality =
    !enabled || capabilities.isTouchPrimary ? 'static' : qualityOverride ?? effectiveQuality

  const filterId = useId().replace(/:/g, '')
  const rootRef = useRef<HTMLDivElement>(null)
  const blobRefs = useRef<Array<HTMLDivElement | null>>([])
  const isVisible = useElementVisibility(rootRef)

  useEffect(() => {
    if (quality === 'static' || !isVisible || !isPageVisible) return
    const root = rootRef.current
    if (!root) return

    const pts = Array.from({ length: NODE_COUNT }, () => ({ x: 80, y: 80 }))
    let targetX = 80
    let targetY = 80
    let active = false
    let rafId = 0

    const tick = () => {
      pts[0]!.x += (targetX - pts[0]!.x) * 0.34
      pts[0]!.y += (targetY - pts[0]!.y) * 0.34
      let energy = Math.hypot(targetX - pts[0]!.x, targetY - pts[0]!.y)

      for (let i = 1; i < NODE_COUNT; i += 1) {
        const prev = pts[i - 1]!
        const cur = pts[i]!
        cur.x += (prev.x - cur.x) * 0.3
        cur.y += (prev.y - cur.y) * 0.3
        energy += Math.hypot(prev.x - cur.x, prev.y - cur.y)
      }

      for (let i = 0; i < NODE_COUNT; i += 1) {
        const el = blobRefs.current[i]
        if (!el) continue
        const p = pts[i]!
        const r = Math.max(8, 22 - i * 1.8)
        el.style.transform = `translate3d(${(p.x - r).toFixed(1)}px, ${(p.y - r).toFixed(1)}px, 0)`
      }

      if (active || energy > 0.6) {
        rafId = requestAnimationFrame(tick)
      } else {
        rafId = 0
      }
    }

    const onMove = (e: PointerEvent) => {
      const rect = root.getBoundingClientRect()
      targetX = e.clientX - rect.left
      targetY = e.clientY - rect.top
      active = true
      if (!rafId) rafId = requestAnimationFrame(tick)
    }

    const onLeave = () => {
      active = false
    }

    root.addEventListener('pointermove', onMove, { passive: true })
    root.addEventListener('pointerleave', onLeave, { passive: true })
    return () => {
      if (rafId) cancelAnimationFrame(rafId)
      root.removeEventListener('pointermove', onMove)
      root.removeEventListener('pointerleave', onLeave)
    }
  }, [isPageVisible, isVisible, quality])

  return (
    <div
      ref={rootRef}
      data-effect="gooey-cursor-trail"
      data-effect-number="24"
      data-quality={quality}
      className={`relative overflow-hidden ${className}`}
    >
      {quality !== 'static' && (
        <>
          <svg aria-hidden="true" className="absolute h-0 w-0">
            <defs>
              <filter id={`goo-${filterId}`}>
                <feGaussianBlur in="SourceGraphic" stdDeviation="8" result="blur" />
                <feColorMatrix
                  in="blur"
                  mode="matrix"
                  values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -9"
                  result="goo"
                />
              </filter>
            </defs>
          </svg>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-0 opacity-40"
            style={{ filter: `url(#goo-${filterId})` }}
          >
            {Array.from({ length: NODE_COUNT }).map((_, i) => {
              const size = Math.max(16, 44 - i * 3.6)
              return (
                <div
                  key={i}
                  ref={(el) => {
                    blobRefs.current[i] = el
                  }}
                  className="absolute left-0 top-0 rounded-full will-change-transform"
                  style={{ width: size, height: size, backgroundColor: accentColor }}
                />
              )
            })}
          </div>
        </>
      )}
      <div className="relative z-10">{children}</div>
    </div>
  )
}
