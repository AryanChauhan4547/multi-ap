'use client'

import { useCallback, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import type { BaseEffectProps } from '@/lib/motion'

export interface FlashlightModeProps extends BaseEffectProps {
  children: ReactNode
  radiusPx?: number
  variant?: 'showcase' | 'chrome'
}

export function FlashlightMode({
  children,
  radiusPx = 220,
  variant = 'showcase',
  enabled = true,
  intensity = 0.8,
  qualityOverride,
  className = '',
}: FlashlightModeProps) {
  const { effectiveQuality } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality

  const containerRef = useRef<HTMLDivElement>(null)
  const chromeOverlayRef = useRef<HTMLDivElement>(null)
  const showcaseOverlayRef = useRef<HTMLDivElement>(null)
  const posRef = useRef({ x: 50, y: 45 })
  const [revealAll, setRevealAll] = useState(false)

  const activeSpotlight = quality !== 'static' && !revealAll
  const effectiveRadius = Math.round(radiusPx * (0.7 + intensity * 0.4))

  const applyShowcaseOverlay = useCallback(
    (xPct: number, yPct: number) => {
      const overlay = showcaseOverlayRef.current
      if (!overlay) return
      overlay.style.background = `radial-gradient(${effectiveRadius}px circle at ${xPct.toFixed(1)}% ${yPct.toFixed(1)}%, rgba(59, 130, 246, 0.08) 0%, rgba(11, 12, 16, 0.25) 45%, rgba(11, 12, 16, 0.78) 100%)`
    },
    [effectiveRadius],
  )

  const handleChromePointerMove = useCallback(
    (e: PointerEvent<HTMLDivElement>) => {
      const el = containerRef.current
      const overlay = chromeOverlayRef.current
      if (!el || !overlay) return
      const rect = el.getBoundingClientRect()
      const x = e.clientX - rect.left
      const y = e.clientY - rect.top
      overlay.style.opacity = '1'
      overlay.style.background = `radial-gradient(${effectiveRadius}px circle at ${x}px ${y}px, rgba(99,102,241,0.13), transparent 72%)`
    },
    [effectiveRadius],
  )

  const handleChromePointerLeave = useCallback(() => {
    if (chromeOverlayRef.current) {
      chromeOverlayRef.current.style.opacity = '0'
    }
  }, [])

  const handlePointerMove = useCallback(
    (e: PointerEvent<HTMLDivElement>) => {
      const el = containerRef.current
      if (!el) return
      const rect = el.getBoundingClientRect()
      const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100))
      const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / Math.max(1, rect.height)) * 100))
      posRef.current = { x, y }
      applyShowcaseOverlay(x, y)
    },
    [applyShowcaseOverlay],
  )

  const handleKeyDown = useCallback(
    (e: KeyboardEvent<HTMLDivElement>) => {
      if (e.key === 'ArrowRight') {
        e.preventDefault()
        posRef.current.x = Math.min(100, posRef.current.x + 8)
        applyShowcaseOverlay(posRef.current.x, posRef.current.y)
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        posRef.current.x = Math.max(0, posRef.current.x - 8)
        applyShowcaseOverlay(posRef.current.x, posRef.current.y)
      } else if (e.key === 'ArrowDown') {
        e.preventDefault()
        posRef.current.y = Math.min(100, posRef.current.y + 8)
        applyShowcaseOverlay(posRef.current.x, posRef.current.y)
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        posRef.current.y = Math.max(0, posRef.current.y - 8)
        applyShowcaseOverlay(posRef.current.x, posRef.current.y)
      }
    },
    [applyShowcaseOverlay],
  )

  if (variant === 'chrome') {
    return (
      <div
        ref={containerRef}
        onPointerMove={activeSpotlight ? handleChromePointerMove : undefined}
        onPointerLeave={activeSpotlight ? handleChromePointerLeave : undefined}
        data-effect="flashlight-mode"
        data-effect-number="03"
        data-quality={quality}
        className={`relative ${className}`}
      >
        {activeSpotlight && (
          <div
            ref={chromeOverlayRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-0 opacity-0 transition-opacity duration-150"
          />
        )}
        {children}
      </div>
    )
  }

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      onPointerMove={activeSpotlight ? handlePointerMove : undefined}
      onKeyDown={activeSpotlight ? handleKeyDown : undefined}
      data-effect="flashlight-mode"
      data-effect-number="03"
      data-quality={quality}
      aria-label="Interactive spotlight showcase (use pointer, arrow keys, or Reveal All)"
      className={`relative overflow-hidden rounded-2xl border border-[var(--ds-line)] bg-[#0B0C10] text-[#F4F4F5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ds-accent)] ${className}`}
    >
      <div className="relative z-20 flex items-center justify-between border-b border-white/10 px-4 py-2 text-xs">
        <span className="font-mono text-[11px] text-zinc-400">
          {activeSpotlight ? 'Flashlight Spotlight Active · Move pointer or arrow keys' : 'Static Full Visibility'}
        </span>
        {quality === 'static' ? (
          <span className="rounded-md border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-medium text-zinc-400">
            Static Fallback
          </span>
        ) : (
          <button
            type="button"
            onClick={() => setRevealAll((p) => !p)}
            className="rounded-md border border-white/15 bg-white/10 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-white/20"
          >
            {revealAll ? 'Enable Spotlight' : 'Reveal All'}
          </button>
        )}
      </div>

      <div className="relative p-6">
        {children}

        {activeSpotlight && (
          <div
            ref={showcaseOverlayRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 transition-[background] duration-75"
            style={{
              background: `radial-gradient(${effectiveRadius}px circle at 50% 45%, rgba(59, 130, 246, 0.08) 0%, rgba(11, 12, 16, 0.25) 45%, rgba(11, 12, 16, 0.78) 100%)`,
            }}
          />
        )}
      </div>
    </div>
  )
}
