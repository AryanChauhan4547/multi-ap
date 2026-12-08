'use client'

import { type ReactNode } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { CSS_EASE, type BaseEffectProps } from '@/lib/motion'

export interface ContextualPopoverMorphProps extends BaseEffectProps {
  open: boolean
  children: ReactNode
  origin?: 'top' | 'bottom' | 'left' | 'right'
  className?: string
}

/**
 * Effect 77 — Contextual Popover Morph
 * Anchor-aware floating popover expanding smoothly from its trigger edge.
 */
export function ContextualPopoverMorph({
  open,
  children,
  origin = 'bottom',
  enabled = true,
  qualityOverride,
  className = '',
}: ContextualPopoverMorphProps) {
  const { effectiveQuality } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality

  if (!open) return null

  const transformOriginMap = {
    top: 'bottom center',
    bottom: 'top center',
    left: 'center right',
    right: 'center left',
  } as const

  return (
    <div
      data-effect="contextual-popover-morph"
      data-effect-number="77"
      data-quality={quality}
      style={{
        transformOrigin: transformOriginMap[origin],
        animation: quality === 'static' ? 'none' : `omniContextMorph 180ms ${CSS_EASE.emilSnappy} both`,
      }}
      className={className}
    >
      {children}
      <style jsx>{`
        @keyframes omniContextMorph {
          from {
            opacity: 0;
            transform: scale(0.95);
          }
          to {
            opacity: 1;
            transform: scale(1);
          }
        }
      `}</style>
    </div>
  )
}
