'use client'

import { useMotion } from '@/providers/MotionProvider'
import { CSS_EASE, type BaseEffectProps } from '@/lib/motion'

export interface SuccessCheckmarkDrawProps extends BaseEffectProps {
  visible: boolean
  label?: string
  size?: number
  className?: string
}

/**
 * Effect 100 — Success Checkmark Drawing
 * Crisp SVG stroke-dashoffset circle and checkmark draw confirming genuine saved/completed operations.
 */
export function SuccessCheckmarkDraw({
  visible,
  label,
  size = 18,
  enabled = true,
  qualityOverride,
  className = '',
}: SuccessCheckmarkDrawProps) {
  const { effectiveQuality } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality

  if (!visible) return null

  return (
    <span
      role="status"
      aria-live="polite"
      data-effect="success-checkmark-drawing"
      data-effect-number="100"
      data-quality={quality}
      className={`inline-flex items-center gap-1.5 text-emerald-500 ${className}`}
    >
      <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <circle
          cx="10"
          cy="10"
          r="8"
          stroke="currentColor"
          strokeWidth="1.6"
          pathLength={100}
          strokeDasharray={100}
          strokeDashoffset={0}
          style={{
            animation: quality === 'static' ? 'none' : `omniSuccessStroke 360ms ${CSS_EASE.osmoExpo} both`,
          }}
        />
        <path
          d="M6.5 10.2L8.9 12.6L13.8 7.5"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
          pathLength={100}
          strokeDasharray={100}
          strokeDashoffset={0}
          style={{
            animation: quality === 'static' ? 'none' : `omniSuccessStroke 260ms ${CSS_EASE.osmoExpo} 120ms both`,
          }}
        />
      </svg>
      {label && <span className="text-xs font-medium text-[var(--ds-text)]">{label}</span>}
      <style jsx>{`
        @keyframes omniSuccessStroke {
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
