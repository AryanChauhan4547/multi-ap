'use client'

import { useRef, type ReactNode } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { useElementVisibility } from '../useElementVisibility'
import { gsap, useGsapContext } from '@/lib/motion/gsap-setup'
import { DURATION, OSMO_EASE, type BaseEffectProps } from '@/lib/motion'

export interface MaskedWindowRevealProps extends BaseEffectProps {
  children: ReactNode
  triggerKey?: string | number
}

/**
 * Effect 15 — Masked Window Reveal
 * Architectural inset clip-path aperture opening with subtle inner counter-scale.
 */
export function MaskedWindowReveal({
  children,
  triggerKey = 'default',
  enabled = true,
  qualityOverride,
  className = '',
}: MaskedWindowRevealProps) {
  const { effectiveQuality } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality
  const rootRef = useRef<HTMLDivElement>(null)
  const frameRef = useRef<HTMLDivElement>(null)
  const innerRef = useRef<HTMLDivElement>(null)
  const isVisible = useElementVisibility(rootRef, '60px')

  useGsapContext(
    rootRef,
    () => {
      if (!isVisible || !frameRef.current || !innerRef.current) return
      gsap.fromTo(
        frameRef.current,
        { clipPath: 'inset(4% 2% 4% 2% round 16px)' },
        {
          clipPath: 'inset(0% 0% 0% 0% round 16px)',
          duration: DURATION.editorial,
          ease: OSMO_EASE.expoOut,
        },
      )
      gsap.fromTo(
        innerRef.current,
        { scale: 1.015 },
        { scale: 1, duration: DURATION.editorial, ease: OSMO_EASE.expoOut },
      )
    },
    [isVisible, triggerKey],
    quality !== 'static',
  )

  return (
    <div
      ref={rootRef}
      data-effect="masked-window-reveal"
      data-effect-number="15"
      data-quality={quality}
      className={`relative ${className}`}
    >
      <div ref={frameRef} className="overflow-hidden rounded-2xl">
        <div ref={innerRef} className="will-change-transform">
          {children}
        </div>
      </div>
    </div>
  )
}
