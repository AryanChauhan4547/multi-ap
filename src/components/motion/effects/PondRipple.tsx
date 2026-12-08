'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { useElementVisibility } from '../useElementVisibility'
import type { BaseEffectProps } from '@/lib/motion'

export interface PondRippleProps extends BaseEffectProps {
  children?: ReactNode
}

export function PondRipple({
  children,
  enabled = true,
  intensity = 0.7,
  qualityOverride,
  className = '',
}: PondRippleProps) {
  const { effectiveQuality, isPageVisible, registerActiveEffect } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality
  const containerRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const isVisible = useElementVisibility(containerRef)

  useEffect(() => {
    if (quality === 'static' || !isVisible || !isPageVisible) return
    const container = containerRef.current
    const canvas = canvasRef.current
    if (!container || !canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const unregister = registerActiveEffect()
    const cols = quality === 'full' ? 108 : 56
    const rows = quality === 'full' ? 56 : 30
    const size = cols * rows
    let prev = new Float32Array(size)
    let curr = new Float32Array(size)
    let rafId = 0
    let running = false
    let lastSimTick = 0
    let lastMoveAt = 0
    const SIM_STEP_MS = 38 // ~26 Hz calm natural pond wave velocity

    canvas.width = cols
    canvas.height = rows
    const imgData = ctx.createImageData(cols, rows)

    const startLoop = () => {
      if (!running) {
        running = true
        lastSimTick = 0
        rafId = requestAnimationFrame(step)
      }
    }

    const disturb = (clientX: number, clientY: number, strength = 95) => {
      const rect = container.getBoundingClientRect()
      const gx = Math.floor(((clientX - rect.left) / Math.max(1, rect.width)) * cols)
      const gy = Math.floor(((clientY - rect.top) / Math.max(1, rect.height)) * rows)
      if (gx > 1 && gx < cols - 2 && gy > 1 && gy < rows - 2) {
        curr[gy * cols + gx] = strength * intensity
        startLoop()
      }
    }

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now()
      if (now - lastMoveAt < 75) return
      lastMoveAt = now
      disturb(e.clientX, e.clientY, 95)
    }
    const onPointerDown = (e: PointerEvent) => disturb(e.clientX, e.clientY, 185)

    container.addEventListener('pointermove', onPointerMove, { passive: true })
    container.addEventListener('pointerdown', onPointerDown, { passive: true })

    // Seed gentle initial concentric ripples + calm ambient droplets
    curr[Math.floor(rows * 0.5) * cols + Math.floor(cols * 0.35)] = 125 * intensity
    curr[Math.floor(rows * 0.45) * cols + Math.floor(cols * 0.68)] = 105 * intensity

    const dropletTimer = window.setInterval(() => {
      if (!isVisible || !isPageVisible) return
      const gx = 3 + Math.floor(Math.random() * Math.max(1, cols - 6))
      const gy = 3 + Math.floor(Math.random() * Math.max(1, rows - 6))
      curr[gy * cols + gx] = (85 + Math.random() * 45) * intensity
      startLoop()
    }, 3800)

    const step = (now: number) => {
      if (lastSimTick !== 0 && now - lastSimTick < SIM_STEP_MS) {
        rafId = requestAnimationFrame(step)
        return
      }
      lastSimTick = now

      const isDark = document.documentElement.classList.contains('dark')
      const damping = 0.984
      const data = imgData.data
      let energy = 0

      for (let y = 1; y < rows - 1; y += 1) {
        const rowOffset = y * cols
        for (let x = 1; x < cols - 1; x += 1) {
          const idx = rowOffset + x
          const val =
            ((prev[idx - 1] + prev[idx + 1] + prev[idx - cols] + prev[idx + cols]) * 0.5 - curr[idx]) *
            damping
          curr[idx] = val
          energy += Math.abs(val)

          const shade = Math.max(-55, Math.min(65, val * 0.85))
          const crest = Math.max(0, val - 10) * 1.4
          const p = idx * 4
          if (isDark) {
            data[p] = Math.max(0, Math.min(255, 10 + shade * 1.1 + crest))
            data[p + 1] = Math.max(0, Math.min(255, 42 + shade * 2.1 + crest * 1.4))
            data[p + 2] = Math.max(0, Math.min(255, 78 + shade * 2.5 + crest * 1.6))
            data[p + 3] = 225
          } else {
            data[p] = Math.max(0, Math.min(255, 196 + shade * 1.0 + crest * 0.9))
            data[p + 1] = Math.max(0, Math.min(255, 228 + shade * 1.1 + crest * 0.8))
            data[p + 2] = Math.max(0, Math.min(255, 250 + shade * 0.6 + crest * 0.4))
            data[p + 3] = 225
          }
        }
      }

      ctx.putImageData(imgData, 0, 0)
      const tmp = prev
      prev = curr
      curr = tmp

      // Pause automatically once waves settle so no idle animation loop burns CPU/GPU
      if (energy > 0.35) {
        rafId = requestAnimationFrame(step)
      } else {
        running = false
        rafId = 0
      }
    }

    startLoop()

    return () => {
      running = false
      window.clearInterval(dropletTimer)
      if (rafId) cancelAnimationFrame(rafId)
      container.removeEventListener('pointermove', onPointerMove)
      container.removeEventListener('pointerdown', onPointerDown)
      unregister()
    }
  }, [intensity, isPageVisible, isVisible, quality, registerActiveEffect])

  return (
    <div
      ref={containerRef}
      data-effect="pond-ripple"
      data-effect-number="05"
      data-quality={quality}
      className={`relative overflow-hidden rounded-2xl border border-[var(--ds-line)] bg-[var(--ds-panel-2)] ${className}`}
    >
      {quality === 'static' ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 35% 40%, rgba(59, 130, 246, 0.16), transparent 52%), radial-gradient(circle at 70% 60%, rgba(20, 184, 166, 0.14), transparent 55%)',
          }}
        />
      ) : (
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full"
          style={{ imageRendering: 'auto' }}
        />
      )}
      <div className="relative z-10">{children}</div>
    </div>
  )
}
