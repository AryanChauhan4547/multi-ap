'use client'

import { useEffect, useRef } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { useElementVisibility } from '../useElementVisibility'

export interface PrismHorizonHeroProps {
  pointer?: { x: number; y: number } | null
  className?: string
}

interface LatticeNode {
  bx: number
  by: number
  vx: number
  vy: number
  r: number
  hueShift: number
  phase: number
}

/**
 * Bespoke S+ Prismatic Horizon Aurora + Interactive Constellation Lattice
 * Engineered exclusively for the OmniAI Studio Workspace Overview welcome hero.
 */
export function PrismHorizonHero({ pointer = null, className = '' }: PrismHorizonHeroProps) {
  const { effectiveQuality, isPageVisible, registerActiveEffect } = useMotion()
  const quality = effectiveQuality
  const rootRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const isVisible = useElementVisibility(rootRef)
  const pointerRef = useRef<{ x: number; y: number } | null>(pointer)

  useEffect(() => {
    pointerRef.current = pointer
  }, [pointer])

  useEffect(() => {
    if (quality === 'static' || !isVisible || !isPageVisible) return
    const canvas = canvasRef.current
    const root = rootRef.current
    if (!canvas || !root) return

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const unregister = registerActiveEffect()
    let width = 0
    let height = 0
    let dpr = 1

    const syncSize = () => {
      const rect = root.getBoundingClientRect()
      const nextW = Math.max(1, Math.round(rect.width))
      const nextH = Math.max(1, Math.round(rect.height))
      const nextDpr = Math.min(window.devicePixelRatio || 1, quality === 'full' ? 2 : 1.5)
      if (Math.abs(nextW - width) >= 1 || Math.abs(nextH - height) >= 1 || nextDpr !== dpr) {
        width = nextW
        height = nextH
        dpr = nextDpr
        canvas.width = Math.round(width * dpr)
        canvas.height = Math.round(height * dpr)
      }
    }

    syncSize()
    let resizeRaf = 0
    const ro = new ResizeObserver(() => {
      if (resizeRaf) window.cancelAnimationFrame(resizeRaf)
      resizeRaf = window.requestAnimationFrame(syncSize)
    })
    ro.observe(root)

    // Deterministic architectural constellation seeds
    const nodeCount = quality === 'full' ? 24 : 14
    const nodes: LatticeNode[] = Array.from({ length: nodeCount }, (_, i) => {
      const golden = (i * 0.61803398875) % 1
      const ySeed = ((i * 7 + 3) % nodeCount) / nodeCount
      return {
        bx: 0.08 + golden * 0.86,
        by: 0.14 + ySeed * 0.72,
        vx: (i % 2 === 0 ? 1 : -1) * (0.008 + (i % 5) * 0.0022),
        vy: (i % 3 === 0 ? 1 : -1) * (0.012 + (i % 4) * 0.003),
        r: 1.3 + (i % 3) * 0.55,
        hueShift: i % 3,
        phase: i * 0.85,
      }
    })

    let smoothPtrX = 0.65
    let smoothPtrY = 0.5
    let ptrAlpha = 0
    let rafId = 0
    let lastNow = performance.now()
    let t = 0

    const render = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000))
      lastNow = now
      t += dt

      if (width <= 1 || height <= 1) {
        rafId = window.requestAnimationFrame(render)
        return
      }

      const isDark = document.documentElement.classList.contains('dark')
      const ptr = pointerRef.current
      if (ptr) {
        smoothPtrX += (ptr.x - smoothPtrX) * Math.min(1, dt * 10)
        smoothPtrY += (ptr.y - smoothPtrY) * Math.min(1, dt * 10)
        ptrAlpha += (1 - ptrAlpha) * Math.min(1, dt * 7)
      } else {
        ptrAlpha += (0 - ptrAlpha) * Math.min(1, dt * 4)
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, width, height)

      // 1. Volumetric Prismatic Horizon Blooms (drifting curl-like light plumes)
      const blooms = [
        {
          cx: width * (0.28 + Math.sin(t * 0.34) * 0.08 + (smoothPtrX - 0.5) * 0.05 * ptrAlpha),
          cy: height * (0.35 + Math.cos(t * 0.42) * 0.16),
          rx: width * 0.36,
          color: isDark ? [59, 130, 246] : [59, 130, 246],
          alpha: isDark ? 0.22 : 0.11,
        },
        {
          cx: width * (0.64 + Math.cos(t * 0.29 + 1.2) * 0.1),
          cy: height * (0.62 + Math.sin(t * 0.38 + 0.7) * 0.18),
          rx: width * 0.32,
          color: isDark ? [139, 92, 246] : [99, 102, 241],
          alpha: isDark ? 0.2 : 0.095,
        },
        {
          cx: width * (0.82 + Math.sin(t * 0.41 + 2.4) * 0.07),
          cy: height * (0.28 + Math.cos(t * 0.31) * 0.15),
          rx: width * 0.25,
          color: isDark ? [6, 182, 212] : [14, 165, 233],
          alpha: isDark ? 0.18 : 0.09,
        },
      ]

      for (const b of blooms) {
        const g = ctx.createRadialGradient(b.cx, b.cy, 2, b.cx, b.cy, b.rx)
        g.addColorStop(0, `rgba(${b.color[0]}, ${b.color[1]}, ${b.color[2]}, ${b.alpha})`)
        g.addColorStop(0.55, `rgba(${b.color[0]}, ${b.color[1]}, ${b.color[2]}, ${(b.alpha * 0.35).toFixed(3)})`)
        g.addColorStop(1, `rgba(${b.color[0]}, ${b.color[1]}, ${b.color[2]}, 0)`)
        ctx.fillStyle = g
        ctx.fillRect(0, 0, width, height)
      }

      // 2. Diagonal prismatic glass refraction sheen following cursor / gentle drift
      const sheenX = width * (0.48 + Math.sin(t * 0.22) * 0.22 + (smoothPtrX - 0.5) * 0.25 * ptrAlpha)
      const sheen = ctx.createLinearGradient(sheenX - 140, 0, sheenX + 140, height)
      sheen.addColorStop(0, 'rgba(255,255,255,0)')
      sheen.addColorStop(0.45, isDark ? 'rgba(147,197,253,0.07)' : 'rgba(99,102,241,0.06)')
      sheen.addColorStop(0.55, isDark ? 'rgba(196,181,253,0.09)' : 'rgba(14,165,233,0.07)')
      sheen.addColorStop(1, 'rgba(255,255,255,0)')
      ctx.fillStyle = sheen
      ctx.fillRect(0, 0, width, height)

      // 3. Interactive Architectural Constellation Lattice
      const px = smoothPtrX * width
      const py = smoothPtrY * height
      const positions = nodes.map((n) => {
        let x = (n.bx + Math.sin(t * 0.5 + n.phase) * 0.032) * width
        let y = (n.by + Math.cos(t * 0.65 + n.phase * 1.3) * 0.09) * height
        if (ptrAlpha > 0.02) {
          const dx = px - x
          const dy = py - y
          const dist = Math.hypot(dx, dy)
          if (dist > 1 && dist < 170) {
            const pull = ((1 - dist / 170) ** 2) * 14 * ptrAlpha
            x += (dx / dist) * pull
            y += (dy / dist) * pull
          }
        }
        return { x, y, n }
      })

      const maxLinkDist = Math.min(135, width * 0.14)
      ctx.lineWidth = 0.85
      for (let i = 0; i < positions.length; i++) {
        for (let j = i + 1; j < positions.length; j++) {
          const a = positions[i]
          const b = positions[j]
          const d = Math.hypot(a.x - b.x, a.y - b.y)
          if (d < maxLinkDist) {
            const fade = (1 - d / maxLinkDist) * (isDark ? 0.28 : 0.18)
            ctx.strokeStyle = isDark
              ? `rgba(125, 211, 252, ${fade.toFixed(3)})`
              : `rgba(79, 70, 229, ${fade.toFixed(3)})`
            ctx.beginPath()
            ctx.moveTo(a.x, a.y)
            ctx.lineTo(b.x, b.y)
            ctx.stroke()
          }
        }

        // Link to cursor when hovering
        if (ptrAlpha > 0.05) {
          const a = positions[i]
          const dPtr = Math.hypot(a.x - px, a.y - py)
          if (dPtr < 140) {
            const fade = (1 - dPtr / 140) * ptrAlpha * (isDark ? 0.42 : 0.28)
            ctx.strokeStyle = isDark
              ? `rgba(167, 139, 250, ${fade.toFixed(3)})`
              : `rgba(37, 99, 235, ${fade.toFixed(3)})`
            ctx.beginPath()
            ctx.moveTo(a.x, a.y)
            ctx.lineTo(px, py)
            ctx.stroke()
          }
        }
      }

      // Draw constellation nodes with subtle pulse halos
      for (const { x, y, n } of positions) {
        const pulse = 0.65 + 0.35 * Math.sin(t * 2.1 + n.phase)
        const palette =
          n.hueShift === 0
            ? [96, 165, 250]
            : n.hueShift === 1
              ? [167, 139, 250]
              : [34, 211, 238]
        const halo = ctx.createRadialGradient(x, y, 0.2, x, y, n.r * 5.2)
        halo.addColorStop(0, `rgba(${palette[0]}, ${palette[1]}, ${palette[2]}, ${((isDark ? 0.55 : 0.35) * pulse).toFixed(3)})`)
        halo.addColorStop(1, `rgba(${palette[0]}, ${palette[1]}, ${palette[2]}, 0)`)
        ctx.fillStyle = halo
        ctx.beginPath()
        ctx.arc(x, y, n.r * 5.2, 0, Math.PI * 2)
        ctx.fill()

        ctx.fillStyle = isDark
          ? `rgba(241, 245, 249, ${(0.85 * pulse).toFixed(3)})`
          : `rgba(${palette[0]}, ${palette[1]}, ${palette[2]}, ${(0.82 * pulse).toFixed(3)})`
        ctx.beginPath()
        ctx.arc(x, y, n.r, 0, Math.PI * 2)
        ctx.fill()
      }

      // Subtle crystalline horizon hairline at bottom edge
      const bottomLine = ctx.createLinearGradient(0, 0, width, 0)
      bottomLine.addColorStop(0, 'rgba(59,130,246,0)')
      bottomLine.addColorStop(0.3, isDark ? 'rgba(56,189,248,0.35)' : 'rgba(59,130,246,0.22)')
      bottomLine.addColorStop(0.7, isDark ? 'rgba(167,139,250,0.35)' : 'rgba(99,102,241,0.22)')
      bottomLine.addColorStop(1, 'rgba(167,139,250,0)')
      ctx.fillStyle = bottomLine
      ctx.fillRect(0, height - 1.5, width, 1.5)

      rafId = window.requestAnimationFrame(render)
    }

    rafId = window.requestAnimationFrame(render)

    return () => {
      window.cancelAnimationFrame(rafId)
      if (resizeRaf) window.cancelAnimationFrame(resizeRaf)
      ro.disconnect()
      unregister()
    }
  }, [isPageVisible, isVisible, quality, registerActiveEffect])

  return (
    <div
      ref={rootRef}
      data-effect="prism-horizon-hero"
      data-quality={quality}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}
    >
      {quality === 'static' ? (
        <div className="h-full w-full bg-[radial-gradient(ellipse_at_28%_35%,rgba(59,130,246,0.12),transparent_55%),radial-gradient(ellipse_at_75%_60%,rgba(139,92,246,0.10),transparent_55%)]" />
      ) : (
        <canvas ref={canvasRef} className="block h-full w-full" />
      )}
    </div>
  )
}
