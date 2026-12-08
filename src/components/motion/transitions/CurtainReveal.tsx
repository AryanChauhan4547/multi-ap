'use client'

import { useRef, type ReactNode } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { gsap, useGsapContext } from '@/lib/motion/gsap-setup'
import { DURATION, OSMO_EASE, type BaseEffectProps } from '@/lib/motion'

export interface CurtainRevealProps extends BaseEffectProps {
  activeKey: string | number
  children: ReactNode
  curtainColor?: string
}

/**
 * Effect 11 — Curtain Reveal
 * Dual-panel Osmo editorial curtain sweep (power4.inOut) triggered on activeKey change.
 */
export function CurtainReveal({
  activeKey,
  children,
  curtainColor = 'var(--ds-accent)',
  enabled = true,
  qualityOverride,
  className = '',
}: CurtainRevealProps) {
  const { effectiveQuality } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality
  const rootRef = useRef<HTMLDivElement>(null)
  const leftRef = useRef<HTMLDivElement>(null)
  const rightRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const mountedKeyRef = useRef<string | number>(activeKey)

  useGsapContext(
    rootRef,
    () => {
      if (mountedKeyRef.current === activeKey) return
      mountedKeyRef.current = activeKey
      const left = leftRef.current
      const right = rightRef.current
      const content = contentRef.current
      if (!left || !right || !content) return

      const tl = gsap.timeline()
      tl.set([left, right], { scaleX: 0, opacity: 1 })
        .to([left, right], {
          scaleX: 1,
          duration: DURATION.ui * 0.72,
          ease: OSMO_EASE.editorialInOut,
        })
        .fromTo(
          content,
          { opacity: 0.3, y: 10 },
          { opacity: 1, y: 0, duration: DURATION.ui, ease: OSMO_EASE.expoOut },
          '-=0.06',
        )
        .to(
          [left, right],
          {
            scaleX: 0,
            duration: DURATION.panel * 0.78,
            ease: OSMO_EASE.expoOut,
            onComplete: () => {
              gsap.set([left, right], { opacity: 0 })
            },
          },
          '-=0.22',
        )
    },
    [activeKey],
    quality !== 'static',
  )

  return (
    <div
      ref={rootRef}
      data-effect="curtain-reveal"
      data-effect-number="11"
      data-quality={quality}
      className={`relative overflow-hidden ${className}`}
    >
      <div ref={contentRef}>{children}</div>
      {quality !== 'static' && (
        <>
          <div
            ref={leftRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 z-20 w-1/2 origin-left opacity-0 will-change-transform"
            style={{ backgroundColor: curtainColor }}
          />
          <div
            ref={rightRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 z-20 w-1/2 origin-right opacity-0 will-change-transform"
            style={{ backgroundColor: curtainColor }}
          />
        </>
      )}
    </div>
  )
}
