'use client'

import { useMotion } from '@/providers/MotionProvider'
import { CSS_EASE, type BaseEffectProps } from '@/lib/motion'

export interface LiveProgressRingProps extends BaseEffectProps {
  value: number
  max?: number
  size?: number
  strokeWidth?: number
  label?: string
  className?: string
}

/**
 * Effect 88 — Live Progress Ring
 * SVG circular progress arc smoothly interpolating genuine measured percentages.
 */
export function LiveProgressRing({
  value,
  max = 100,
  size = 44,
  strokeWidth = 3.5,
  label,
  enabled = true,
  qualityOverride,
  className = '',
}: LiveProgressRingProps) {
  const { effectiveQuality } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality

  const safeMax = max > 0 ? max : 100
  const pct = Math.max(0, Math.min(100, (value / safeMax) * 100))
  const r = (size - strokeWidth) / 2
  const circumference = 2 * Math.PI * r
  const offset = circumference * (1 - pct / 100)

  return (
    <div
      role="progressbar"
      aria-label={label ?? 'Progress'}
      aria-valuenow={Math.round(pct)}
      aria-valuemin={0}
      aria-valuemax={100}
      data-effect="live-progress-ring"
      data-effect-number="88"
      data-quality={quality}
      className={`relative inline-flex items-center justify-center ${className}`}
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--ds-line)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--ds-accent)"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{
            transition: quality === 'static' ? 'none' : `stroke-dashoffset 360ms ${CSS_EASE.osmoExpo}`,
          }}
        />
      </svg>
      <span className="absolute font-mono text-[10px] font-medium tabular-nums text-[var(--ds-text)]">
        {Math.round(pct)}%
      </span>
    </div>
  )
}
