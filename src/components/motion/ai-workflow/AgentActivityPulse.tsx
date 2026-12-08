'use client'

import { useMotion } from '@/providers/MotionProvider'
import type { BaseEffectProps } from '@/lib/motion'

export interface AgentActivityPulseProps extends BaseEffectProps {
  active: boolean
  label?: string
  className?: string
}

/**
 * Effect 82 — Agent Activity Pulse
 * Concentric sonar pulse strictly reflecting real active === true agent execution state.
 */
export function AgentActivityPulse({
  active,
  label,
  enabled = true,
  qualityOverride,
  className = '',
}: AgentActivityPulseProps) {
  const { effectiveQuality } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality

  return (
    <span
      data-effect="agent-activity-pulse"
      data-effect-number="82"
      data-quality={quality}
      data-active={active ? 'true' : 'false'}
      className={`inline-flex items-center gap-2 ${className}`}
    >
      <span className="relative flex h-2.5 w-2.5 items-center justify-center">
        {active && quality !== 'static' && (
          <span
            aria-hidden="true"
            style={{ animation: 'omniAgentPulse 1.8s cubic-bezier(0.22, 1, 0.36, 1) infinite' }}
            className="absolute inset-0 rounded-full bg-emerald-500/45"
          />
        )}
        <span
          className={`relative h-2 w-2 rounded-full ${
            active ? 'bg-emerald-500' : 'bg-[var(--ds-text-3)]'
          }`}
        />
      </span>
      {label && <span className="text-xs text-[var(--ds-text-2)]">{label}</span>}
      <style jsx>{`
        @keyframes omniAgentPulse {
          0% {
            transform: scale(1);
            opacity: 0.75;
          }
          100% {
            transform: scale(2.5);
            opacity: 0;
          }
        }
      `}</style>
    </span>
  )
}
