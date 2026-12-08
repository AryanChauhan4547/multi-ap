'use client'

import { useRef, type ReactNode } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { gsap, useGsapContext } from '@/lib/motion/gsap-setup'
import { DURATION, OSMO_EASE, type BaseEffectProps } from '@/lib/motion'

export interface CircularIrisTransitionProps extends BaseEffectProps {
  open: boolean
  originXPercent?: number
  originYPercent?: number
  children: ReactNode
}

/**
 * Effect 16 — Circular Iris Transition
 * Radial clip-path circle expansion anchored to trigger coordinates.
 */
export function CircularIrisTransition({
  open,
  originXPercent = 50,
  originYPercent = 50,
  children,
  enabled = true,
  qualityOverride,
  className = '',
}: CircularIrisTransitionProps) {
  const { effectiveQuality } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality
  const rootRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)

  useGsapContext(
    rootRef,
    () => {
      const panel = panelRef.current
      if (!panel) return
      const ox = `${Math.max(0, Math.min(100, originXPercent))}%`
      const oy = `${Math.max(0, Math.min(100, originYPercent))}%`
      if (open) {
        gsap.fromTo(
          panel,
          { clipPath: `circle(0% at ${ox} ${oy})`, opacity: 0.6 },
          {
            clipPath: `circle(150% at ${ox} ${oy})`,
            opacity: 1,
            duration: DURATION.panel,
            ease: OSMO_EASE.expoOut,
          },
        )
      }
    },
    [open, originXPercent, originYPercent],
    quality !== 'static',
  )

  if (!open) return null

  return (
    <div
      ref={rootRef}
      data-effect="circular-iris-transition"
      data-effect-number="16"
      data-quality={quality}
      className={`relative ${className}`}
    >
      <div ref={panelRef} className="will-change-[clip-path,opacity]">
        {children}
      </div>
    </div>
  )
}
