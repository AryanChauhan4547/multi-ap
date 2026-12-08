'use client'

import { type ReactNode } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { CSS_EASE, type BaseEffectProps } from '@/lib/motion'

export interface TaskCompletionMorphProps extends BaseEffectProps {
  completed: boolean
  label: ReactNode
  className?: string
}

/**
 * Effect 85 — Task Completion Morph
 * Ring-to-check SVG morph and crisp status transition when a real task completes.
 */
export function TaskCompletionMorph({
  completed,
  label,
  enabled = true,
  qualityOverride,
  className = '',
}: TaskCompletionMorphProps) {
  const { effectiveQuality } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality

  return (
    <span
      data-effect="task-completion-morph"
      data-effect-number="85"
      data-quality={quality}
      data-completed={completed ? 'true' : 'false'}
      className={`inline-flex items-center gap-2 ${className}`}
    >
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <circle
          cx="8"
          cy="8"
          r="6.25"
          stroke={completed ? '#10b981' : 'var(--ds-line-strong)'}
          strokeWidth="1.5"
          fill={completed ? 'rgba(16,185,129,0.14)' : 'transparent'}
          style={{
            transition: quality === 'static' ? 'none' : `all 240ms ${CSS_EASE.emilSnappy}`,
          }}
        />
        {completed && (
          <path
            d="M5 8.2L7 10.2L11.2 5.8"
            stroke="#10b981"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            pathLength={100}
            strokeDasharray={100}
            strokeDashoffset={0}
            style={{
              animation: quality === 'static' ? 'none' : `omniTaskCheck 260ms ${CSS_EASE.osmoExpo} both`,
            }}
          />
        )}
      </svg>
      <span
        className={`text-xs transition-colors ${
          completed ? 'text-[var(--ds-text-2)] line-through decoration-[var(--ds-line-strong)]' : 'text-[var(--ds-text)]'
        }`}
      >
        {label}
      </span>
      <style jsx>{`
        @keyframes omniTaskCheck {
          from {
            stroke-dashoffset: 100;
          }
          to {
            stroke-dashoffset: 0;
          }
        }
      `}</style>
    </span>
  )
}
