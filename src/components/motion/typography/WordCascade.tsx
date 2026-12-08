'use client'

import { useRef } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { useElementVisibility } from '../useElementVisibility'
import { gsap, useGsapContext } from '@/lib/motion/gsap-setup'
import { DURATION, OSMO_EASE, type BaseEffectProps } from '@/lib/motion'

export interface WordCascadeProps extends BaseEffectProps {
  text: string
  as?: 'p' | 'h2' | 'h3' | 'div'
}

/**
 * Effect 43 — Word Cascade
 * Editorial word-by-word masked cascade with subtle baseline rotation settle.
 */
export function WordCascade({
  text,
  as = 'p',
  enabled = true,
  qualityOverride,
  className = '',
}: WordCascadeProps) {
  const { effectiveQuality } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality
  const rootRef = useRef<HTMLDivElement>(null)
  const wordRefs = useRef<Array<HTMLSpanElement | null>>([])
  const isVisible = useElementVisibility(rootRef, '40px')
  const Tag = as
  const words = text.split(/\s+/).filter(Boolean)

  useGsapContext(
    rootRef,
    () => {
      if (!isVisible) return
      const els = wordRefs.current.filter((el): el is HTMLSpanElement => Boolean(el))
      if (els.length === 0) return
      gsap.fromTo(
        els,
        { yPercent: 105, rotate: 2, opacity: 0 },
        {
          yPercent: 0,
          rotate: 0,
          opacity: 1,
          duration: DURATION.panel,
          stagger: 0.032,
          ease: OSMO_EASE.expoOut,
        },
      )
    },
    [isVisible, text],
    quality !== 'static',
  )

  if (quality === 'static') {
    return (
      <Tag
        data-effect="word-cascade"
        data-effect-number="43"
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
      data-effect="word-cascade"
      data-effect-number="43"
      data-quality={quality}
    >
      <Tag className={className} aria-label={text}>
        <span aria-hidden="true">
          {words.map((word, i) => (
            <span key={i} className="mr-[0.28em] inline-block overflow-hidden align-bottom">
              <span
                ref={(el) => {
                  wordRefs.current[i] = el
                }}
                className="inline-block will-change-transform"
              >
                {word}
              </span>
            </span>
          ))}
        </span>
      </Tag>
    </div>
  )
}
