'use client'

import { type ReactNode } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { CSS_EASE, type BaseEffectProps } from '@/lib/motion'

export interface SkeletonToContentProps extends BaseEffectProps {
  loading: boolean
  skeleton: ReactNode
  children: ReactNode
  className?: string
}

/**
 * Effect 95 — Skeleton-to-Content Transition
 * Zero-layout-shift crossfade replacing skeleton placeholders when real data arrives.
 */
export function SkeletonToContent({
  loading,
  skeleton,
  children,
  enabled = true,
  qualityOverride,
  className = '',
}: SkeletonToContentProps) {
  const { effectiveQuality } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality

  return (
    <div
      aria-busy={loading}
      data-effect="skeleton-to-content-transition"
      data-effect-number="95"
      data-quality={quality}
      data-loading={loading ? 'true' : 'false'}
      className={className}
    >
      {loading ? (
        <div className={quality === 'static' ? '' : 'animate-pulse'}>{skeleton}</div>
      ) : (
        <div
          style={{
            animation: quality === 'static' ? 'none' : `omniContentFade 240ms ${CSS_EASE.emilSnappy} both`,
          }}
        >
          {children}
        </div>
      )}
      <style jsx>{`
        @keyframes omniContentFade {
          from {
            opacity: 0;
            transform: translateY(4px);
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
