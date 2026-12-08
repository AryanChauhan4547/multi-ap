'use client'

import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { ensureGsapPlugins, Flip } from '@/lib/motion/gsap-setup'
import { DURATION, OSMO_EASE, type BaseEffectProps } from '@/lib/motion'

export interface SharedElementMorphProps extends BaseEffectProps {
  layoutKey: string | number
  children: ReactNode
}

/**
 * Effect 19 — Shared Element Morph
 * GSAP Flip layout geometry interpolation between shared `[data-flip-id]` elements across views.
 */
export function SharedElementMorph({
  layoutKey,
  children,
  enabled = true,
  qualityOverride,
  className = '',
}: SharedElementMorphProps) {
  const { effectiveQuality } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality
  const containerRef = useRef<HTMLDivElement>(null)
  const flipStateRef = useRef<Flip.FlipState | null>(null)
  const prevKeyRef = useRef<string | number>(layoutKey)

  useLayoutEffect(() => {
    if (quality === 'static') return
    if (!ensureGsapPlugins()) return
    const container = containerRef.current
    if (!container) return

    const targets = container.querySelectorAll('[data-flip-id]')
    if (prevKeyRef.current !== layoutKey && flipStateRef.current && targets.length > 0) {
      Flip.from(flipStateRef.current, {
        targets,
        duration: DURATION.panel * 0.85,
        ease: OSMO_EASE.expoOut,
        absolute: false,
        simple: true,
      })
    }
    prevKeyRef.current = layoutKey
    if (targets.length > 0) {
      flipStateRef.current = Flip.getState(targets)
    }
  }, [layoutKey, quality])

  return (
    <div
      ref={containerRef}
      data-effect="shared-element-morph"
      data-effect-number="19"
      data-quality={quality}
      className={className}
    >
      {children}
    </div>
  )
}
