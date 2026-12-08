'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { useElementVisibility } from '../useElementVisibility'
import type { BaseEffectProps } from '@/lib/motion'

export interface ScrollZoomTunnelProps extends BaseEffectProps {
  children: ReactNode
  ringCount?: number
}

/**
 * Effect 40 — Scroll-driven Zoom Tunnel
 * Bounded concentric architectural depth frames scaling through perspective z-space on native scroll.
 */
export function ScrollZoomTunnel({
  children,
  ringCount = 5,
  enabled = true,
  intensity = 0.8,
  qualityOverride,
  className = '',
}: ScrollZoomTunnelProps) {
  const { effectiveQuality, isPageVisible } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality
  const rootRef = useRef<HTMLDivElement>(null)
  const ringRefs = useRef<Array<HTMLDivElement | null>>([])
  const isVisible = useElementVisibility(rootRef)

  useEffect(() => {
    if (quality === 'static' || !isVisible || !isPageVisible) return
    let rafId = 0

    const update = () => {
      rafId = 0
      const root = rootRef.current
      if (!root) return
      const rect = root.getBoundingClientRect()
      const vh = window.innerHeight || 800
      const p = Math.max(0, Math.min(1, (vh - rect.top) / (vh + rect.height)))

      ringRefs.current.forEach((el, idx) => {
        if (!el) return
        const base = 0.55 + idx * 0.14
        const scale = base + p * (0.28 + idx * 0.08) * intensity
        const opacity = Math.max(0.06, 0.28 - idx * 0.035)
        el.style.transform = `scale(${scale.toFixed(3)})`
        el.style.opacity = opacity.toFixed(3)
      })
    }

    const onScroll = () => {
      if (!rafId) rafId = requestAnimationFrame(update)
    }

    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      if (rafId) cancelAnimationFrame(rafId)
    }
  }, [intensity, isPageVisible, isVisible, quality])

  return (
    <div
      ref={rootRef}
      data-effect="scroll-driven-zoom-tunnel"
      data-effect-number="40"
      data-quality={quality}
      className={`relative overflow-hidden rounded-2xl border border-[var(--ds-line)] bg-[var(--ds-panel)] ${className}`}
    >
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-center">
        {Array.from({ length: ringCount }).map((_, idx) => (
          <div
            key={idx}
            ref={(el) => {
              ringRefs.current[idx] = el
            }}
            className="absolute h-4/5 w-4/5 rounded-3xl border border-[var(--ds-accent)]/40 will-change-transform"
            style={{ transform: `scale(${(0.55 + idx * 0.14).toFixed(2)})`, opacity: 0.18 }}
          />
        ))}
      </div>
      <div className="relative z-10">{children}</div>
    </div>
  )
}
