'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { useElementVisibility } from '../useElementVisibility'
import type { BaseEffectProps } from '@/lib/motion'

export interface TrailItem {
  id: string
  title: string
  tag: string
  palette: [string, string]
}

const DEFAULT_SHOWCASE_CARDS: readonly TrailItem[] = [
  { id: 'c1', title: 'AI Studio', tag: 'Prompts & Flows', palette: ['#2563EB', '#1E3A8A'] },
  { id: 'c2', title: 'Deep Research', tag: 'Cited', palette: ['#0D9488', '#115E59'] },
  { id: 'c3', title: 'Multi-Model Chat', tag: 'Live', palette: ['#7C3AED', '#4C1D95'] },
  { id: 'c4', title: 'Media Studio', tag: 'Editorial', palette: ['#D97706', '#78350F'] },
  { id: 'c5', title: 'Knowledge Base', tag: 'Grounded', palette: ['#0284C7', '#0C4A6E'] },
  { id: 'c6', title: 'Data Lab', tag: 'Analytics', palette: ['#16A34A', '#14532D'] },
]

interface PooledCard {
  uid: number
  item: TrailItem
  x: number
  y: number
  rot: number
  bornAt: number
}

export interface PhotoTrailProps extends BaseEffectProps {
  items?: readonly TrailItem[]
  maxActive?: number
  heightClassName?: string
}

export function PhotoTrail({
  items = DEFAULT_SHOWCASE_CARDS,
  maxActive,
  heightClassName = 'min-h-[260px]',
  enabled = true,
  intensity = 0.75,
  qualityOverride,
  className = '',
}: PhotoTrailProps) {
  const { effectiveQuality, capabilities } = useMotion()
  const quality =
    !enabled || capabilities.isTouchPrimary
      ? 'static'
      : qualityOverride ?? effectiveQuality

  const cap = maxActive ?? (quality === 'full' ? 8 : 5)
  const containerRef = useRef<HTMLDivElement>(null)
  const isVisible = useElementVisibility(containerRef)
  const lastSpawnRef = useRef({ x: -999, y: -999, index: 0, uid: 1 })
  const [trail, setTrail] = useState<PooledCard[]>([])

  // Automatic expiry cleanup (pauses offscreen)
  useEffect(() => {
    if (quality === 'static' || trail.length === 0 || !isVisible) return
    const timer = window.setInterval(() => {
      const cutoff = Date.now() - 1150
      setTrail((prev) => prev.filter((card) => card.bornAt > cutoff))
    }, 180)
    return () => window.clearInterval(timer)
  }, [isVisible, quality, trail.length])

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (quality === 'static' || items.length === 0) return
      const el = containerRef.current
      if (!el) return
      const rect = el.getBoundingClientRect()
      const x = e.clientX - rect.left
      const y = e.clientY - rect.top
      const dist = Math.hypot(x - lastSpawnRef.current.x, y - lastSpawnRef.current.y)
      const threshold = Math.max(46, 86 - intensity * 30)
      if (dist < threshold) return

      const idx = lastSpawnRef.current.index % items.length
      const item = items[idx]!
      const rot = (((idx % 5) - 2) * 5.5) * intensity
      const uid = lastSpawnRef.current.uid + 1
      lastSpawnRef.current = { x, y, index: idx + 1, uid }

      setTrail((prev) => {
        const next = [...prev, { uid, item, x, y, rot, bornAt: Date.now() }]
        return next.length > cap ? next.slice(next.length - cap) : next
      })
    },
    [cap, intensity, items, quality],
  )

  if (quality === 'static') {
    return (
      <div
        data-effect="photo-trail"
        data-effect-number="06"
        data-quality="static"
        className={`rounded-2xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-5 ${className}`}
      >
        <div className="mb-3 flex items-center justify-between">
          <span className="text-xs font-semibold text-[var(--ds-text)]">Creative Showcase Gallery</span>
          <span className="text-[11px] text-[var(--ds-text-3)]">Static gallery mode</span>
        </div>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {items.map((item) => (
            <div
              key={item.id}
              className="rounded-xl p-3.5 text-white shadow-sm"
              style={{
                background: `linear-gradient(135deg, ${item.palette[0]}, ${item.palette[1]})`,
              }}
            >
              <div className="text-[10px] font-mono uppercase tracking-wider opacity-80">{item.tag}</div>
              <div className="mt-1 text-xs font-semibold">{item.title}</div>
            </div>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div
      ref={containerRef}
      onPointerMove={handlePointerMove}
      data-effect="photo-trail"
      data-effect-number="06"
      data-quality={quality}
      className={`relative overflow-hidden rounded-2xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-6 ${heightClassName} ${className}`}
    >
      <div className="pointer-events-none relative z-10 flex flex-col items-center justify-center py-10 text-center">
        <span className="rounded-full border border-[var(--ds-line)] bg-[var(--ds-panel-2)] px-3 py-1 font-mono text-[11px] text-[var(--ds-text-2)]">
          Move cursor across surface · Max {cap} pooled cards
        </span>
        <p className="mt-3 text-sm font-semibold text-[var(--ds-text)]">
          Approved OmniAI Creative & Template Showcase
        </p>
        <p className="mt-1 max-w-md text-xs text-[var(--ds-text-2)]">
          Object-pooled visual trail using safe local showcase cards with automatic cleanup.
        </p>
      </div>

      {trail.map((card) => (
        <div
          key={card.uid}
          aria-hidden="true"
          className="pointer-events-none absolute left-0 top-0 z-20 w-32 rounded-xl border border-white/20 p-3 text-white shadow-lg transition-all duration-300"
          style={{
            transform: `translate3d(${card.x - 64}px, ${card.y - 38}px, 0) rotate(${card.rot}deg)`,
            background: `linear-gradient(135deg, ${card.item.palette[0]}, ${card.item.palette[1]})`,
          }}
        >
          <div className="font-mono text-[9px] uppercase tracking-wider opacity-80">{card.item.tag}</div>
          <div className="mt-1 text-xs font-semibold">{card.item.title}</div>
        </div>
      ))}
    </div>
  )
}
