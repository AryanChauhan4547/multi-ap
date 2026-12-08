'use client'

import { useMotion } from '@/providers/MotionProvider'
import type { BaseEffectProps } from '@/lib/motion'

export interface WorkflowSignalPropagationProps extends BaseEffectProps {
  running: boolean
  orientation?: 'horizontal' | 'vertical'
  className?: string
}

/**
 * Effect 83 — Workflow Signal Propagation
 * Traveling signal packet along SVG connectors strictly while a workflow step is running.
 */
export function WorkflowSignalPropagation({
  running,
  orientation = 'horizontal',
  enabled = true,
  qualityOverride,
  className = '',
}: WorkflowSignalPropagationProps) {
  const { effectiveQuality } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality

  const isHorizontal = orientation === 'horizontal'
  const w = isHorizontal ? 48 : 16
  const h = isHorizontal ? 16 : 36
  const d = isHorizontal ? 'M 2 8 L 46 8' : 'M 8 2 L 8 34'

  return (
    <svg
      width={w}
      height={h}
      viewBox={`0 0 ${w} ${h}`}
      fill="none"
      aria-hidden="true"
      data-effect="workflow-signal-propagation"
      data-effect-number="83"
      data-quality={quality}
      data-running={running ? 'true' : 'false'}
      className={className}
    >
      <path d={d} stroke="var(--ds-line-strong)" strokeWidth="1.5" strokeLinecap="round" />
      {running && (
        <path
          d={d}
          stroke="var(--ds-accent)"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeDasharray="10 36"
          style={{
            animation: quality === 'static' ? 'none' : 'omniSignalTravel 1.15s linear infinite',
          }}
        />
      )}
      <style jsx>{`
        @keyframes omniSignalTravel {
          from {
            stroke-dashoffset: 46;
          }
          to {
            stroke-dashoffset: 0;
          }
        }
      `}</style>
    </svg>
  )
}
