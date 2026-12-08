'use client'

import { type ReactNode } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import type { BaseEffectProps } from '@/lib/motion'

export interface StreamingTextRevealProps extends BaseEffectProps {
  streaming: boolean
  children: ReactNode
  className?: string
}

/**
 * Effect 81 — Streaming Text Reveal
 * Subtle live caret & soft reveal active strictly while streaming === true (zero idle animation).
 */
export function StreamingTextReveal({
  streaming,
  children,
  enabled = true,
  qualityOverride,
  className = '',
}: StreamingTextRevealProps) {
  const { effectiveQuality } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality

  return (
    <div
      data-effect="streaming-text-reveal"
      data-effect-number="81"
      data-quality={quality}
      data-streaming={streaming ? 'true' : 'false'}
      aria-live="polite"
      className={`relative ${className}`}
    >
      {children}
      {streaming && (
        <span
          aria-hidden="true"
          style={{
            animation: quality === 'static' ? 'none' : 'omniStreamCaret 900ms steps(2, start) infinite',
          }}
          className="ml-1 inline-block h-3.5 w-1.5 translate-y-[2px] rounded-[1px] bg-[var(--ds-accent)]"
        />
      )}
      <style jsx>{`
        @keyframes omniStreamCaret {
          0%,
          100% {
            opacity: 1;
          }
          50% {
            opacity: 0.2;
          }
        }
      `}</style>
    </div>
  )
}
