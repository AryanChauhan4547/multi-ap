'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { useElementVisibility } from '../useElementVisibility'
import type { BaseEffectProps } from '@/lib/motion'

export interface RepulsionFieldProps extends BaseEffectProps {
  children?: ReactNode
}

/**
 * Effect 26 — Repulsion Field
 * Inverse-square radial repulsion parting a bounded lattice of nodes around the cursor.
 */
export function RepulsionField({
  children,
  enabled = true,
  intensity = 0.8,
  qualityOverride,
  className = '',
}: RepulsionFieldProps) {
  const { effectiveQuality, capabilities, isPageVisible, registerActiveEffect } = useMotion()
  const quality =
    !enabled || capabilities.isTouchPrimary ? 'static' : qualityOverride ?? effectiveQuality

  const rootRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const isVisible = useElementVisibility(rootRef)

  useEffect(() => {
    if (quality === 'static' || !isVisible || !isPageVisible) return
    const root = rootRef.current
    const canvas = canvasRef.current
    if (!root || !canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const unregister = registerActiveEffect()
    let width = 0
    let height = 0
    let rafId = 0

    interface Dot {
      ox: number
      oy: number
      x: number
      y: number
      vx: number
      vy: number
    }

    let dots: Dot[] = []
    const ptr = { x: -999, y: -999, active: false }

    const resize = () => {
      const rect = root.getBoundingClientRect()
      width = Math.max(1, rect.width)
      height = Math.max(1, rect.height)
      const dpr = Math.min(1.5, window.devicePixelRatio || 1)
      canvas.width = Math.floor(width * dpr)
      canvas.height = Math.floor(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

      const cols = quality === 'full' ? 11 : 7
      const rows = quality === 'full' ? 8 : 5
      dots = []
      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          const ox = ((c + 0.5) / cols) * width
          const oy = ((r + 0.5) / rows) * height
          dots.push({ ox, oy, x: ox, y: oy, vx: 0, vy: 0 })
        }
      }
    }

    resize()
    const ro = new ResizeObserver(() => { window.requestAnimationFrame(resize) })
    ro.observe(root)

    const onMove = (e: PointerEvent) => {
      const rect = root.getBoundingClientRect()
      ptr.x = e.clientX - rect.left
      ptr.y = e.clientY - rect.top
      ptr.active = true
    }

    const onLeave = () => {
      ptr.active = false
    }

    root.addEventListener('pointermove', onMove, { passive: true })
    root.addEventListener('pointerleave', onLeave, { passive: true })

    const draw = () => {
      const isDark = document.documentElement.classList.contains('dark')
      ctx.clearRect(0, 0, width, height)
      const radius = 135 * intensity

      for (const d of dots) {
        if (ptr.active) {
          const dx = d.x - ptr.x
          const dy = d.y - ptr.y
          const dist = Math.hypot(dx, dy)
          if (dist < radius && dist > 0.5) {
            const force = ((1 - dist / radius) * 6.5 * intensity)
            d.vx += (dx / dist) * force
            d.vy += (dy / dist) * force
          }
        }
        // Spring return to home position
        d.vx = (d.vx + (d.ox - d.x) * 0.12) * 0.8
        d.vy = (d.vy + (d.oy - d.y) * 0.12) * 0.8
        d.x += d.vx
        d.y += d.vy

        ctx.beginPath()
        ctx.arc(d.x, d.y, 2, 0, Math.PI * 2)
        ctx.fillStyle = isDark ? 'rgba(203, 213, 225, 0.36)' : 'rgba(15, 23, 42, 0.22)'
        ctx.fill()
      }

      rafId = requestAnimationFrame(draw)
    }

    rafId = requestAnimationFrame(draw)
    return () => {
      cancelAnimationFrame(rafId)
      ro.disconnect()
      root.removeEventListener('pointermove', onMove)
      root.removeEventListener('pointerleave', onLeave)
      unregister()
    }
  }, [intensity, isPageVisible, isVisible, quality, registerActiveEffect])

  return (
    <div
      ref={rootRef}
      data-effect="repulsion-field"
      data-effect-number="26"
      data-quality={quality}
      className={`relative overflow-hidden ${className}`}
    >
      {quality !== 'static' && (
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full"
        />
      )}
      <div className="relative z-10">{children}</div>
    </div>
  )
}
