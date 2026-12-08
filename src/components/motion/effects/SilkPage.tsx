'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { useElementVisibility } from '../useElementVisibility'
import type { BaseEffectProps } from '@/lib/motion'

export interface SilkPageProps extends BaseEffectProps {
  children: ReactNode
}

export function SilkPage({
  children,
  enabled = true,
  intensity = 0.75,
  qualityOverride,
  className = '',
}: SilkPageProps) {
  const { effectiveQuality, capabilities, isPageVisible, registerActiveEffect } = useMotion()
  const containerRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const isVisible = useElementVisibility(containerRef)

  // Static silk fallback on touch-primary devices or static/reduced mode
  const quality =
    !enabled || capabilities.isTouchPrimary
      ? 'static'
      : qualityOverride ?? effectiveQuality

  const pointerRef = useRef({ x: 0.5, y: 0.5, vx: 0, vy: 0, active: false })

  useEffect(() => {
    if (quality === 'static' || !isVisible || !isPageVisible) return

    const container = containerRef.current
    const canvas = canvasRef.current
    if (!container || !canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const unregister = registerActiveEffect()
    let rafId = 0
    let width = 0
    let height = 0

    const cols = quality === 'full' ? 26 : 16
    const rows = quality === 'full' ? 16 : 10
    const count = cols * rows
    const z = new Float32Array(count)
    const vz = new Float32Array(count)

    const resize = () => {
      const rect = container.getBoundingClientRect()
      width = Math.max(1, rect.width)
      height = Math.max(1, rect.height)
      const dpr = Math.min(quality === 'full' ? 1.5 : 1, window.devicePixelRatio || 1)
      canvas.width = Math.floor(width * dpr)
      canvas.height = Math.floor(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    resize()
    const ro = new ResizeObserver(() => { window.requestAnimationFrame(resize) })
    ro.observe(container)

    const onPointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect()
      const nx = (e.clientX - rect.left) / Math.max(1, rect.width)
      const ny = (e.clientY - rect.top) / Math.max(1, rect.height)
      pointerRef.current.vx = nx - pointerRef.current.x
      pointerRef.current.vy = ny - pointerRef.current.y
      pointerRef.current.x = nx
      pointerRef.current.y = ny
      pointerRef.current.active = true
    }

    const onPointerLeave = () => {
      pointerRef.current.active = false
    }

    container.addEventListener('pointermove', onPointerMove, { passive: true })
    container.addEventListener('pointerleave', onPointerLeave, { passive: true })

    let phase = 0
    const draw = () => {
      phase += 0.016
      const isDark = document.documentElement.classList.contains('dark')
      const ptr = pointerRef.current

      // Update spring-damper cloth heights
      for (let r = 0; r < rows; r += 1) {
        const ny = r / (rows - 1)
        for (let c = 0; c < cols; c += 1) {
          const nx = c / (cols - 1)
          const idx = r * cols + c
          const ambient =
            Math.sin(nx * 5.2 + phase) * Math.cos(ny * 3.8 - phase * 0.7) * 13 * intensity

          let target = ambient
          if (ptr.active) {
            const dist = Math.hypot(nx - ptr.x, ny - ptr.y)
            if (dist < 0.36) {
              const pull = (1 - dist / 0.36) * 40 * intensity
              target += pull * Math.cos(dist * 9)
            }
          }

          const force = (target - z[idx]) * 0.085
          vz[idx] = (vz[idx] + force) * 0.86
          z[idx] += vz[idx]
        }
      }

      ctx.clearRect(0, 0, width, height)

      // Render smooth silk ribbon bands with translucent sheen fill & crisp fold stroke
      const cellW = width / (cols - 1)
      const cellH = height / (rows - 1)
      const ribbonStep = Math.max(1, Math.floor(rows / 9))

      for (let r = 0; r < rows; r += ribbonStep) {
        ctx.beginPath()
        for (let c = 0; c < cols; c += 1) {
          const idx = r * cols + c
          const x = c * cellW
          const y = r * cellH + z[idx]
          if (c === 0) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
        }
        const alpha = isDark ? 0.28 : 0.22
        ctx.strokeStyle = isDark
          ? `rgba(148, 163, 184, ${alpha})`
          : `rgba(37, 99, 235, ${alpha})`
        ctx.lineWidth = 1.4
        ctx.stroke()

        // Subtle translucent silk ribbon fill below each primary wave
        ctx.lineTo(width, Math.min(height, r * cellH + cellH * 1.4))
        ctx.lineTo(0, Math.min(height, r * cellH + cellH * 1.4))
        ctx.closePath()
        const fillGrad = ctx.createLinearGradient(0, r * cellH - 12, 0, r * cellH + cellH * 1.4)
        fillGrad.addColorStop(0, isDark ? 'rgba(99, 102, 241, 0.07)' : 'rgba(37, 99, 235, 0.05)')
        fillGrad.addColorStop(1, 'rgba(0, 0, 0, 0)')
        ctx.fillStyle = fillGrad
        ctx.fill()
      }

      // Soft directional specular highlight around pointer
      if (ptr.active) {
        const gx = ptr.x * width
        const gy = ptr.y * height
        const grad = ctx.createRadialGradient(gx, gy, 10, gx, gy, Math.max(width, height) * 0.42)
        grad.addColorStop(0, isDark ? 'rgba(99, 102, 241, 0.22)' : 'rgba(37, 99, 235, 0.14)')
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)')
        ctx.fillStyle = grad
        ctx.fillRect(0, 0, width, height)
      }

      rafId = requestAnimationFrame(draw)
    }

    rafId = requestAnimationFrame(draw)

    return () => {
      cancelAnimationFrame(rafId)
      ro.disconnect()
      container.removeEventListener('pointermove', onPointerMove)
      container.removeEventListener('pointerleave', onPointerLeave)
      unregister()
    }
  }, [intensity, isPageVisible, isVisible, quality, registerActiveEffect])

  return (
    <div
      ref={containerRef}
      data-effect="silk-page"
      data-effect-number="02"
      data-quality={quality}
      className={`relative overflow-hidden ${className}`}
    >
      {/* Static high-craft silk composition (always available as fallback) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-70"
        style={{
          backgroundImage:
            'radial-gradient(ellipse 80% 55% at 50% 0%, rgba(59, 130, 246, 0.09), transparent 65%), linear-gradient(135deg, rgba(148, 163, 184, 0.05) 0%, transparent 45%, rgba(124, 58, 237, 0.05) 100%)',
        }}
      />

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
