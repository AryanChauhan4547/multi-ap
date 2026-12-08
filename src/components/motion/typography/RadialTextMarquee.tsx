'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { useElementVisibility } from '../useElementVisibility'
import type { BaseEffectProps } from '@/lib/motion'

export interface RadialTextMarqueeProps extends BaseEffectProps {
  text: string
  sizePx?: number
}

/**
 * Effect 49 — Radial Text Marquee
 * Circular SVG textPath orbital stamp rotating steadily with hover deceleration and accessible pause toggle.
 */
export function RadialTextMarquee({
  text,
  sizePx = 128,
  enabled = true,
  qualityOverride,
  className = '',
}: RadialTextMarqueeProps) {
  const { effectiveQuality, isPageVisible } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality
  const pathId = useId().replace(/:/g, '')
  const rootRef = useRef<HTMLButtonElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const hoverRef = useRef(false)
  const [paused, setPaused] = useState(false)
  const isVisible = useElementVisibility(rootRef)

  useEffect(() => {
    if (quality === 'static' || paused || !isVisible || !isPageVisible) return
    const svg = svgRef.current
    if (!svg) return

    let angle = 0
    let rafId = 0

    const tick = () => {
      angle = (angle + (hoverRef.current ? 0.14 : 0.42)) % 360
      svg.style.transform = `rotate(${angle.toFixed(2)}deg)`
      rafId = requestAnimationFrame(tick)
    }

    rafId = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(rafId)
  }, [isPageVisible, isVisible, paused, quality])

  return (
    <button
      ref={rootRef}
      type="button"
      onClick={() => setPaused((p) => !p)}
      onPointerEnter={() => {
        hoverRef.current = true
      }}
      onPointerLeave={() => {
        hoverRef.current = false
      }}
      aria-label={`${text} (${paused || quality === 'static' ? 'paused' : 'rotating, click to pause'})`}
      data-effect="radial-text-marquee"
      data-effect-number="49"
      data-quality={quality}
      className={`inline-flex items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ds-accent)] ${className}`}
      style={{ width: sizePx, height: sizePx }}
    >
      <svg
        ref={svgRef}
        viewBox="0 0 120 120"
        className="h-full w-full will-change-transform"
      >
        <defs>
          <path
            id={`circle-${pathId}`}
            d="M 60, 60 m -42, 0 a 42,42 0 1,1 84,0 a 42,42 0 1,1 -84,0"
          />
        </defs>
        <text
          fill="currentColor"
          className="font-mono text-[9.5px] uppercase tracking-[0.22em]"
        >
          <textPath href={`#circle-${pathId}`}>{text}</textPath>
        </text>
      </svg>
    </button>
  )
}
