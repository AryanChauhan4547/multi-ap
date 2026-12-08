'use client'

import { useCallback, useEffect, useRef, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useMotion } from '@/providers/MotionProvider'
import type { BaseEffectProps } from '@/lib/motion'

export interface HorizontalScrollGalleryProps extends BaseEffectProps {
  children: ReactNode
  label?: string
}

/**
 * Effect 33 — Horizontal Scroll Gallery
 * Smooth horizontal editorial showcase track with live scroll-coupled progress bar and accessible arrow controls.
 */
export function HorizontalScrollGallery({
  children,
  label = 'Horizontal media showcase',
  enabled = true,
  qualityOverride,
  className = '',
}: HorizontalScrollGalleryProps) {
  const { effectiveQuality } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality
  const trackRef = useRef<HTMLDivElement>(null)
  const barRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const track = trackRef.current
    if (!track) return

    const syncBar = () => {
      const maxScroll = Math.max(1, track.scrollWidth - track.clientWidth)
      const pct = Math.max(0, Math.min(100, (track.scrollLeft / maxScroll) * 100))
      if (barRef.current) {
        barRef.current.style.transform = `scaleX(${(pct / 100).toFixed(4)})`
      }
    }

    syncBar()
    track.addEventListener('scroll', syncBar, { passive: true })
    window.addEventListener('resize', syncBar, { passive: true })
    return () => {
      track.removeEventListener('scroll', syncBar)
      window.removeEventListener('resize', syncBar)
    }
  }, [])

  const scrollByStep = useCallback(
    (dir: -1 | 1) => {
      const track = trackRef.current
      if (!track) return
      const step = Math.max(260, track.clientWidth * 0.65)
      track.scrollBy({
        left: dir * step,
        behavior: quality === 'static' ? 'auto' : 'smooth',
      })
    },
    [quality],
  )

  return (
    <div
      data-effect="horizontal-scroll-gallery"
      data-effect-number="33"
      data-quality={quality}
      aria-label={label}
      className={`relative ${className}`}
    >
      <div className="mb-3 flex items-center justify-between gap-4">
        <div className="h-[2px] flex-1 overflow-hidden rounded-full bg-[var(--ds-line)]">
          <div
            ref={barRef}
            className="h-full origin-left bg-[var(--ds-accent)] will-change-transform"
            style={{ transform: 'scaleX(0)' }}
          />
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => scrollByStep(-1)}
            aria-label="Scroll gallery left"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--ds-line)] bg-[var(--ds-panel)] text-[var(--ds-text)] hover:bg-[var(--ds-hover)]"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => scrollByStep(1)}
            aria-label="Scroll gallery right"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--ds-line)] bg-[var(--ds-panel)] text-[var(--ds-text)] hover:bg-[var(--ds-hover)]"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div
        ref={trackRef}
        className="flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {children}
      </div>
    </div>
  )
}
