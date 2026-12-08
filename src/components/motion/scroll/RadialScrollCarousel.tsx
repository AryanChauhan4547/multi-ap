'use client'

import { useEffect, useRef, useState } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { useElementVisibility } from '../useElementVisibility'
import type { BaseEffectProps } from '@/lib/motion'

export interface RadialCarouselItem {
  id: string
  label: string
  detail: string
}

export interface RadialScrollCarouselProps extends BaseEffectProps {
  items: readonly RadialCarouselItem[]
}

/**
 * Effect 39 — Radial Scroll Carousel
 * Arc-arranged capability wheel rotating smoothly on scroll or interactive item selection.
 */
export function RadialScrollCarousel({
  items,
  enabled = true,
  qualityOverride,
  className = '',
}: RadialScrollCarouselProps) {
  const { effectiveQuality, isPageVisible } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality
  const rootRef = useRef<HTMLDivElement>(null)
  const wheelRef = useRef<HTMLDivElement>(null)
  const [selectedIdx, setSelectedIdx] = useState(0)
  const isVisible = useElementVisibility(rootRef)

  useEffect(() => {
    if (quality === 'static' || !isVisible || !isPageVisible) return
    let rafId = 0

    const update = () => {
      rafId = 0
      const root = rootRef.current
      const wheel = wheelRef.current
      if (!root || !wheel) return
      const rect = root.getBoundingClientRect()
      const vh = window.innerHeight || 800
      const p = Math.max(0, Math.min(1, (vh - rect.top) / (vh + rect.height)))
      const angle = (p - 0.5) * 32 - selectedIdx * 12
      wheel.style.transform = `rotate(${angle.toFixed(2)}deg)`
    }

    const onScroll = () => {
      if (!rafId) rafId = requestAnimationFrame(update)
    }

    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      if (rafId) cancelAnimationFrame(rafId)
    }
  }, [isPageVisible, isVisible, quality, selectedIdx])

  const active = items[selectedIdx] ?? items[0]
  if (!active) return null

  return (
    <div
      ref={rootRef}
      data-effect="radial-scroll-carousel"
      data-effect-number="39"
      data-quality={quality}
      className={`relative overflow-hidden rounded-2xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-6 ${className}`}
    >
      <div
        ref={wheelRef}
        className="flex flex-wrap items-center justify-center gap-2 transition-transform duration-300 ease-out will-change-transform"
      >
        {items.map((item, idx) => {
          const isCurrent = idx === selectedIdx
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSelectedIdx(idx)}
              className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
                isCurrent
                  ? 'border-[var(--ds-accent)] bg-[var(--ds-accent)] text-white'
                  : 'border-[var(--ds-line)] bg-[var(--ds-panel-2)] text-[var(--ds-text-2)] hover:text-[var(--ds-text)]'
              }`}
            >
              {item.label}
            </button>
          )
        })}
      </div>

      <div className="mt-5 text-center">
        <div className="text-sm font-semibold text-[var(--ds-text)]">{active.label}</div>
        <p className="mx-auto mt-1 max-w-lg text-xs text-[var(--ds-text-2)]">{active.detail}</p>
      </div>
    </div>
  )
}
