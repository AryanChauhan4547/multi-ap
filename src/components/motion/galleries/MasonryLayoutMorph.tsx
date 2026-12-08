'use client'

import { useLayoutEffect, useRef, useState } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { ensureGsapPlugins, Flip } from '@/lib/motion/gsap-setup'
import { DURATION, OSMO_EASE, type BaseEffectProps } from '@/lib/motion'

export interface MasonryItem {
  id: string
  category: string
  title: string
  tall?: boolean
}

export interface MasonryLayoutMorphProps extends BaseEffectProps {
  items: readonly MasonryItem[]
  className?: string
}

/**
 * Effect 65 — Masonry Layout Morph
 * GSAP Flip smooth reflow animating gallery cards into new grid positions on category filter.
 */
export function MasonryLayoutMorph({
  items,
  enabled = true,
  qualityOverride,
  className = '',
}: MasonryLayoutMorphProps) {
  const { effectiveQuality } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality

  const categories = ['All', ...Array.from(new Set(items.map((i) => i.category)))]
  const [filter, setFilter] = useState('All')
  const gridRef = useRef<HTMLDivElement>(null)
  const flipStateRef = useRef<Flip.FlipState | null>(null)

  const filtered = filter === 'All' ? items : items.filter((i) => i.category === filter)

  const selectFilter = (cat: string) => {
    if (quality !== 'static' && ensureGsapPlugins() && gridRef.current) {
      const cards = gridRef.current.querySelectorAll('[data-masonry-card]')
      if (cards.length > 0) {
        flipStateRef.current = Flip.getState(cards)
      }
    }
    setFilter(cat)
  }

  useLayoutEffect(() => {
    const state = flipStateRef.current
    if (!state || quality === 'static') {
      flipStateRef.current = null
      return
    }
    flipStateRef.current = null
    Flip.from(state, {
      duration: DURATION.ui,
      ease: OSMO_EASE.expoOut,
      stagger: 0.03,
      absolute: false,
      onEnter: (els) => Flip.from(state, { targets: els, duration: DURATION.micro }),
    })
  }, [filter, quality])

  return (
    <div
      data-effect="masonry-layout-morph"
      data-effect-number="65"
      data-quality={quality}
      className={`rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-4 ${className}`}
    >
      <div className="mb-3 flex flex-wrap gap-1.5">
        {categories.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => selectFilter(cat)}
            className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
              filter === cat
                ? 'border-[var(--ds-accent)] bg-[var(--ds-active)] text-[var(--ds-text)]'
                : 'border-[var(--ds-line)] bg-[var(--ds-panel-2)] text-[var(--ds-text-2)] hover:text-[var(--ds-text)]'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      <div ref={gridRef} className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {filtered.map((item) => (
          <div
            key={item.id}
            data-masonry-card={item.id}
            className={`rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-2)] p-3 ${
              item.tall ? 'row-span-2 min-h-[120px]' : 'min-h-[68px]'
            }`}
          >
            <div className="text-[10px] uppercase tracking-wider text-[var(--ds-text-3)]">{item.category}</div>
            <div className="mt-1 text-xs font-medium text-[var(--ds-text)]">{item.title}</div>
          </div>
        ))}
      </div>
    </div>
  )
}
