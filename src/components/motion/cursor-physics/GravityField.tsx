'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { useElementVisibility } from '../useElementVisibility'
import type { BaseEffectProps } from '@/lib/motion'

export interface GravityFieldProps extends BaseEffectProps {
  children?: ReactNode
}

/**
 * Effect 29 — Interactive Gravity Field
 * Orbital gravitational well bending lightweight particles into smooth Keplerian arcs around the cursor.
 */
export function GravityField({
  children,
  enabled = true,
  intensity = 0.8,
  qualityOverride,
  className = '',
}: GravityFieldProps) {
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
    let width = 300
    let height = 200
    let rafId = 0

    interface Body {
      x: number
      y: number
      vx: number
      vy: number
      r: number
    }

    const count = quality === 'full' ? 38 : 22
    const bodies: Body[] = []
    const well = { x: 150, y: 100, boost: 1 }

    const init = () => {
      const rect = root.getBoundingClientRect()
      width = Math.max(1, rect.width)
      height = Math.max(1, rect.height)
      const dpr = Math.min(1.5, window.devicePixelRatio || 1)
      canvas.width = Math.floor(width * dpr)
      canvas.height = Math.floor(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      well.x = width * 0.5
      well.y = height * 0.5

      bodies.length = 0
      for (let i = 0; i < count; i += 1) {
        const angle = (i / count) * Math.PI * 2
        const dist = 48 + (i % 5) * 24
        bodies.push({
          x: well.x + Math.cos(angle) * dist,
          y: well.y + Math.sin(angle) * dist,
          vx: -Math.sin(angle) * 1.4,
          vy: Math.cos(angle) * 1.4,
          r: 1.6 + (i % 3) * 0.6,
        })
      }
    }

    init()
    const ro = new ResizeObserver(() => { window.requestAnimationFrame(init) })
    ro.observe(root)

    const onMove = (e: PointerEvent) => {
      const rect = root.getBoundingClientRect()
      well.x = e.clientX - rect.left
      well.y = e.clientY - rect.top
    }
    const onDown = () => {
      well.boost = 2.4
    }
    const onUp = () => {
      well.boost = 1
    }

    root.addEventListener('pointermove', onMove, { passive: true })
    root.addEventListener('pointerdown', onDown, { passive: true })
    window.addEventListener('pointerup', onUp, { passive: true })

    const draw = () => {
      const isDark = document.documentElement.classList.contains('dark')
      ctx.clearRect(0, 0, width, height)

      for (const b of bodies) {
        const dx = well.x - b.x
        const dy = well.y - b.y
        const distSq = Math.max(900, dx * dx + dy * dy)
        const dist = Math.sqrt(distSq)
        const grav = (115 * intensity * well.boost) / distSq
        b.vx = (b.vx + (dx / dist) * grav) * 0.992
        b.vy = (b.vy + (dy / dist) * grav) * 0.992
        b.x += b.vx
        b.y += b.vy

        ctx.beginPath()
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2)
        ctx.fillStyle = isDark ? 'rgba(148, 163, 184, 0.55)' : 'rgba(37, 99, 235, 0.35)'
        ctx.fill()
      }

      rafId = requestAnimationFrame(draw)
    }

    rafId = requestAnimationFrame(draw)
    return () => {
      cancelAnimationFrame(rafId)
      ro.disconnect()
      root.removeEventListener('pointermove', onMove)
      root.removeEventListener('pointerdown', onDown)
      window.removeEventListener('pointerup', onUp)
      unregister()
    }
  }, [intensity, isPageVisible, isVisible, quality, registerActiveEffect])

  return (
    <div
      ref={rootRef}
      data-effect="interactive-gravity-field"
      data-effect-number="29"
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
