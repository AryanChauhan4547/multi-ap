'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { useElementVisibility } from '../useElementVisibility'
import type { BaseEffectProps } from '@/lib/motion'

export interface ElasticScrollGridProps extends BaseEffectProps {
  children: ReactNode
  maxSkewDeg?: number
}

/**
 * Effect 36 — Elastic Scroll Grid
 * Applies damped vertical skew proportional to native scroll velocity; auto-sleeps when scroll stops.
 */
export function ElasticScrollGrid({
  children,
  maxSkewDeg = 5,
  enabled = true,
  intensity = 0.8,
  qualityOverride,
  className = '',
}: ElasticScrollGridProps) {
  const { effectiveQuality, isPageVisible } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality
  const rootRef = useRef<HTMLDivElement>(null)
  const gridRef = useRef<HTMLDivElement>(null)
  const isVisible = useElementVisibility(rootRef)

  useEffect(() => {
    if (quality === 'static' || !isVisible || !isPageVisible) return
    const grid = gridRef.current
    if (!grid) return

    let lastY = window.scrollY
    let targetSkew = 0
    let currentSkew = 0
    let rafId = 0

    const tick = () => {
      currentSkew += (targetSkew - currentSkew) * 0.16
      targetSkew *= 0.82
      grid.style.transform = `skewY(${currentSkew.toFixed(3)}deg)`
      if (Math.abs(currentSkew) > 0.02 || Math.abs(targetSkew) > 0.02) {
        rafId = requestAnimationFrame(tick)
      } else {
        grid.style.transform = 'skewY(0deg)'
        rafId = 0
      }
    }

    const onScroll = () => {
      const y = window.scrollY
      const vel = (y - lastY) * 0.12 * intensity
      lastY = y
      const limit = maxSkewDeg * intensity
      targetSkew = Math.max(-limit, Math.min(limit, vel))
      if (!rafId) rafId = requestAnimationFrame(tick)
    }

    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      if (rafId) cancelAnimationFrame(rafId)
      grid.style.transform = 'skewY(0deg)'
    }
  }, [intensity, isPageVisible, isVisible, maxSkewDeg, quality])

  return (
    <div
      ref={rootRef}
      data-effect="elastic-scroll-grid"
      data-effect-number="36"
      data-quality={quality}
      className={className}
    >
      <div ref={gridRef} className="will-change-transform">
        {children}
      </div>
    </div>
  )
}
