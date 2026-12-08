'use client'

import { useState } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import type { BaseEffectProps } from '@/lib/motion'
import type { GalleryItem } from './InfiniteDraggableGallery'

export interface PolaroidScatterProps extends BaseEffectProps {
  items: readonly GalleryItem[]
  className?: string
}

const SCATTER_ANGLES = [-6, 4, -3, 5, -4, 3] as const

/**
 * Effect 69 — Polaroid Scatter
 * Interactive fanned visual cards that straighten, lift, and elevate to top of stack on selection.
 */
export function PolaroidScatter({
  items,
  enabled = true,
  qualityOverride,
  className = '',
}: PolaroidScatterProps) {
  const { effectiveQuality } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality
  const [focusedId, setFocusedId] = useState<string | null>(items[0]?.id ?? null)

  return (
    <div
      data-effect="polaroid-scatter"
      data-effect-number="69"
      data-quality={quality}
      className={`grid grid-cols-1 gap-4 rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-5 sm:grid-cols-3 ${className}`}
    >
      {items.map((item, idx) => {
        const isFocused = item.id === focusedId
        const angle = quality === 'static' || isFocused ? 0 : SCATTER_ANGLES[idx % SCATTER_ANGLES.length] ?? 0
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => setFocusedId(item.id)}
            aria-pressed={isFocused}
            style={{
              transform: `rotate(${angle}deg) translateY(${isFocused && quality !== 'static' ? -6 : 0}px) scale(${isFocused && quality !== 'static' ? 1.03 : 1})`,
              zIndex: isFocused ? 10 : 1,
              transition: quality === 'static' ? 'none' : 'transform 340ms cubic-bezier(0.16, 1, 0.3, 1), border-color 200ms ease',
            }}
            className={`relative rounded-lg border p-3 text-left ${
              isFocused
                ? 'border-[var(--ds-accent)] bg-[var(--ds-panel-2)] shadow-md'
                : 'border-[var(--ds-line)] bg-[var(--ds-bg)]'
            }`}
          >
            <div
              className="mb-2.5 h-28 rounded border border-[var(--ds-line-subtle)]"
              style={{
                background: item.imageSrc
                  ? `center / cover url(${item.imageSrc})`
                  : `linear-gradient(145deg, ${item.accent ?? 'rgba(59,130,246,0.16)'}, transparent 80%)`,
              }}
            />
            <div className="text-xs font-medium text-[var(--ds-text)]">{item.title}</div>
            {item.subtitle && <div className="mt-0.5 text-[11px] text-[var(--ds-text-3)]">{item.subtitle}</div>}
          </button>
        )
      })}
    </div>
  )
}
