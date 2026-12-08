'use client'

import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import type { BaseEffectProps } from '@/lib/motion'

export interface GalleryItem {
  id: string
  title: string
  subtitle?: string
  imageSrc?: string
  accent?: string
}

export interface InfiniteDraggableGalleryProps extends BaseEffectProps {
  items: readonly GalleryItem[]
  className?: string
}

/**
 * Effect 61 — Infinite Draggable Gallery
 * Seamless looping horizontal showcase with pointer drag inertia and keyboard arrow stepping.
 */
export function InfiniteDraggableGallery({
  items,
  enabled = true,
  qualityOverride,
  className = '',
}: InfiniteDraggableGalleryProps) {
  const { effectiveQuality } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality

  const trackRef = useRef<HTMLDivElement>(null)
  const offsetRef = useRef(0)
  const dragRef = useRef({ active: false, startX: 0, startOffset: 0, velocity: 0, lastX: 0 })
  const rafRef = useRef(0)
  const [activeIndex, setActiveIndex] = useState(0)

  const looped = items.length > 0 ? [...items, ...items] : []

  const applyOffset = (next: number) => {
    const track = trackRef.current
    if (!track) return
    const half = track.scrollWidth / 2
    let wrapped = next
    if (half > 0) {
      while (wrapped < -half) wrapped += half
      while (wrapped > 0) wrapped -= half
    }
    offsetRef.current = wrapped
    track.style.transform = `translate3d(${wrapped.toFixed(1)}px, 0, 0)`
  }

  const startCoast = () => {
    window.cancelAnimationFrame(rafRef.current)
    const tick = () => {
      if (Math.abs(dragRef.current.velocity) < 0.25) return
      dragRef.current.velocity *= 0.92
      applyOffset(offsetRef.current + dragRef.current.velocity)
      rafRef.current = window.requestAnimationFrame(tick)
    }
    rafRef.current = window.requestAnimationFrame(tick)
  }

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (quality === 'static') return
    window.cancelAnimationFrame(rafRef.current)
    e.currentTarget.setPointerCapture(e.pointerId)
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startOffset: offsetRef.current,
      velocity: 0,
      lastX: e.clientX,
    }
  }

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active || quality === 'static') return
    const dx = e.clientX - dragRef.current.startX
    dragRef.current.velocity = e.clientX - dragRef.current.lastX
    dragRef.current.lastX = e.clientX
    applyOffset(dragRef.current.startOffset + dx)
  }

  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return
    dragRef.current.active = false
    try {
      e.currentTarget.releasePointerCapture(e.pointerId)
    } catch {
      // Ignore if capture already released
    }
    startCoast()
  }

  const stepBy = (dir: -1 | 1) => {
    const nextIdx = (activeIndex + dir + items.length) % Math.max(1, items.length)
    setActiveIndex(nextIdx)
    if (quality !== 'static') {
      applyOffset(offsetRef.current - dir * 240)
    }
  }

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault()
      stepBy(1)
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault()
      stepBy(-1)
    }
  }

  return (
    <div
      tabIndex={0}
      onKeyDown={onKeyDown}
      data-effect="infinite-draggable-gallery"
      data-effect-number="61"
      data-quality={quality}
      aria-label="Draggable creative collection gallery"
      className={`group relative overflow-hidden rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ds-accent)] ${className}`}
    >
      <div className="mb-3 flex items-center justify-between">
        <span className="text-xs font-medium text-[var(--ds-text-2)]">Drag or use arrow keys</span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => stepBy(-1)}
            aria-label="Previous gallery item"
            className="rounded-md border border-[var(--ds-line)] bg-[var(--ds-panel-2)] px-2 py-1 text-xs text-[var(--ds-text)] hover:bg-[var(--ds-hover)]"
          >
            Prev
          </button>
          <button
            type="button"
            onClick={() => stepBy(1)}
            aria-label="Next gallery item"
            className="rounded-md border border-[var(--ds-line)] bg-[var(--ds-panel-2)] px-2 py-1 text-xs text-[var(--ds-text)] hover:bg-[var(--ds-hover)]"
          >
            Next
          </button>
        </div>
      </div>

      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        className={`overflow-hidden ${quality === 'static' ? 'overflow-x-auto' : 'cursor-grab active:cursor-grabbing'}`}
      >
        <div ref={trackRef} className="flex gap-3 will-change-transform">
          {(quality === 'static' ? items : looped).map((item, idx) => (
            <article
              key={`${item.id}-${idx}`}
              className="w-60 shrink-0 rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-2)] p-3 select-none"
            >
              <div
                className="mb-2.5 flex h-28 items-end justify-between rounded-md border border-[var(--ds-line-subtle)] p-2.5"
                style={{
                  background: item.imageSrc
                    ? `center / cover url(${item.imageSrc})`
                    : `linear-gradient(135deg, ${item.accent ?? 'rgba(59,130,246,0.16)'}, transparent 75%)`,
                }}
              >
                <span className="font-mono text-[10px] text-[var(--ds-text-2)]">0{(idx % Math.max(1, items.length)) + 1}</span>
              </div>
              <p className="text-xs font-medium text-[var(--ds-text)]">{item.title}</p>
              {item.subtitle && <p className="mt-0.5 text-[11px] text-[var(--ds-text-3)]">{item.subtitle}</p>}
            </article>
          ))}
        </div>
      </div>
    </div>
  )
}
