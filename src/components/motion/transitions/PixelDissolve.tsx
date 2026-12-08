'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import type { BaseEffectProps } from '@/lib/motion'

export interface PixelDissolveProps extends BaseEffectProps {
  activeKey: string | number
  children: ReactNode
  tileColor?: string
}

/**
 * Effect 13 — Pixel Dissolve
 * Deterministic pseudo-random matrix tile dissolve rendered on an ephemeral Canvas 2D overlay.
 */
export function PixelDissolve({
  activeKey,
  children,
  tileColor = '#0F172A',
  enabled = true,
  qualityOverride,
  className = '',
}: PixelDissolveProps) {
  const { effectiveQuality, isPageVisible, registerActiveEffect } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality
  const rootRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const prevKeyRef = useRef<string | number>(activeKey)

  useEffect(() => {
    if (prevKeyRef.current === activeKey) return
    prevKeyRef.current = activeKey
    if (quality === 'static' || !isPageVisible) return

    const root = rootRef.current
    const canvas = canvasRef.current
    if (!root || !canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const rect = root.getBoundingClientRect()
    const w = Math.max(1, Math.floor(rect.width))
    const h = Math.max(1, Math.floor(rect.height))
    canvas.width = w
    canvas.height = h
    canvas.style.display = 'block'

    const cols = quality === 'full' ? 14 : 9
    const rows = quality === 'full' ? 9 : 6
    const cellW = w / cols
    const cellH = h / rows

    // Deterministic threshold per tile so dissolve looks organic without Math.random flicker
    const thresholds = new Float32Array(cols * rows)
    for (let i = 0; i < thresholds.length; i += 1) {
      thresholds[i] = ((Math.sin(i * 12.9898 + 78.233) * 43758.5453) % 1 + 1) % 1
    }

    const unregister = registerActiveEffect()
    const startedAt = performance.now()
    const durationMs = 520
    let rafId = 0

    const tick = (now: number) => {
      const p = Math.min(1, (now - startedAt) / durationMs)
      ctx.clearRect(0, 0, w, h)
      ctx.fillStyle = tileColor

      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          const t = thresholds[r * cols + c]!
          // Tiles appear briefly then clear as p approaches 1
          const visible = p < 0.35 ? t < p / 0.35 : t > (p - 0.35) / 0.65
          if (visible) {
            ctx.fillRect(Math.floor(c * cellW), Math.floor(r * cellH), Math.ceil(cellW) + 1, Math.ceil(cellH) + 1)
          }
        }
      }

      if (p < 1) {
        rafId = requestAnimationFrame(tick)
      } else {
        ctx.clearRect(0, 0, w, h)
        canvas.style.display = 'none'
        unregister()
      }
    }

    rafId = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(rafId)
      canvas.style.display = 'none'
      unregister()
    }
  }, [activeKey, isPageVisible, quality, registerActiveEffect, tileColor])

  return (
    <div
      ref={rootRef}
      data-effect="pixel-dissolve"
      data-effect-number="13"
      data-quality={quality}
      className={`relative overflow-hidden ${className}`}
    >
      {children}
      {quality !== 'static' && (
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-20 hidden h-full w-full"
        />
      )}
    </div>
  )
}
