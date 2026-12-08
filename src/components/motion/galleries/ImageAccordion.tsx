'use client'

import { useState } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import type { BaseEffectProps } from '@/lib/motion'
import type { GalleryItem } from './InfiniteDraggableGallery'

export interface ImageAccordionProps extends BaseEffectProps {
  items: readonly GalleryItem[]
  className?: string
}

/**
 * Effect 66 — Image Accordion
 * Expanding flex-panel visual accordion revealing full editorial framing on hover/click/focus.
 */
export function ImageAccordion({
  items,
  enabled = true,
  qualityOverride,
  className = '',
}: ImageAccordionProps) {
  const { effectiveQuality } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality
  const [active, setActive] = useState(0)

  return (
    <div
      data-effect="image-accordion"
      data-effect-number="66"
      data-quality={quality}
      className={`flex flex-col gap-2 rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-3 md:h-56 md:flex-row ${className}`}
    >
      {items.map((item, idx) => {
        const isOpen = idx === active
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => setActive(idx)}
            onMouseEnter={quality !== 'static' ? () => setActive(idx) : undefined}
            onFocus={() => setActive(idx)}
            aria-expanded={isOpen}
            style={{
              flexGrow: isOpen ? 3.2 : 1,
              transition: quality === 'static' ? 'none' : 'flex-grow 420ms cubic-bezier(0.16, 1, 0.3, 1), border-color 200ms ease',
              background: item.imageSrc
                ? `center / cover url(${item.imageSrc})`
                : `linear-gradient(155deg, ${item.accent ?? 'rgba(59,130,246,0.14)'}, transparent 80%)`,
            }}
            className={`relative flex min-h-[72px] min-w-0 flex-1 flex-col justify-end overflow-hidden rounded-lg border p-3 text-left ${
              isOpen ? 'border-[var(--ds-accent)] bg-[var(--ds-panel-2)]' : 'border-[var(--ds-line)] bg-[var(--ds-bg)]'
            }`}
          >
            <div className="font-mono text-[10px] text-[var(--ds-text-3)]">0{idx + 1}</div>
            <div className="truncate text-xs font-medium text-[var(--ds-text)]">{item.title}</div>
            {isOpen && item.subtitle && (
              <p className="mt-1 line-clamp-2 text-[11px] text-[var(--ds-text-2)]">{item.subtitle}</p>
            )}
          </button>
        )
      })}
    </div>
  )
}
