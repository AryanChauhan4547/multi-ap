'use client'

import { useRef, type ReactNode } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { gsap, useGsapContext } from '@/lib/motion/gsap-setup'
import { DURATION, OSMO_EASE, type BaseEffectProps } from '@/lib/motion'

export interface PaperFoldTransitionProps extends BaseEffectProps {
  open: boolean
  children: ReactNode
}

/**
 * Effect 17 — Paper Fold Transition
 * Hinged 3D origami rotateX unfold with dynamic crease shading for document presentation.
 */
export function PaperFoldTransition({
  open,
  children,
  enabled = true,
  qualityOverride,
  className = '',
}: PaperFoldTransitionProps) {
  const { effectiveQuality } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality
  const rootRef = useRef<HTMLDivElement>(null)
  const leafRef = useRef<HTMLDivElement>(null)
  const creaseRef = useRef<HTMLDivElement>(null)

  useGsapContext(
    rootRef,
    () => {
      const leaf = leafRef.current
      const crease = creaseRef.current
      if (!leaf || !open) return
      gsap.fromTo(
        leaf,
        { rotateX: -72, opacity: 0, transformOrigin: 'top center' },
        { rotateX: 0, opacity: 1, duration: DURATION.panel, ease: OSMO_EASE.expoOut },
      )
      if (crease) {
        gsap.fromTo(crease, { opacity: 0.35 }, { opacity: 0, duration: DURATION.panel, ease: OSMO_EASE.snappyOut })
      }
    },
    [open],
    quality !== 'static',
  )

  if (!open) return null

  return (
    <div
      ref={rootRef}
      data-effect="paper-fold-transition"
      data-effect-number="17"
      data-quality={quality}
      className={`relative ${className}`}
      style={{ perspective: '1100px' }}
    >
      <div
        ref={leafRef}
        className="relative will-change-transform"
        style={{ transformStyle: 'preserve-3d', backfaceVisibility: 'hidden' }}
      >
        {children}
        {quality !== 'static' && (
          <div
            ref={creaseRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-12 opacity-0"
            style={{
              background: 'linear-gradient(180deg, rgba(0,0,0,0.22) 0%, transparent 100%)',
            }}
          />
        )}
      </div>
    </div>
  )
}
