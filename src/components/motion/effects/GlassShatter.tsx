'use client'

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import type { BaseEffectProps } from '@/lib/motion'

interface Shard {
  cx: number
  cy: number
  points: Array<[number, number]>
  vx: number
  vy: number
  vz: number
  rot: number
  vrot: number
  alpha: number
  specular: number
}

export interface GlassShatterProps extends BaseEffectProps {
  frontContent: ReactNode
  revealedContent: ReactNode
  triggerLabel?: string
  resetLabel?: string
  onShatterComplete?: () => void
}

export function GlassShatter({
  frontContent,
  revealedContent,
  triggerLabel = 'Trigger Glass Shatter',
  resetLabel = 'Restore Glass',
  enabled = true,
  intensity = 0.85,
  qualityOverride,
  className = '',
  onShatterComplete,
}: GlassShatterProps) {
  const { effectiveQuality, isPageVisible, registerActiveEffect } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality

  const [state, setState] = useState<'intact' | 'shattering' | 'revealed'>('intact')
  const containerRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const rafRef = useRef<number>(0)
  const unregisterRef = useRef<(() => void) | null>(null)

  const cleanup = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = 0
    }
    if (unregisterRef.current) {
      unregisterRef.current()
      unregisterRef.current = null
    }
  }, [])

  useEffect(() => cleanup, [cleanup])

  const triggerShatter = useCallback(() => {
    if (state !== 'intact') return

    // Static / reduced-motion fallback: instant clean transition, never blocks access
    if (quality === 'static' || !isPageVisible) {
      setState('revealed')
      onShatterComplete?.()
      return
    }

    const container = containerRef.current
    const canvas = canvasRef.current
    if (!container || !canvas) {
      setState('revealed')
      onShatterComplete?.()
      return
    }

    const ctx = canvas.getContext('2d')
    if (!ctx) {
      setState('revealed')
      onShatterComplete?.()
      return
    }

    const rect = container.getBoundingClientRect()
    const dpr = Math.min(quality === 'full' ? 2 : 1.25, window.devicePixelRatio || 1)
    canvas.width = Math.max(1, Math.floor(rect.width * dpr))
    canvas.height = Math.max(1, Math.floor(rect.height * dpr))
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    const cols = quality === 'full' ? 8 : 5
    const rows = quality === 'full' ? 6 : 4
    const cellW = rect.width / cols
    const cellH = rect.height / rows
    const originX = rect.width * 0.5
    const originY = rect.height * 0.5
    const shards: Shard[] = []

    // Deterministic jittered fracture grid (bounded shard count <= 48)
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const x0 = c * cellW
        const y0 = r * cellH
        const cx = x0 + cellW * 0.5
        const cy = y0 + cellH * 0.5
        const dx = cx - originX
        const dy = cy - originY
        const dist = Math.hypot(dx, dy) + 1
        const speed = (2.4 + (1 - Math.min(1, dist / (rect.width * 0.7))) * 4.5) * intensity

        const jx = ((r * 13 + c * 7) % 11 - 5) * 1.4
        const jy = ((r * 5 + c * 17) % 11 - 5) * 1.4

        shards.push({
          cx,
          cy,
          points: [
            [x0 - cx + jx, y0 - cy],
            [x0 + cellW - cx, y0 - cy + jy],
            [x0 + cellW - cx - jx * 0.6, y0 + cellH - cy],
            [x0 - cx, y0 + cellH - cy - jy * 0.6],
          ],
          vx: (dx / dist) * speed + ((c % 3) - 1) * 0.8,
          vy: (dy / dist) * speed - 1.5,
          vz: 0.008 + ((r + c) % 4) * 0.004,
          rot: 0,
          vrot: ((c % 2 === 0 ? 1 : -1) * (0.03 + ((r * 3 + c) % 5) * 0.012)) * intensity,
          alpha: 1,
          specular: 0.14 + ((r * 7 + c * 3) % 5) * 0.05,
        })
      }
    }

    setState('shattering')
    unregisterRef.current?.()
    unregisterRef.current = registerActiveEffect()
    const startedAt = performance.now()
    const durationMs = 760

    const renderFrame = (now: number) => {
      const progress = Math.min(1, (now - startedAt) / durationMs)
      ctx.clearRect(0, 0, rect.width, rect.height)

      for (const s of shards) {
        s.cx += s.vx
        s.cy += s.vy
        s.vy += 0.34 // Gravity
        s.rot += s.vrot
        const scale = Math.max(0.2, 1 - progress * s.vz * 38)
        s.alpha = Math.max(0, 1 - progress * 1.15)

        ctx.save()
        ctx.translate(s.cx, s.cy)
        ctx.rotate(s.rot)
        ctx.scale(scale, scale)
        ctx.beginPath()
        s.points.forEach(([px, py], idx) => {
          if (idx === 0) ctx.moveTo(px, py)
          else ctx.lineTo(px, py)
        })
        ctx.closePath()

        ctx.fillStyle = `rgba(148, 163, 184, ${(s.alpha * 0.38).toFixed(3)})`
        ctx.fill()
        ctx.strokeStyle = `rgba(255, 255, 255, ${(s.alpha * (0.35 + s.specular)).toFixed(3)})`
        ctx.lineWidth = 1.1
        ctx.stroke()
        ctx.restore()
      }

      if (progress < 1) {
        rafRef.current = requestAnimationFrame(renderFrame)
      } else {
        ctx.clearRect(0, 0, rect.width, rect.height)
        rafRef.current = 0
        unregisterRef.current?.()
        unregisterRef.current = null
        setState('revealed')
        onShatterComplete?.()
      }
    }

    rafRef.current = requestAnimationFrame(renderFrame)
  }, [intensity, isPageVisible, onShatterComplete, quality, registerActiveEffect, state])

  const reset = useCallback(() => {
    cleanup()
    setState('intact')
  }, [cleanup])

  return (
    <div
      ref={containerRef}
      data-effect="glass-shatter"
      data-effect-number="01"
      data-quality={quality}
      className={`relative grid overflow-hidden rounded-2xl border border-[var(--ds-line)] bg-[var(--ds-panel)] ${className}`}
    >
      {/* Revealed destination is always mounted in DOM for accessibility */}
      <div
        className={`col-start-1 row-start-1 transition-opacity duration-300 ${
          state === 'revealed' ? 'opacity-100' : state === 'shattering' ? 'opacity-90' : 'opacity-0 pointer-events-none'
        }`}
        aria-hidden={state === 'intact'}
      >
        {revealedContent}
        {state === 'revealed' && (
          <div className="border-t border-[var(--ds-line)] bg-[var(--ds-panel-2)] px-4 py-2 text-right">
            <button
              type="button"
              onClick={reset}
              className="rounded-md border border-[var(--ds-line)] bg-[var(--ds-panel)] px-2.5 py-1 text-xs font-medium text-[var(--ds-text)] hover:bg-[var(--ds-hover)]"
            >
              {resetLabel}
            </button>
          </div>
        )}
      </div>

      {/* Intact glass overlay — stacked in grid cell (1,1) so container height fits front content without clipping */}
      {state === 'intact' && (
        <div className="col-start-1 row-start-1 z-10 flex flex-col justify-between bg-[var(--ds-panel)]/95 p-6 backdrop-blur-md">
          <div>{frontContent}</div>
          <div className="pt-4">
            <button
              type="button"
              onClick={triggerShatter}
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-[var(--ds-accent)] px-4 text-xs font-semibold text-white shadow-sm transition-transform duration-150 hover:opacity-95 active:scale-[0.98]"
            >
              {triggerLabel}
            </button>
          </div>
        </div>
      )}

      {/* Shatter fracture canvas */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 z-20 h-full w-full ${
          state === 'shattering' ? 'block' : 'hidden'
        }`}
      />
    </div>
  )
}
