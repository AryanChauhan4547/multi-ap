'use client'

import { useEffect, useRef, useState } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { useElementVisibility } from '../useElementVisibility'
import { gsap, useGsapContext } from '@/lib/motion/gsap-setup'
import { DURATION, OSMO_EASE, type BaseEffectProps } from '@/lib/motion'

export interface PerspectiveTextRotationProps extends BaseEffectProps {
  phrases: readonly string[]
  intervalMs?: number
}

/**
 * Effect 50 — Perspective Text Rotation
 * 3D vertical drum headline cycler rotating editorial phrases around an X-axis perspective cylinder.
 */
export function PerspectiveTextRotation({
  phrases,
  intervalMs = 3200,
  enabled = true,
  qualityOverride,
  className = '',
}: PerspectiveTextRotationProps) {
  const { effectiveQuality, isPageVisible } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality
  const rootRef = useRef<HTMLSpanElement>(null)
  const wordRef = useRef<HTMLSpanElement>(null)
  const [index, setIndex] = useState(0)
  const isVisible = useElementVisibility(rootRef)

  useEffect(() => {
    if (quality === 'static' || phrases.length <= 1 || !isVisible || !isPageVisible) return
    const timer = window.setInterval(() => {
      setIndex((i) => (i + 1) % phrases.length)
    }, intervalMs)
    return () => window.clearInterval(timer)
  }, [intervalMs, isPageVisible, isVisible, phrases.length, quality])

  useGsapContext(
    rootRef,
    () => {
      const el = wordRef.current
      if (!el) return
      gsap.fromTo(
        el,
        { rotateX: -72, y: 14, opacity: 0, transformOrigin: '50% 50% -18px' },
        { rotateX: 0, y: 0, opacity: 1, duration: DURATION.panel, ease: OSMO_EASE.expoOut },
      )
    },
    [index],
    quality !== 'static',
  )

  const current = phrases[index % Math.max(1, phrases.length)] ?? ''

  return (
    <span
      ref={rootRef}
      data-effect="perspective-text-rotation"
      data-effect-number="50"
      data-quality={quality}
      aria-live="polite"
      onClick={() => {
        if (phrases.length > 1) setIndex((i) => (i + 1) % phrases.length)
      }}
      className={`inline-block cursor-pointer align-bottom ${className}`}
      style={{ perspective: '700px' }}
    >
      <span
        ref={wordRef}
        className="inline-block will-change-transform"
        style={{ transformStyle: 'preserve-3d', backfaceVisibility: 'hidden' }}
      >
        {current}
      </span>
    </span>
  )
}
