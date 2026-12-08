'use client'

import { useEffect, useRef, type PointerEvent } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { useElementVisibility } from '@/components/motion/useElementVisibility'
import type { BaseEffectProps } from '@/lib/motion'
import { resizeCanvasToContainer } from './webgl2-utils'

export interface InteractiveVoxelFieldProps extends BaseEffectProps {
  gridSize?: number
  className?: string
}

/**
 * Effect 58 — Interactive Voxel Field
 * Isometric 3D voxel matrix elevating smoothly around pointer coordinates.
 */
export function InteractiveVoxelField({
  gridSize = 8,
  enabled = true,
  intensity = 0.85,
  qualityOverride,
  className = '',
}: InteractiveVoxelFieldProps) {
  const { effectiveQuality, isPageVisible, registerActiveEffect } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality

  const rootRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const isVisible = useElementVisibility(rootRef)
  const pointerRef = useRef({ x: 0.5, y: 0.5, active: false })

  useEffect(() => {
    if (quality === 'static' || !isVisible || !isPageVisible) return
    const canvas = canvasRef.current
    const root = rootRef.current
    if (!canvas || !root) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const unregister = registerActiveEffect()
    const maxColsX = quality === 'full' ? Math.max(8, gridSize + 3) : Math.max(6, gridSize)
    const colsY = quality === 'full' ? 5 : 4
    const heights = new Float32Array(maxColsX * colsY)
    let size = resizeCanvasToContainer(canvas, root, quality === 'full' ? 1.5 : 1)
    let resizeRaf = 0
    const ro = new ResizeObserver(() => {
      if (resizeRaf) cancelAnimationFrame(resizeRaf)
      resizeRaf = requestAnimationFrame(() => {
        size = resizeCanvasToContainer(canvas, root, quality === 'full' ? 1.5 : 1)
      })
    })
    ro.observe(root)

    let rafId = 0
    let lastDraw = 0
    const start = performance.now()

    const tick = (now: number) => {
      const minInterval = quality === 'balanced' ? 32 : 16
      if (now - lastDraw < minInterval) {
        rafId = window.requestAnimationFrame(tick)
        return
      }
      lastDraw = now
      const t = (now - start) * 0.0022
      const { width, height, dpr } = size
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, width, height)

      const dark = document.documentElement.classList.contains('dark')
      const colsX = Math.max(5, Math.min(maxColsX, Math.round(width / 68)))
      const tileW = Math.min(28, Math.max(14, width / ((colsX + colsY) * 1.12)))
      const tileH = tileW * 0.48
      // Center the entire isometric diamond mathematically inside the canvas
      const centerX = width * 0.5
      const centerY = height * 0.56

      for (let gx = 0; gx < colsX; gx++) {
        for (let gy = 0; gy < colsY; gy++) {
          const cxOffset = gx - (colsX - 1) * 0.5
          const cyOffset = gy - (colsY - 1) * 0.5
          const sx = centerX + (cxOffset - cyOffset) * tileW
          const sy = centerY + (cxOffset + cyOffset) * tileH

          const wave = Math.sin(t + gx * 0.62 + gy * 0.52) * 0.5 + 0.5
          const ripple = Math.cos(t * 0.85 - gx * 0.35 + gy * 0.7) * 0.5 + 0.5
          let targetH = (6 + wave * 15 + ripple * 7) * intensity
          if (pointerRef.current.active) {
            const dx = sx - pointerRef.current.x * width
            const dy = sy - pointerRef.current.y * height
            const dist = Math.hypot(dx, dy)
            if (dist < 130) {
              targetH += ((130 - dist) / 130) * 28 * intensity
            }
          }

          const idx = gx * colsY + gy
          heights[idx] = (heights[idx] ?? 0) + (targetH - (heights[idx] ?? 0)) * 0.16
          const h = Math.max(5, Math.min(height * 0.42, heights[idx] ?? 6))
          const elev = Math.min(1, h / 32)

          // Top diamond face (luminous indigo/sky in light mode, cyan/indigo in dark mode)
          ctx.beginPath()
          ctx.moveTo(sx, sy - h)
          ctx.lineTo(sx + tileW, sy + tileH - h)
          ctx.lineTo(sx, sy + tileH * 2 - h)
          ctx.lineTo(sx - tileW, sy + tileH - h)
          ctx.closePath()
          ctx.fillStyle = dark
            ? `rgba(${Math.round(56 + elev * 84)}, ${Math.round(130 + elev * 80)}, 246, ${0.26 + elev * 0.32})`
            : `rgba(${Math.round(59 + elev * 30)}, ${Math.round(130 + elev * 20)}, 246, ${0.22 + elev * 0.28})`
          ctx.fill()
          ctx.strokeStyle = dark
            ? `rgba(147, 197, 253, ${0.32 + elev * 0.28})`
            : `rgba(37, 99, 235, ${0.28 + elev * 0.22})`
          ctx.lineWidth = 0.95
          ctx.stroke()

          // Right depth wall
          ctx.beginPath()
          ctx.moveTo(sx + tileW, sy + tileH - h)
          ctx.lineTo(sx + tileW, sy + tileH)
          ctx.lineTo(sx, sy + tileH * 2)
          ctx.lineTo(sx, sy + tileH * 2 - h)
          ctx.closePath()
          ctx.fillStyle = dark
            ? `rgba(30, 64, 175, ${0.34 + elev * 0.22})`
            : `rgba(37, 99, 235, ${0.14 + elev * 0.16})`
          ctx.fill()

          // Left depth wall
          ctx.beginPath()
          ctx.moveTo(sx - tileW, sy + tileH - h)
          ctx.lineTo(sx, sy + tileH * 2 - h)
          ctx.lineTo(sx, sy + tileH * 2)
          ctx.lineTo(sx - tileW, sy + tileH)
          ctx.closePath()
          ctx.fillStyle = dark
            ? `rgba(79, 70, 229, ${0.42 + elev * 0.24})`
            : `rgba(79, 70, 229, ${0.24 + elev * 0.2})`
          ctx.fill()
        }
      }

      rafId = window.requestAnimationFrame(tick)
    }

    rafId = window.requestAnimationFrame(tick)
    return () => {
      window.cancelAnimationFrame(rafId)
      if (resizeRaf) cancelAnimationFrame(resizeRaf)
      ro.disconnect()
      unregister()
    }
  }, [gridSize, intensity, isPageVisible, isVisible, quality, registerActiveEffect])

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (quality === 'static' || !rootRef.current) return
    const rect = rootRef.current.getBoundingClientRect()
    pointerRef.current = {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width))),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height))),
      active: true,
    }
  }

  return (
    <div
      ref={rootRef}
      onPointerMove={quality !== 'static' ? onPointerMove : undefined}
      onPointerLeave={() => {
        pointerRef.current.active = false
      }}
      data-effect="interactive-voxel-field"
      data-effect-number="58"
      data-quality={quality}
      className={`relative overflow-hidden rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] ${className}`}
    >
      {quality === 'static' ? (
        <div className="grid min-h-[190px] grid-cols-6 gap-1.5 p-6">
          {Array.from({ length: 18 }).map((_, i) => (
            <div key={i} className="rounded border border-[var(--ds-line)] bg-[var(--ds-panel-2)]" />
          ))}
        </div>
      ) : (
        <canvas ref={canvasRef} aria-hidden="true" className="block h-full w-full" />
      )}
    </div>
  )
}
