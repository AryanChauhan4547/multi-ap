'use client'

import { useRef, useState } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { useElementVisibility } from '../useElementVisibility'
import { gsap, useGsapContext } from '@/lib/motion/gsap-setup'
import { DURATION, OSMO_EASE, type BaseEffectProps } from '@/lib/motion'

export interface MaskedTextRevealProps extends BaseEffectProps {
  lines: readonly string[]
  as?: 'h1' | 'h2' | 'h3' | 'p'
  /** Delay in seconds (GSAP units). Values above 5 are treated as milliseconds. */
  delay?: number
}

/**
 * Effect 41 — Masked Text Reveal
 * Signature Osmo line-by-line overflow-hidden baseline rise using power4.out easing.
 */
export function MaskedTextReveal({
  lines,
  as = 'h1',
  delay = 0,
  enabled = true,
  qualityOverride,
  className = '',
}: MaskedTextRevealProps) {
  const { effectiveQuality } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality
  const rootRef = useRef<HTMLDivElement>(null)
  const lineRefs = useRef<Array<HTMLSpanElement | null>>([])
  const isVisible = useElementVisibility(rootRef, '40px')
  const [hasRevealed, setHasRevealed] = useState(false)
  const Tag = as
  const delaySec = delay > 5 ? delay / 1000 : delay

  // Reveal once: never re-hide text when it scrolls out of view (render-phase derived state).
  if (isVisible && !hasRevealed) setHasRevealed(true)

  useGsapContext(
    rootRef,
    () => {
      if (!hasRevealed) return
      const els = lineRefs.current.filter((el): el is HTMLSpanElement => Boolean(el))
      if (els.length === 0) return
      const tween = gsap.from(els, {
        yPercent: 110,
        opacity: 0.01,
        duration: DURATION.editorial,
        stagger: 0.09,
        delay: delaySec,
        ease: OSMO_EASE.expoOut,
        clearProps: 'transform,opacity',
      })
      // Safety net: if the rAF ticker is throttled or stalls, never leave text hidden.
      const totalMs = (delaySec + DURATION.editorial + 0.09 * els.length) * 1000 + 600
      const fallback = window.setTimeout(() => {
        if (tween.progress() < 1) {
          tween.progress(1)
          gsap.set(els, { clearProps: 'transform,opacity' })
        }
      }, totalMs)
      return () => window.clearTimeout(fallback)
    },
    [delaySec, hasRevealed, lines.join('|')],
    quality !== 'static',
  )

  if (quality === 'static') {
    return (
      <Tag
        data-effect="masked-text-reveal"
        data-effect-number="41"
        data-quality="static"
        className={className}
      >
        {lines.join(' ')}
      </Tag>
    )
  }

  return (
    <div
      ref={rootRef}
      data-effect="masked-text-reveal"
      data-effect-number="41"
      data-quality={quality}
    >
      <Tag className={className} aria-label={lines.join(' ')}>
        {lines.map((line, i) => (
          <span key={i} aria-hidden="true" className="block overflow-hidden">
            <span
              ref={(el) => {
                lineRefs.current[i] = el
              }}
              className="block will-change-transform"
            >
              {line}
            </span>
          </span>
        ))}
      </Tag>
    </div>
  )
}
