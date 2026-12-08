'use client'

import { useMotion } from '@/providers/MotionProvider'
import { CSS_EASE, type BaseEffectProps } from '@/lib/motion'

export interface ChartBarPoint {
  label: string
  value: number
}

export interface AnimatedChartMorphProps extends BaseEffectProps {
  points: readonly ChartBarPoint[]
  heightPx?: number
  className?: string
  ariaLabel?: string
}

/**
 * Effect 91 — Animated Chart Morph
 * Smooth SVG bar height interpolation when Data Lab or Usage datasets update.
 */
export function AnimatedChartMorph({
  points,
  heightPx = 120,
  ariaLabel = 'Dataset chart',
  enabled = true,
  qualityOverride,
  className = '',
}: AnimatedChartMorphProps) {
  const { effectiveQuality } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality

  const maxVal = Math.max(1, ...points.map((p) => p.value))

  return (
    <div
      role="img"
      aria-label={ariaLabel}
      data-effect="animated-chart-morph"
      data-effect-number="91"
      data-quality={quality}
      className={`rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-3 ${className}`}
    >
      <div className="flex items-end gap-2" style={{ height: heightPx }}>
        {points.map((pt) => {
          const pct = Math.max(4, Math.min(100, (pt.value / maxVal) * 100))
          return (
            <div key={pt.label} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
              <div className="relative flex w-full flex-1 items-end overflow-hidden rounded bg-[var(--ds-panel-2)]">
                <div
                  style={{
                    height: `${pct.toFixed(1)}%`,
                    transition: quality === 'static' ? 'none' : `height 420ms ${CSS_EASE.osmoExpo}`,
                  }}
                  className="w-full rounded bg-[var(--ds-accent)]/80"
                />
              </div>
              <span className="truncate font-mono text-[10px] text-[var(--ds-text-3)]">{pt.label}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
