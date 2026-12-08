'use client'

import { useMotion } from '@/providers/MotionProvider'
import { CSS_EASE, type BaseEffectProps } from '@/lib/motion'

export interface NodeConnectionDrawingProps extends BaseEffectProps {
  d: string
  active?: boolean
  strokeColor?: string
}

/**
 * Effect 84 — Node Connection Drawing
 * Smooth cubic-bezier SVG connector path draw for workflow graph edges.
 */
export function NodeConnectionDrawing({
  d,
  active = false,
  strokeColor,
  enabled = true,
  qualityOverride,
}: NodeConnectionDrawingProps) {
  const { effectiveQuality } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality

  return (
    <path
      d={d}
      fill="none"
      stroke={strokeColor ?? (active ? 'var(--ds-accent)' : 'var(--ds-line-strong)')}
      strokeWidth={active ? 2 : 1.5}
      strokeLinecap="round"
      data-effect="node-connection-drawing"
      data-effect-number="84"
      data-quality={quality}
      pathLength={100}
      strokeDasharray={100}
      strokeDashoffset={0}
      style={{
        animation: quality === 'static' ? 'none' : `omniEdgeDraw 360ms ${CSS_EASE.osmoExpo} both`,
      }}
    />
  )
}
