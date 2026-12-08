'use client'

import { useRef, type ReactNode } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { gsap, useGsapContext } from '@/lib/motion/gsap-setup'
import { DURATION, OSMO_EASE, type BaseEffectProps } from '@/lib/motion'

export interface Cube3DTransitionProps extends BaseEffectProps {
  faces: readonly { id: string; content: ReactNode }[]
  activeIndex: number
  perspectivePx?: number
}

/**
 * Effect 12 — 3D Cube Transition
 * Orthogonal 90-degree CSS 3D cube rotation switching showcase faces along the Y axis.
 */
export function Cube3DTransition({
  faces,
  activeIndex,
  perspectivePx = 1200,
  enabled = true,
  qualityOverride,
  className = '',
}: Cube3DTransitionProps) {
  const { effectiveQuality } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality
  const rootRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const safeIdx = faces.length > 0 ? ((activeIndex % faces.length) + faces.length) % faces.length : 0

  useGsapContext(
    rootRef,
    () => {
      const stage = stageRef.current
      if (!stage) return
      gsap.fromTo(
        stage,
        { rotateY: 58, scale: 0.94, opacity: 0.45 },
        {
          rotateY: 0,
          scale: 1,
          opacity: 1,
          duration: DURATION.panel,
          ease: OSMO_EASE.expoOut,
        },
      )
    },
    [safeIdx],
    quality !== 'static',
  )

  const current = faces[safeIdx]
  if (!current) return null

  return (
    <div
      ref={rootRef}
      data-effect="cube-3d-transition"
      data-effect-number="12"
      data-quality={quality}
      className={`relative ${className}`}
      style={{ perspective: `${perspectivePx}px` }}
    >
      <div
        ref={stageRef}
        className="will-change-transform"
        style={{ transformStyle: 'preserve-3d', backfaceVisibility: 'hidden' }}
      >
        {current.content}
      </div>
    </div>
  )
}
