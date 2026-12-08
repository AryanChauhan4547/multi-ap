'use client'

import { type ReactNode } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { type PresencePhase } from '@/lib/motion/presence'
import { CSS_EASE, type BaseEffectProps } from '@/lib/motion'

export interface CommandPaletteRevealProps extends BaseEffectProps {
  children: ReactNode
  phase?: PresencePhase
  className?: string
}

/**
 * Effect 76 / MOTION-0117 — Command Palette Reveal
 * 3D perspective drop-in open and crisp reverse fold-out close choreography.
 */
export function CommandPaletteReveal({
  children,
  phase = 'entered',
  enabled = true,
  qualityOverride,
  className = '',
}: CommandPaletteRevealProps) {
  const { effectiveQuality } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality
  const isExiting = phase === 'exiting'

  const anim =
    quality === 'static'
      ? 'none'
      : isExiting
        ? `omniPaletteClose 185ms ${CSS_EASE.emilQuick} both`
        : `omniPaletteReveal 240ms ${CSS_EASE.osmoExpo} both`

  return (
    <div
      data-effect="command-palette-reveal"
      data-effect-number="76"
      data-motion-id="MOTION-0117"
      data-state={phase}
      data-quality={quality}
      style={{
        perspective: '1000px',
        animation: anim,
      }}
      className={className}
    >
      {children}
      <style jsx>{`
        @keyframes omniPaletteReveal {
          from {
            opacity: 0;
            transform: translateY(-12px) scale(0.955) rotateX(4deg);
          }
          to {
            opacity: 1;
            transform: translateY(0) scale(1) rotateX(0deg);
          }
        }
        @keyframes omniPaletteClose {
          from {
            opacity: 1;
            transform: translateY(0) scale(1) rotateX(0deg);
          }
          to {
            opacity: 0;
            transform: translateY(-8px) scale(0.96) rotateX(3deg);
          }
        }
      `}</style>
    </div>
  )
}
