'use client'

import { useRef, useState, type PointerEvent } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { gsap, useGsapContext } from '@/lib/motion/gsap-setup'
import { DURATION, OSMO_EASE, type BaseEffectProps } from '@/lib/motion'
import type { GalleryItem } from './InfiniteDraggableGallery'

export interface DepthTilesCarouselProps extends BaseEffectProps {
  items: readonly GalleryItem[]
  className?: string
}

const SLIDE_PALETTES = [
  { from: '#2563eb', via: '#4f46e5', to: '#0ea5e9', badge: 'Architecture' },
  { from: '#0d9488', via: '#0284c7', to: '#6366f1', badge: 'Synthesis' },
  { from: '#7c3aed', via: '#ec4899', to: '#3b82f6', badge: 'Orchestration' },
  { from: '#d97706', via: '#ea580c', to: '#7c3aed', badge: 'Telemetry' },
] as const

/**
 * Effect 70 — Depth Tiles Carousel
 * Multi-plane 3D parallax carousel shifting architectural preview layers and metadata at distinct speeds.
 */
export function DepthTilesCarousel({
  items,
  enabled = true,
  qualityOverride,
  className = '',
}: DepthTilesCarouselProps) {
  const { effectiveQuality } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality
  const [idx, setIdx] = useState(0)
  const [dir, setDir] = useState<1 | -1>(1)
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, px: 0, py: 0 })
  const scopeRef = useRef<HTMLDivElement>(null)
  const bgRef = useRef<HTMLDivElement>(null)
  const midRef = useRef<HTMLDivElement>(null)
  const fgRef = useRef<HTMLDivElement>(null)

  const current = items[idx] ?? items[0]
  const palette = SLIDE_PALETTES[idx % SLIDE_PALETTES.length]!

  useGsapContext(
    scopeRef,
    () => {
      if (!bgRef.current || !fgRef.current) return
      gsap.fromTo(
        bgRef.current,
        { x: dir * 28, scale: 0.96, opacity: 0.55 },
        { x: 0, scale: 1, opacity: 1, duration: DURATION.panel, ease: OSMO_EASE.expoOut },
      )
      if (midRef.current) {
        gsap.fromTo(
          midRef.current,
          { x: dir * 48, rotateY: dir * -10, opacity: 0 },
          { x: 0, rotateY: 0, opacity: 1, duration: DURATION.panel + 0.08, ease: OSMO_EASE.expoOut },
        )
      }
      gsap.fromTo(
        fgRef.current,
        { x: dir * 32, opacity: 0 },
        { x: 0, opacity: 1, duration: DURATION.ui, ease: OSMO_EASE.expoOut },
      )
    },
    [idx, dir],
    quality !== 'static',
  )

  if (!current) return null

  const onStageMove = (e: PointerEvent<HTMLDivElement>) => {
    if (quality === 'static') return
    const rect = e.currentTarget.getBoundingClientRect()
    const nx = (e.clientX - rect.left) / Math.max(1, rect.width) - 0.5
    const ny = (e.clientY - rect.top) / Math.max(1, rect.height) - 0.5
    setTilt({ rx: -ny * 10, ry: nx * 12, px: nx * 16, py: ny * 10 })
  }

  const go = (nextDir: 1 | -1) => {
    setDir(nextDir)
    setIdx((v) => (v + nextDir + items.length) % items.length)
  }

  return (
    <div
      ref={scopeRef}
      data-effect="depth-tiles-carousel"
      data-effect-number="70"
      data-quality={quality}
      className={`rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-4 ${className}`}
    >
      <div className="relative overflow-hidden rounded-lg border border-[var(--ds-line-subtle)] bg-[var(--ds-panel-2)] p-4">
        <div
          ref={bgRef}
          onPointerMove={onStageMove}
          onPointerLeave={() => setTilt({ rx: 0, ry: 0, px: 0, py: 0 })}
          className="relative h-40 overflow-hidden rounded-xl border border-white/15 shadow-inner"
          style={{
            perspective: '900px',
            background: current.imageSrc
              ? `center / cover url(${current.imageSrc})`
              : `linear-gradient(135deg, ${palette.from}, ${palette.via} 55%, ${palette.to})`,
          }}
        >
          {/* Animated architectural grid & drifting highlight orb */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-30"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(255,255,255,0.28) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.28) 1px, transparent 1px)',
              backgroundSize: '26px 26px',
              transform: quality === 'static' ? undefined : `translate3d(${-tilt.px * 0.4}px, ${-tilt.py * 0.4}px, 0)`,
              transition: 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-10 -right-10 h-40 w-40 rounded-full bg-white/25 blur-2xl"
            style={{
              transform: quality === 'static' ? undefined : `translate3d(${tilt.px * 0.9}px, ${tilt.py * 0.9}px, 0)`,
              transition: 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          />

          {/* Mid-plane 3D floating workspace plate */}
          <div
            ref={midRef}
            className="relative z-10 flex h-full flex-col justify-between p-4 text-white"
            style={{
              transform:
                quality === 'static'
                  ? undefined
                  : `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) translate3d(${tilt.px * 0.35}px, ${tilt.py * 0.35}px, 0)`,
              transition: 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/15 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider backdrop-blur-md">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />
                {palette.badge}
              </span>
              <span className="rounded-full border border-white/20 bg-black/20 px-2 py-0.5 font-mono text-[10px] backdrop-blur-md">
                {String(idx + 1).padStart(2, '0')} / {String(items.length).padStart(2, '0')}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {[0, 1, 2].map((col) => (
                <div
                  key={col}
                  className="rounded-lg border border-white/20 bg-white/12 p-2 backdrop-blur-md"
                  style={{
                    transform:
                      quality === 'static'
                        ? undefined
                        : `translate3d(${tilt.px * (0.18 + col * 0.12)}px, ${tilt.py * (0.14 + col * 0.08)}px, 0)`,
                    transition: 'transform 240ms cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                >
                  <div className="h-1.5 w-2/3 rounded-full bg-white/60" />
                  <div className="mt-1.5 h-1 w-full rounded-full bg-white/30" />
                  <div className="mt-1 h-1 w-4/5 rounded-full bg-white/20" />
                </div>
              ))}
            </div>
          </div>
        </div>

        <div ref={fgRef} className="mt-3.5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold text-[var(--ds-text)]">{current.title}</div>
            {current.subtitle && <div className="truncate text-xs text-[var(--ds-text-2)]">{current.subtitle}</div>}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <div className="hidden items-center gap-1 sm:flex" aria-hidden="true">
              {items.map((item, i) => (
                <span
                  key={item.id}
                  className={`h-1.5 rounded-full transition-all duration-300 ${
                    i === idx ? 'w-4 bg-[var(--omni-accent)]' : 'w-1.5 bg-[var(--ds-line-strong)]'
                  }`}
                />
              ))}
            </div>
            <button
              type="button"
              onClick={() => go(-1)}
              className="rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel)] px-2.5 py-1 text-xs font-medium text-[var(--ds-text)] transition-all duration-150 hover:-translate-y-px hover:border-[var(--ds-line-strong)] hover:bg-[var(--ds-hover)] active:scale-[0.95]"
            >
              Prev
            </button>
            <button
              type="button"
              onClick={() => go(1)}
              className="rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel)] px-2.5 py-1 text-xs font-medium text-[var(--ds-text)] transition-all duration-150 hover:-translate-y-px hover:border-[var(--ds-line-strong)] hover:bg-[var(--ds-hover)] active:scale-[0.95]"
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
