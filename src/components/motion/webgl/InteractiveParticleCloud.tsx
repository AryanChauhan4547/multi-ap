'use client'

import { useEffect, useRef, type PointerEvent } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { useElementVisibility } from '@/components/motion/useElementVisibility'
import type { BaseEffectProps } from '@/lib/motion'
import { resizeCanvasToContainer } from './webgl2-utils'

export interface InteractiveParticleCloudProps extends BaseEffectProps {
  particleCount?: number
  className?: string
}

interface CloudPoint {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  homeX: number
  homeY: number
}

/**
 * Effect 53 — Interactive Particle Cloud
 * Bounded curl-flow 3D particle cloud reacting smoothly to cursor proximity.
 */
export function InteractiveParticleCloud({
  particleCount = 120,
  enabled = true,
  intensity = 0.85,
  qualityOverride,
  className = '',
}: InteractiveParticleCloudProps) {
  const { effectiveQuality, isPageVisible, registerActiveEffect } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality

  const rootRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const isVisible = useElementVisibility(rootRef)
  const pointerRef = useRef({ x: -999, y: -999, active: false })

  useEffect(() => {
    if (quality === 'static' || !isVisible || !isPageVisible) return
    const canvas = canvasRef.current
    const root = rootRef.current
    if (!canvas || !root) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const unregister = registerActiveEffect()
    const maxDpr = quality === 'full' ? 1.5 : 1.15
    let size = resizeCanvasToContainer(canvas, root, maxDpr)
    const count = Math.min(160, quality === 'full' ? particleCount : Math.round(particleCount * 0.55))

    const points: CloudPoint[] = Array.from({ length: count }, (_, i) => {
      const a = i * 2.39996
      const r = Math.sqrt((i + 0.5) / count) * 0.42
      const hx = 0.5 + Math.cos(a) * r
      const hy = 0.5 + Math.sin(a) * r
      return {
        x: hx,
        y: hy,
        z: (i % 7) / 7,
        vx: 0,
        vy: 0,
        homeX: hx,
        homeY: hy,
      }
    })

    const ro = new ResizeObserver(() => {
      window.requestAnimationFrame(() => {
        size = resizeCanvasToContainer(canvas, root, maxDpr)
      })
    })
    ro.observe(root)

    let rafId = 0
    const start = performance.now()

    const tick = (now: number) => {
      const t = (now - start) * 0.001
      const { width, height, dpr } = size
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, width, height)

      const dark = document.documentElement.classList.contains('dark')
      const baseAlpha = dark ? 0.55 : 0.48
      const rgb = dark ? '228,228,231' : '24,24,27'

      for (let i = 0; i < points.length; i++) {
        const pt = points[i]!
        const driftX = Math.sin(t * 0.8 + pt.homeY * 6) * 0.0005 * intensity
        const driftY = Math.cos(t * 0.7 + pt.homeX * 6) * 0.0005 * intensity

        pt.vx += (pt.homeX - pt.x) * 0.03 + driftX
        pt.vy += (pt.homeY - pt.y) * 0.03 + driftY

        if (pointerRef.current.active) {
          const px = pt.x * width
          const py = pt.y * height
          const dx = px - pointerRef.current.x
          const dy = py - pointerRef.current.y
          const d2 = dx * dx + dy * dy
          if (d2 > 1 && d2 < 140 * 140) {
            const d = Math.sqrt(d2)
            const push = ((140 - d) / 140) * 0.004 * intensity
            pt.vx += (dx / d) * push
            pt.vy += (dy / d) * push
          }
        }

        pt.vx *= 0.88
        pt.vy *= 0.88
        pt.x += pt.vx
        pt.y += pt.vy

        const radius = 1.2 + pt.z * 1.4
        ctx.beginPath()
        ctx.arc(pt.x * width, pt.y * height, radius, 0, Math.PI * 2)
        ctx.fillStyle = `rgba(${rgb}, ${(baseAlpha * (0.45 + pt.z * 0.55)).toFixed(3)})`
        ctx.fill()
      }

      rafId = window.requestAnimationFrame(tick)
    }

    rafId = window.requestAnimationFrame(tick)
    return () => {
      window.cancelAnimationFrame(rafId)
      ro.disconnect()
      unregister()
    }
  }, [intensity, isPageVisible, isVisible, particleCount, quality, registerActiveEffect])

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (quality === 'static' || !rootRef.current) return
    const rect = rootRef.current.getBoundingClientRect()
    pointerRef.current = { x: e.clientX - rect.left, y: e.clientY - rect.top, active: true }
  }

  return (
    <div
      ref={rootRef}
      onPointerMove={quality !== 'static' ? onPointerMove : undefined}
      onPointerLeave={() => {
        pointerRef.current.active = false
      }}
      data-effect="interactive-particle-cloud"
      data-effect-number="53"
      data-quality={quality}
      className={`relative overflow-hidden rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] ${className}`}
    >
      {quality === 'static' ? (
        <div className="h-full min-h-[180px] w-full bg-[radial-gradient(circle,rgba(148,163,184,0.22)_1px,transparent_1px)] [background-size:16px_16px]" />
      ) : (
        <canvas ref={canvasRef} aria-hidden="true" className="block h-full min-h-[180px] w-full" />
      )}
    </div>
  )
}
