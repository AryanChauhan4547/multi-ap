'use client'

import { useRef } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { useElementVisibility } from '../useElementVisibility'
import { gsap, useGsapContext } from '@/lib/motion/gsap-setup'
import { DURATION, OSMO_EASE, type BaseEffectProps } from '@/lib/motion'

export interface CharacterStaggerProps extends BaseEffectProps {
  text: string
  as?: 'h1' | 'h2' | 'h3' | 'span'
}

/**
 * Effect 42 — Character Stagger
 * Precision per-character vertical & opacity stagger preserving semantic aria-label accessibility.
 */
export function CharacterStagger({
  text,
  as = 'h2',
  enabled = true,
  qualityOverride,
  className = '',
}: CharacterStaggerProps) {
  const { effectiveQuality } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality
  const rootRef = useRef<HTMLDivElement>(null)
  const charRefs = useRef<Array<HTMLSpanElement | null>>([])
  const isVisible = useElementVisibility(rootRef, '40px')
  const Tag = as

  useGsapContext(
    rootRef,
    () => {
      if (!isVisible) return
      const els = charRefs.current.filter((el): el is HTMLSpanElement => Boolean(el))
      if (els.length === 0) return
      gsap.fromTo(
        els,
        { y: 18, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: DURATION.panel,
          stagger: 0.018,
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
        data-effect="character-stagger"
        data-effect-number="42"
        data-quality="static"
        className={className}
      >
        {text}
      </Tag>
    )
  }

  let cursor = 0
  const words = text.split(/(\s+)/)

  return (
    <div
      ref={rootRef}
      data-effect="character-stagger"
      data-effect-number="42"
      data-quality={quality}
      className="inline-block"
    >
      <Tag className={className} aria-label={text}>
        <span aria-hidden="true">
          {words.map((token, tIdx) => {
            if (/^\s+$/.test(token)) return <span key={`s-${tIdx}`}> </span>
            return (
              <span key={`w-${tIdx}`} className="inline-block whitespace-nowrap">
                {Array.from(token).map((ch) => {
                  const idx = cursor++
                  return (
                    <span
                      key={idx}
                      ref={(el) => {
                        charRefs.current[idx] = el
                      }}
                      className="inline-block will-change-transform"
                    >
                      {ch}
                    </span>
                  )
                })}
              </span>
            )
          })}
        </span>
      </Tag>
    </div>
  )
}
