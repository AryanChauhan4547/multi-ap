'use client'

import { useRef } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { useElementVisibility } from '../useElementVisibility'
import { gsap, useGsapContext } from '@/lib/motion/gsap-setup'
import { DURATION, OSMO_EASE, type BaseEffectProps } from '@/lib/motion'

export interface TextOutlineDrawProps extends BaseEffectProps {
  text: string
  fontSize?: number
  align?: 'center' | 'left'
}

/**
 * Effect 48 — Text Outline Drawing
 * SVG stroked typographic wordmark drawing its perimeter outline before settling into solid fill.
 */
export function TextOutlineDraw({
  text,
  fontSize = 54,
  align = 'center',
  enabled = true,
  qualityOverride,
  className = '',
}: TextOutlineDrawProps) {
  const { effectiveQuality } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality
  const rootRef = useRef<HTMLDivElement>(null)
  const textRef = useRef<SVGTextElement>(null)
  const isVisible = useElementVisibility(rootRef, '40px')

  useGsapContext(
    rootRef,
    () => {
      if (!isVisible || !textRef.current) return
      const el = textRef.current
      const tl = gsap.timeline()
      tl.fromTo(
        el,
        { strokeDasharray: 480, strokeDashoffset: 480, fillOpacity: 0 },
        { strokeDashoffset: 0, duration: DURATION.cinematic, ease: OSMO_EASE.expoOut },
      ).to(
        el,
        { fillOpacity: 1, duration: DURATION.ui, ease: OSMO_EASE.snappyOut },
        '-=0.35',
      )
    },
    [isVisible, text],
    quality !== 'static',
  )

  const width = Math.max(align === 'left' ? 100 : 240, Math.round(text.length * fontSize * 0.72))
  const height = Math.round(fontSize * 1.45)

  return (
    <div
      ref={rootRef}
      data-effect="text-outline-drawing"
      data-effect-number="48"
      data-quality={quality}
      className={`inline-block ${className}`}
    >
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={text}
        className="h-auto max-w-full overflow-visible"
      >
        <text
          ref={textRef}
          x={align === 'left' ? '0' : '50%'}
          y="55%"
          dominantBaseline="middle"
          textAnchor={align === 'left' ? 'start' : 'middle'}
          fill="currentColor"
          fillOpacity={quality === 'static' ? 1 : 0}
          stroke="currentColor"
          strokeWidth={1.35}
          style={{
            fontFamily: 'var(--font-inter), Inter, sans-serif',
            fontSize,
            fontWeight: 700,
            letterSpacing: '-0.03em',
          }}
        >
          {text}
        </text>
      </svg>
    </div>
  )
}
