'use client'

import { useMotion } from '@/providers/MotionProvider'
import { CSS_EASE, type BaseEffectProps } from '@/lib/motion'

export interface MorphingMenuIconProps extends BaseEffectProps {
  open: boolean
  size?: number
  className?: string
}

/**
 * Effect 72 — Morphing Menu Icon
 * SVG hamburger-to-close line morph with synchronized midpoint collapse and rotation.
 */
export function MorphingMenuIcon({
  open,
  size = 18,
  enabled = true,
  qualityOverride,
  className = '',
}: MorphingMenuIconProps) {
  const { effectiveQuality } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality
  const t = quality === 'static' ? 'none' : `transform 240ms ${CSS_EASE.emilSnappy}, opacity 180ms ease`

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden="true"
      data-effect="morphing-menu-icon"
      data-effect-number="72"
      data-quality={quality}
      data-open={open ? 'true' : 'false'}
      className={className}
    >
      <line
        x1="3"
        y1="5"
        x2="17"
        y2="5"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        style={{
          transformOrigin: '10px 10px',
          transform: open ? 'translateY(5px) rotate(45deg)' : 'none',
          transition: t,
        }}
      />
      <line
        x1="3"
        y1="10"
        x2="17"
        y2="10"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        style={{
          transformOrigin: '10px 10px',
          transform: open ? 'scaleX(0)' : 'scaleX(1)',
          opacity: open ? 0 : 1,
          transition: t,
        }}
      />
      <line
        x1="3"
        y1="15"
        x2="17"
        y2="15"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        style={{
          transformOrigin: '10px 10px',
          transform: open ? 'translateY(-5px) rotate(-45deg)' : 'none',
          transition: t,
        }}
      />
    </svg>
  )
}
