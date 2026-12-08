'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { useElementVisibility } from '../useElementVisibility'
import type { BaseEffectProps } from '@/lib/motion'

export interface ParticleAttractionProps extends BaseEffectProps {
  children?: ReactNode
}

/**
 * Effect 25 — Particle Attraction
 * Bounded 2D lattice particle field smoothly drawn toward cursor proximity with spring return.
 */
export function ParticleAttraction({
  children,
  enabled = true,
  intensity = 0.8,
  qualityOverride,
  className = '',
}: ParticleAttractionProps) {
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

    interface Node {
      ox: number
      oy: number
      x: number
      y: number
      vx: number
      vy: number
    }

    let nodes: Node[] = []
    const ptr = { x: 0, y: 0, active: false }

    const buildGrid = () => {
      const rect = root.getBoundingClientRect()
      width = Math.max(1, rect.width)
      height = Math.max(1, rect.height)
      const dpr = Math.min(1.5, window.devicePixelRatio || 1)
      canvas.width = Math.floor(width * dpr)
      canvas.height = Math.floor(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

      const cols = quality === 'full' ? 12 : 8
      const rows = quality === 'full' ? 8 : 5
      nodes = []
      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          const ox = ((c + 0.5) / cols) * width
          const oy = ((r + 0.5) / rows) * height
          nodes.push({ ox, oy, x: ox, y: oy, vx: 0, vy: 0 })
        }
      }
    }

    buildGrid()
    const ro = new ResizeObserver(() => { window.requestAnimationFrame(buildGrid) })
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
      const radius = 190 * intensity
      const activeNodes: Node[] = []

      for (const n of nodes) {
        let tx = n.ox
        let ty = n.oy
        let influence = 0
        if (ptr.active) {
          const dx = ptr.x - n.ox
          const dy = ptr.y - n.oy
          const dist = Math.hypot(dx, dy)
          if (dist < radius && dist > 1) {
            influence = 1 - dist / radius
            const pull = influence * 0.45 * intensity
            tx = n.ox + dx * pull
            ty = n.oy + dy * pull
            activeNodes.push(n)
          }
        }
        n.vx = (n.vx + (tx - n.x) * 0.14) * 0.82
        n.vy = (n.vy + (ty - n.y) * 0.14) * 0.82
        n.x += n.vx
        n.y += n.vy

        ctx.beginPath()
        ctx.arc(n.x, n.y, 2.0 + influence * 1.4, 0, Math.PI * 2)
        ctx.fillStyle = isDark
          ? `rgba(148, 163, 184, ${(0.28 + influence * 0.42).toFixed(2)})`
          : `rgba(37, 99, 235, ${(0.22 + influence * 0.38).toFixed(2)})`
        ctx.fill()
      }

      // Draw subtle architectural constellation threads between pulled particles near pointer
      if (activeNodes.length > 1) {
        const linkDist = 115
        ctx.lineWidth = 0.85
        for (let i = 0; i < activeNodes.length; i += 1) {
          const a = activeNodes[i]
          for (let j = i + 1; j < activeNodes.length; j += 1) {
            const b = activeNodes[j]
            const d = Math.hypot(a.x - b.x, a.y - b.y)
            if (d < linkDist) {
              const alpha = (1 - d / linkDist) * (isDark ? 0.28 : 0.22)
              ctx.strokeStyle = isDark
                ? `rgba(129, 140, 248, ${alpha.toFixed(3)})`
                : `rgba(37, 99, 235, ${alpha.toFixed(3)})`
              ctx.beginPath()
              ctx.moveTo(a.x, a.y)
              ctx.lineTo(b.x, b.y)
              ctx.stroke()
            }
          }
        }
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
      data-effect="particle-attraction"
      data-effect-number="25"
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
