'use client'

import { useRef, useState } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { gsap, useGsapContext } from '@/lib/motion/gsap-setup'
import { DURATION, OSMO_EASE, type BaseEffectProps } from '@/lib/motion'
import type { GalleryItem } from './InfiniteDraggableGallery'

export interface LayeredImageSliderProps extends BaseEffectProps {
  slides: readonly GalleryItem[]
  className?: string
}

/**
 * Effect 64 — Layered Image Slider
 * Depth-offset background & foreground slide stack with editorial caption wipe.
 */
export function LayeredImageSlider({
  slides,
  enabled = true,
  qualityOverride,
  className = '',
}: LayeredImageSliderProps) {
  const { effectiveQuality } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality
  const [index, setIndex] = useState(0)
  const scopeRef = useRef<HTMLDivElement>(null)
  const cardRef = useRef<HTMLDivElement>(null)
  const textRef = useRef<HTMLDivElement>(null)

  const current = slides[index] ?? slides[0]

  useGsapContext(
    scopeRef,
    () => {
      if (!cardRef.current || !textRef.current) return
      gsap.fromTo(
        cardRef.current,
        { clipPath: 'inset(0% 0% 0% 10%)', scale: 1.04 },
        { clipPath: 'inset(0% 0% 0% 0%)', scale: 1, duration: DURATION.panel, ease: OSMO_EASE.expoOut },
      )
      gsap.fromTo(
        textRef.current,
        { y: 12, opacity: 0 },
        { y: 0, opacity: 1, duration: DURATION.ui, ease: OSMO_EASE.expoOut },
      )
    },
    [index],
    quality !== 'static',
  )

  if (!current) return null

  return (
    <div
      ref={scopeRef}
      data-effect="layered-image-slider"
      data-effect-number="64"
      data-quality={quality}
      className={`rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-4 ${className}`}
    >
      <div className="relative overflow-hidden rounded-lg border border-[var(--ds-line-subtle)] bg-[var(--ds-panel-2)]">
        <div
          ref={cardRef}
          className="flex h-44 items-end p-4"
          style={{
            background: current.imageSrc
              ? `center / cover url(${current.imageSrc})`
              : `linear-gradient(135deg, ${current.accent ?? 'rgba(59,130,246,0.16)'}, transparent 80%)`,
          }}
        >
          <div ref={textRef} className="rounded-md border border-[var(--ds-line)] bg-[var(--ds-panel)]/90 px-3 py-2">
            <div className="font-mono text-[10px] text-[var(--ds-text-3)]">
              {String(index + 1).padStart(2, '0')} / {String(slides.length).padStart(2, '0')}
            </div>
            <div className="text-sm font-medium text-[var(--ds-text)]">{current.title}</div>
            {current.subtitle && <div className="text-xs text-[var(--ds-text-2)]">{current.subtitle}</div>}
          </div>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between">
        <div className="flex gap-1.5">
          {slides.map((s, i) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setIndex(i)}
              aria-label={`Slide ${i + 1}: ${s.title}`}
              className={`h-1.5 rounded-full transition-all ${
                i === index ? 'w-6 bg-[var(--ds-text)]' : 'w-2 bg-[var(--ds-line-strong)]'
              }`}
            />
          ))}
        </div>
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => setIndex((i) => (i - 1 + slides.length) % slides.length)}
            className="rounded border border-[var(--ds-line)] px-2.5 py-1 text-xs text-[var(--ds-text)] hover:bg-[var(--ds-hover)]"
          >
            Prev
          </button>
          <button
            type="button"
            onClick={() => setIndex((i) => (i + 1) % slides.length)}
            className="rounded border border-[var(--ds-line)] px-2.5 py-1 text-xs text-[var(--ds-text)] hover:bg-[var(--ds-hover)]"
          >
            Next
          </button>
        </div>
      </div>
    </div>
  )
}
