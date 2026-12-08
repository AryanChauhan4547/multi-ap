'use client'

import { useMotion } from '@/providers/MotionProvider'
import { CSS_EASE, type BaseEffectProps } from '@/lib/motion'

export interface ModelSelectionMorphProps extends BaseEffectProps {
  modelKey: string
  modelLabel: string
  providerLabel?: string
  className?: string
}

/**
 * Effect 87 — Model Selection Morph
 * Vertical cross-slide swap when switching active AI models.
 */
export function ModelSelectionMorph({
  modelKey,
  modelLabel,
  providerLabel,
  enabled = true,
  qualityOverride,
  className = '',
}: ModelSelectionMorphProps) {
  const { effectiveQuality } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality

  return (
    <span
      data-effect="model-selection-morph"
      data-effect-number="87"
      data-quality={quality}
      className={`inline-flex items-center gap-2 overflow-hidden ${className}`}
    >
      <span
        key={modelKey}
        style={{
          animation: quality === 'static' ? 'none' : `omniModelSwap 220ms ${CSS_EASE.emilSnappy} both`,
        }}
        className="inline-flex items-center gap-1.5"
      >
        <span className="truncate font-medium text-[var(--ds-text)]">{modelLabel}</span>
        {providerLabel && (
          <span className="rounded border border-[var(--ds-line)] bg-[var(--ds-panel-2)] px-1.5 py-0.5 text-[10px] text-[var(--ds-text-3)]">
            {providerLabel}
          </span>
        )}
      </span>
      <style jsx>{`
        @keyframes omniModelSwap {
          from {
            opacity: 0;
            transform: translateY(6px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
      `}</style>
    </span>
  )
}
