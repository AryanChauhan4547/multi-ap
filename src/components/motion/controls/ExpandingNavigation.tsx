'use client'

import { type ReactNode } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { CSS_EASE, type BaseEffectProps } from '@/lib/motion'

export interface ExpandingNavigationProps extends BaseEffectProps {
  open: boolean
  children: ReactNode
  className?: string
  id?: string
}

/**
 * Effect 71 — Expanding Navigation
 * Smooth CSS grid-template-rows choreography for responsive header/drawer panels.
 */
export function ExpandingNavigation({
  open,
  children,
  id,
  enabled = true,
  qualityOverride,
  className = '',
}: ExpandingNavigationProps) {
  const { effectiveQuality } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality

  return (
    <div
      id={id}
      data-effect="expanding-navigation"
      data-effect-number="71"
      data-quality={quality}
      data-open={open ? 'true' : 'false'}
      style={{
        display: 'grid',
        gridTemplateRows: open ? '1fr' : '0fr',
        opacity: open ? 1 : 0,
        transition:
          quality === 'static'
            ? 'none'
            : `grid-template-rows 320ms ${CSS_EASE.osmoExpo}, opacity 240ms ease`,
      }}
      aria-hidden={!open}
      className={className}
    >
      <div className="overflow-hidden">{children}</div>
    </div>
  )
}
