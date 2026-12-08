'use client'

import { useRef, type ReactNode } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { gsap, useGsapContext } from '@/lib/motion/gsap-setup'
import { DURATION, OSMO_EASE, type BaseEffectProps } from '@/lib/motion'

export interface PerspectiveZoomTransitionProps extends BaseEffectProps {
  activeKey: string | number
  children: ReactNode
}

/**
 * Effect 18 — Perspective Zoom Transition
 * Z-axis depth approach with subtle pitch settle for project detail openings.
 */
export function PerspectiveZoomTransition({
  activeKey,
  children,
  enabled = true,
  qualityOverride,
  className = '',
}: PerspectiveZoomTransitionProps) {
  const { effectiveQuality } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality
  const rootRef = useRef<HTMLDivElement>(null)
  const innerRef = useRef<HTMLDivElement>(null)

  useGsapContext(
    rootRef,
    () => {
      const el = innerRef.current
      if (!el) return
      gsap.fromTo(
        el,
        { z: -120, scale: 0.92, rotateX: 8, opacity: 0 },
        {
          z: 0,
          scale: 1,
          rotateX: 0,
          opacity: 1,
          duration: DURATION.panel,
          ease: OSMO_EASE.expoOut,
        },
      )
    },
    [activeKey],
    quality !== 'static',
  )

  return (
    <div
      ref={rootRef}
      data-effect="perspective-zoom-transition"
      data-effect-number="18"
      data-quality={quality}
      className={`relative ${className}`}
      style={{ perspective: '1000px' }}
    >
      <div ref={innerRef} className="will-change-transform" style={{ transformStyle: 'preserve-3d' }}>
        {children}
      </div>
    </div>
  )
}
