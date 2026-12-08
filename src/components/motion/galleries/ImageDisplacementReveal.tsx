'use client'

import { useId, useRef, type ReactNode } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { gsap, useGsapContext } from '@/lib/motion/gsap-setup'
import { DURATION, OSMO_EASE, type BaseEffectProps } from '@/lib/motion'

export interface ImageDisplacementRevealProps extends BaseEffectProps {
  children: ReactNode
  revealKey?: string | number
  className?: string
}

/**
 * Effect 62 — Image Displacement Reveal
 * SVG feTurbulence displacement + directional clip wipe settling rapidly into crisp photography.
 */
export function ImageDisplacementReveal({
  children,
  revealKey = 'default',
  enabled = true,
  qualityOverride,
  className = '',
}: ImageDisplacementRevealProps) {
  const { effectiveQuality } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality
  const uid = useId().replace(/:/g, '')
  const filterId = `disp-reveal-${uid}`

  const rootRef = useRef<HTMLDivElement>(null)
  const targetRef = useRef<HTMLDivElement>(null)
  const dispRef = useRef<SVGFEDisplacementMapElement>(null)

  useGsapContext(
    rootRef,
    () => {
      const target = targetRef.current
      if (!target) return
      const state = { scale: quality === 'full' ? 22 : 12 }
      gsap.fromTo(
        target,
        { clipPath: 'inset(12% 0% 0% 0%)', opacity: 0.72 },
        { clipPath: 'inset(0% 0% 0% 0%)', opacity: 1, duration: DURATION.editorial, ease: OSMO_EASE.expoOut },
      )
      if (dispRef.current) {
        gsap.to(state, {
          scale: 0,
          duration: DURATION.editorial,
          ease: OSMO_EASE.expoOut,
          onUpdate: () => {
            dispRef.current?.setAttribute('scale', state.scale.toFixed(1))
          },
        })
      }
    },
    [quality, revealKey],
    quality !== 'static',
  )

  return (
    <div
      ref={rootRef}
      data-effect="image-displacement-reveal"
      data-effect-number="62"
      data-quality={quality}
      className={`relative overflow-hidden ${className}`}
    >
      {quality !== 'static' && (
        <svg className="pointer-events-none absolute h-0 w-0" aria-hidden="true">
          <defs>
            <filter id={filterId}>
              <feTurbulence type="fractalNoise" baseFrequency="0.025" numOctaves="2" result="noise" />
              <feDisplacementMap ref={dispRef} in="SourceGraphic" in2="noise" scale="0" />
            </filter>
          </defs>
        </svg>
      )}
      <div
        ref={targetRef}
        style={quality !== 'static' ? { filter: `url(#${filterId})` } : undefined}
      >
        {children}
      </div>
    </div>
  )
}
