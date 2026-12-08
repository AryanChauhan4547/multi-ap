'use client'

import { useEffect, useRef } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { useElementVisibility } from '../useElementVisibility'
import type { BaseEffectProps } from '@/lib/motion'

export interface ScrollSvgDrawProps extends BaseEffectProps {
  paths?: readonly string[]
  viewBox?: string
  strokeColor?: string
  strokeWidth?: number
  ariaLabel?: string
}

const DEFAULT_PATHS = [
  'M 24 64 C 110 64, 130 24, 210 24 C 290 24, 310 104, 390 104 C 460 104, 490 64, 576 64',
  'M 24 64 C 110 64, 150 104, 230 104 C 310 104, 340 24, 430 24 C 500 24, 520 64, 576 64',
]

/**
 * Effect 38 — Scroll-driven SVG Drawing
 * Scrubs SVG stroke-dashoffset cleanly along vector paths proportional to native scroll progress.
 */
export function ScrollSvgDraw({
  paths = DEFAULT_PATHS,
  viewBox = '0 0 600 128',
  strokeColor = 'var(--ds-accent)',
  strokeWidth = 2,
  ariaLabel = 'Scroll-synchronized pipeline architecture diagram',
  enabled = true,
  qualityOverride,
  className = '',
}: ScrollSvgDrawProps) {
  const { effectiveQuality, isPageVisible } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality
  const rootRef = useRef<HTMLDivElement>(null)
  const pathRefs = useRef<Array<SVGPathElement | null>>([])
  const isVisible = useElementVisibility(rootRef)

  useEffect(() => {
    const els = pathRefs.current.filter((p): p is SVGPathElement => Boolean(p))
    if (els.length === 0) return

    const lengths = els.map((p) => {
      const len = typeof p.getTotalLength === 'function' ? p.getTotalLength() : 600
      p.style.strokeDasharray = `${len}`
      p.style.strokeDashoffset = quality === 'static' ? '0' : `${len}`
      return len
    })

    if (quality === 'static' || !isVisible || !isPageVisible) return
    let rafId = 0

    const update = () => {
      rafId = 0
      const root = rootRef.current
      if (!root) return
      const rect = root.getBoundingClientRect()
      const vh = window.innerHeight || 800
      const p = Math.max(0, Math.min(1, (vh * 0.85 - rect.top) / (vh * 0.75 + rect.height * 0.5)))
      els.forEach((el, i) => {
        const len = lengths[i] ?? 600
        el.style.strokeDashoffset = `${(len * (1 - p)).toFixed(2)}`
      })
    }

    const onScroll = () => {
      if (!rafId) rafId = requestAnimationFrame(update)
    }

    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      if (rafId) cancelAnimationFrame(rafId)
    }
  }, [isPageVisible, isVisible, paths.length, quality])

  return (
    <div
      ref={rootRef}
      data-effect="scroll-driven-svg-drawing"
      data-effect-number="38"
      data-quality={quality}
      className={`relative ${className}`}
    >
      <svg viewBox={viewBox} role="img" aria-label={ariaLabel} className="h-auto w-full">
        {paths.map((d, i) => (
          <path
            key={i}
            ref={(el) => {
              pathRefs.current[i] = el
            }}
            d={d}
            fill="none"
            stroke={strokeColor}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            opacity={i === 0 ? 0.95 : 0.4}
          />
        ))}
      </svg>
    </div>
  )
}
