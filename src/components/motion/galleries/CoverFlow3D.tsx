'use client'

import { useState, type KeyboardEvent } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import type { BaseEffectProps } from '@/lib/motion'
import type { GalleryItem } from './InfiniteDraggableGallery'

export interface CoverFlow3DProps extends BaseEffectProps {
  items: readonly GalleryItem[]
  onSelectItem?: (item: GalleryItem) => void
  className?: string
}

/**
 * Effect 63 — 3D Cover Flow
 * Perspective 3D angled media deck pivoting focused items square to the viewer.
 */
export function CoverFlow3D({
  items,
  onSelectItem,
  enabled = true,
  qualityOverride,
  className = '',
}: CoverFlow3DProps) {
  const { effectiveQuality } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality
  const [active, setActive] = useState(Math.min(1, Math.max(0, items.length - 1)))

  const select = (idx: number) => {
    const clamped = Math.max(0, Math.min(items.length - 1, idx))
    setActive(clamped)
    const item = items[clamped]
    if (item && onSelectItem) onSelectItem(item)
  }

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault()
      select(active + 1)
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault()
      select(active - 1)
    }
  }

  return (
    <div
      tabIndex={0}
      onKeyDown={onKeyDown}
      data-effect="cover-flow-3d"
      data-effect-number="63"
      data-quality={quality}
      aria-label="3D cover flow media deck"
      className={`relative rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ds-accent)] ${className}`}
    >
      <div
        className="relative flex min-h-[180px] items-center justify-center overflow-hidden"
        style={quality !== 'static' ? { perspective: '950px', transformStyle: 'preserve-3d' } : undefined}
      >
        <div className="flex items-center justify-center gap-3">
          {items.map((item, idx) => {
            const offset = idx - active
            const abs = Math.abs(offset)
            const isCenter = offset === 0
            const transform =
              quality === 'static'
                ? 'none'
                : `translateX(${offset * 12}px) translateZ(${isCenter ? 28 : -abs * 42}px) rotateY(${Math.max(-38, Math.min(38, offset * -24))}deg) scale(${isCenter ? 1 : Math.max(0.76, 1 - abs * 0.1)})`

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => select(idx)}
                aria-pressed={isCenter}
                style={{
                  transform,
                  transition: quality === 'static' ? 'none' : 'transform 380ms cubic-bezier(0.16, 1, 0.3, 1), opacity 280ms ease',
                  opacity: abs > 2 ? 0.35 : 1,
                }}
                className={`w-40 shrink-0 rounded-lg border p-3 text-left ${
                  isCenter
                    ? 'border-[var(--ds-accent)] bg-[var(--ds-panel-2)] shadow-md'
                    : 'border-[var(--ds-line)] bg-[var(--ds-bg)]'
                }`}
              >
                <div
                  className="mb-2 h-20 rounded border border-[var(--ds-line-subtle)]"
                  style={{
                    background: item.imageSrc
                      ? `center / cover url(${item.imageSrc})`
                      : `linear-gradient(135deg, ${item.accent ?? 'rgba(59,130,246,0.16)'}, transparent 80%)`,
                  }}
                />
                <div className="truncate text-xs font-medium text-[var(--ds-text)]">{item.title}</div>
                {item.subtitle && <div className="truncate text-[11px] text-[var(--ds-text-3)]">{item.subtitle}</div>}
              </button>
            )
          })}
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between text-xs text-[var(--ds-text-2)]">
        <span>{items[active]?.title ?? 'Collection'}</span>
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => select(active - 1)}
            disabled={active === 0}
            className="rounded border border-[var(--ds-line)] px-2 py-0.5 disabled:opacity-40"
          >
            Prev
          </button>
          <button
            type="button"
            onClick={() => select(active + 1)}
            disabled={active >= items.length - 1}
            className="rounded border border-[var(--ds-line)] px-2 py-0.5 disabled:opacity-40"
          >
            Next
          </button>
        </div>
      </div>
    </div>
  )
}
