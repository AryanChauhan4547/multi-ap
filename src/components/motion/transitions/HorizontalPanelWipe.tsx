'use client'

import { useRef, type ReactNode } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { gsap, useGsapContext } from '@/lib/motion/gsap-setup'
import { DURATION, OSMO_EASE, type BaseEffectProps } from '@/lib/motion'

export interface HorizontalPanelWipeProps extends BaseEffectProps {
  activeKey: string | number
  direction?: 'left' | 'right'
  children: ReactNode
}

/**
 * Effect 20 — Horizontal Panel Wipe
 * Directional horizontal clip-path & parallax slide for contextual workspace subviews.
 */
export function HorizontalPanelWipe({
  activeKey,
  direction = 'right',
  children,
  enabled = true,
  qualityOverride,
  className = '',
}: HorizontalPanelWipeProps) {
  const { effectiveQuality } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality
  const rootRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const firstMountRef = useRef(true)

  useGsapContext(
    rootRef,
    () => {
      if (firstMountRef.current) {
        firstMountRef.current = false
        return
      }
      const panel = panelRef.current
      if (!panel) return
      const fromClip = direction === 'right' ? 'inset(0% 0% 0% 100%)' : 'inset(0% 100% 0% 0%)'
      const fromX = direction === 'right' ? 28 : -28

      gsap.fromTo(
        panel,
        { clipPath: fromClip, x: fromX, opacity: 0.6 },
        {
          clipPath: 'inset(0% 0% 0% 0%)',
          x: 0,
          opacity: 1,
          duration: DURATION.ui,
          ease: OSMO_EASE.snappyOut,
        },
      )
    },
    [activeKey, direction],
    quality !== 'static',
  )

  return (
    <div
      ref={rootRef}
      data-effect="horizontal-panel-wipe"
      data-effect-number="20"
      data-quality={quality}
      className={`relative overflow-hidden ${className}`}
    >
      <div ref={panelRef} className="will-change-[clip-path,transform]">
        {children}
      </div>
    </div>
  )
}
