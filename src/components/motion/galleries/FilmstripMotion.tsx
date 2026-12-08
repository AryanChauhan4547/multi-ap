'use client'

import { useState, type KeyboardEvent } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import type { BaseEffectProps } from '@/lib/motion'
import type { GalleryItem } from './InfiniteDraggableGallery'

export interface FilmstripMotionProps extends BaseEffectProps {
  frames: readonly GalleryItem[]
  onSelectFrame?: (frame: GalleryItem, index: number) => void
  className?: string
}

/**
 * Effect 67 — Filmstrip Motion
 * Contact-sheet filmstrip navigator with scrubbable index and active-frame spring emphasis.
 */
export function FilmstripMotion({
  frames,
  onSelectFrame,
  enabled = true,
  qualityOverride,
  className = '',
}: FilmstripMotionProps) {
  const { effectiveQuality } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality
  const [active, setActive] = useState(0)

  const choose = (idx: number) => {
    const clamped = Math.max(0, Math.min(frames.length - 1, idx))
    setActive(clamped)
    const f = frames[clamped]
    if (f && onSelectFrame) onSelectFrame(f, clamped)
  }

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault()
      choose(active + 1)
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault()
      choose(active - 1)
    }
  }

  return (
    <div
      tabIndex={0}
      onKeyDown={onKeyDown}
      data-effect="filmstrip-motion"
      data-effect-number="67"
      data-quality={quality}
      className={`rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ds-accent)] ${className}`}
    >
      <div className="mb-2 flex items-center justify-between text-[11px] text-[var(--ds-text-2)]">
        <span className="font-medium">{frames[active]?.title ?? 'Contact Sheet'}</span>
        <span className="font-mono tabular-nums text-[var(--ds-text-3)]">
          Frame {active + 1}/{Math.max(1, frames.length)}
        </span>
      </div>
      <div className="flex gap-2 overflow-x-auto pb-1">
        {frames.map((frame, idx) => {
          const isCurrent = idx === active
          return (
            <button
              key={frame.id}
              type="button"
              onClick={() => choose(idx)}
              style={{
                transform: quality === 'static' ? 'none' : isCurrent ? 'translateY(-2px) scale(1.04)' : 'scale(0.96)',
                transition: quality === 'static' ? 'none' : 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
              className={`w-28 shrink-0 rounded-md border p-2 text-left ${
                isCurrent
                  ? 'border-[var(--ds-accent)] bg-[var(--ds-panel-2)]'
                  : 'border-[var(--ds-line)] bg-[var(--ds-bg)] opacity-80 hover:opacity-100'
              }`}
            >
              <div
                className="mb-1.5 h-12 rounded border border-[var(--ds-line-subtle)]"
                style={{
                  background: frame.imageSrc
                    ? `center / cover url(${frame.imageSrc})`
                    : `linear-gradient(135deg, ${frame.accent ?? 'rgba(59,130,246,0.16)'}, transparent 80%)`,
                }}
              />
              <div className="truncate text-[11px] font-medium text-[var(--ds-text)]">{frame.title}</div>
            </button>
          )
        })}
      </div>
    </div>
  )
}
