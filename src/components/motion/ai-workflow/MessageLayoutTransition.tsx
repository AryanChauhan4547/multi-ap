'use client'

import { type ReactNode } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { CSS_EASE, type BaseEffectProps } from '@/lib/motion'

export interface MessageLayoutTransitionProps extends BaseEffectProps {
  children: ReactNode
  className?: string
}

/**
 * Effect 89 — Message Layout Transition
 * Subtle 8px upward entrance settle when new chat turns mount (zero scroll jitter).
 */
export function MessageLayoutTransition({
  children,
  enabled = true,
  qualityOverride,
  className = '',
}: MessageLayoutTransitionProps) {
  const { effectiveQuality } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality

  return (
    <div
      data-effect="message-layout-transition"
      data-effect-number="89"
      data-quality={quality}
      style={{
        animation: quality === 'static' ? 'none' : `omniMsgSettle 220ms ${CSS_EASE.emilSnappy} both`,
      }}
      className={className}
    >
      {children}
      <style jsx>{`
        @keyframes omniMsgSettle {
          from {
            opacity: 0;
            transform: translateY(8px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
      `}</style>
    </div>
  )
}
