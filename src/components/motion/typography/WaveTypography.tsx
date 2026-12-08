'use client'

import { useEffect, useRef } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { useElementVisibility } from '../useElementVisibility'
import type { BaseEffectProps } from '@/lib/motion'

export interface WaveTypographyProps extends BaseEffectProps {
  text: string
  as?: 'h2' | 'h3' | 'span'
  amplitudePx?: number
}

/**
 * Effect 46 — Wave Typography
 * Smooth sinusoidal phase-shifted baseline wave across display characters; pauses offscreen.
 */
export function WaveTypography({
  text,
  as = 'h2',
  amplitudePx = 5,
  enabled = true,
  intensity = 0.8,
  qualityOverride,
  className = '',
}: WaveTypographyProps) {
  const { effectiveQuality, isPageVisible } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality
  const rootRef = useRef<HTMLDivElement>(null)
  const charRefs = useRef<Array<HTMLSpanElement | null>>([])
  const isVisible = useElementVisibility(rootRef)
  const Tag = as

  useEffect(() => {
    if (quality === 'static' || !isVisible || !isPageVisible) return
    let rafId = 0
    let phase = 0
    const amp = amplitudePx * intensity * (quality === 'full' ? 1 : 0.6)

    const tick = () => {
      phase += 0.055
      for (let i = 0; i < charRefs.current.length; i += 1) {
        const el = charRefs.current[i]
        if (!el) continue
        const y = Math.sin(phase + i * 0.42) * amp
        el.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0)`
      }
      rafId = requestAnimationFrame(tick)
    }

    rafId = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(rafId)
  }, [amplitudePx, intensity, isPageVisible, isVisible, quality, text])

  if (quality === 'static') {
    return (
      <Tag
        data-effect="wave-typography"
        data-effect-number="46"
        data-quality="static"
        className={className}
      >
        {text}
      </Tag>
    )
  }

  return (
    <div
      ref={rootRef}
      data-effect="wave-typography"
      data-effect-number="46"
      data-quality={quality}
      className="inline-block"
    >
      <Tag className={className} aria-label={text}>
        <span aria-hidden="true">
          {Array.from(text).map((ch, i) => (
            <span
              key={i}
              ref={(el) => {
                charRefs.current[i] = el
              }}
              className="inline-block will-change-transform"
            >
              {ch === ' ' ? '\u00A0' : ch}
            </span>
          ))}
        </span>
      </Tag>
    </div>
  )
}
