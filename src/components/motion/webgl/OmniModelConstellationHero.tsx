'use client'

import { useEffect, useRef } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { useElementVisibility } from '../useElementVisibility'

export interface OmniModelConstellationHeroProps {
  className?: string
}

interface OrbitModel {
  label: string
  ring: number
  speed: number
  offset: number
  color: [number, number, number]
}

const ORBIT_MODELS: readonly OrbitModel[] = [
  { label: 'GPT', ring: 0.44, speed: 0.48, offset: 0.2, color: [16, 185, 129] },
  { label: 'Claude', ring: 0.56, speed: -0.36, offset: 2.1, color: [245, 158, 11] },
  { label: 'Gemini', ring: 0.72, speed: 0.31, offset: 4.0, color: [59, 130, 246] },
  { label: 'DeepSeek', ring: 0.84, speed: -0.25, offset: 5.1, color: [6, 182, 212] },
  { label: 'Ollama', ring: 0.94, speed: 0.21, offset: 1.35, color: [148, 163, 184] },
  { label: 'Mistral', ring: 1.0, speed: -0.18, offset: 3.35, color: [249, 115, 22] },
]

function rgba(rgb: readonly [number, number, number], a: number): string {
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${a.toFixed(3)})`
}

/**
 * Unified S+ Landing Hero Animation:
 * Combines the ambient starfield particle halo AND the 3D multi-model orbital
 * constellation into ONE single full-bleed 60 FPS canvas with cursor parallax.
 */
export function OmniModelConstellationHero({ className = '' }: OmniModelConstellationHeroProps) {
  const { effectiveQuality, isPageVisible, registerActiveEffect } = useMotion()
  const quality = effectiveQuality
  const rootRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const isVisible = useElementVisibility(rootRef)
  const pointerRef = useRef<{ x: number; y: number } | null>(null)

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

    // Unified ambient starfield particles inside the same canvas
    const starCount = quality === 'full' ? 42 : 22
    const stars = Array.from({ length: starCount }, (_, i) => ({
      x: ((i * 0.61803398875) % 1) * 0.92 + 0.04,
      y: (((i * 13 + 5) % starCount) / starCount) * 0.88 + 0.06,
      r: 0.9 + (i % 3) * 0.55,
      phase: i * 0.77,
      speed: 0.4 + (i % 4) * 0.18,
    }))

    let smoothPtrX = 0
    let smoothPtrY = 0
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
      const targetX = ptr ? (ptr.x - 0.5) * 2 : Math.sin(t * 0.32) * 0.25
      const targetY = ptr ? (ptr.y - 0.5) * 2 : Math.cos(t * 0.27) * 0.2
      smoothPtrX += (targetX - smoothPtrX) * Math.min(1, dt * 6)
      smoothPtrY += (targetY - smoothPtrY) * Math.min(1, dt * 6)

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, width, height)

      const cx = width * 0.5 + smoothPtrX * 10
      const cy = height * 0.52 + smoothPtrY * 8
      const maxRx = Math.min(width * 0.4, 185)
      const tilt = 0.42 + smoothPtrY * 0.1

      // 1. Subtle deep radial atmospheric halo
      const bgGlow = ctx.createRadialGradient(cx, cy, 4, cx, cy, maxRx * 1.35)
      bgGlow.addColorStop(0, isDark ? 'rgba(59, 130, 246, 0.20)' : 'rgba(59, 130, 246, 0.11)')
      bgGlow.addColorStop(0.5, isDark ? 'rgba(139, 92, 246, 0.08)' : 'rgba(99, 102, 241, 0.045)')
      bgGlow.addColorStop(1, 'rgba(59, 130, 246, 0)')
      ctx.fillStyle = bgGlow
      ctx.fillRect(0, 0, width, height)

      // 2. Unified floating ambient particle constellation
      for (const s of stars) {
        const sx = (s.x + Math.sin(t * s.speed + s.phase) * 0.015) * width
        const sy = (s.y + Math.cos(t * s.speed * 0.8 + s.phase) * 0.02) * height
        const pulse = 0.45 + 0.55 * Math.sin(t * 1.8 + s.phase)
        ctx.fillStyle = isDark
          ? `rgba(148, 163, 184, ${(0.35 * pulse).toFixed(3)})`
          : `rgba(100, 116, 139, ${(0.28 * pulse).toFixed(3)})`
        ctx.beginPath()
        ctx.arc(sx, sy, s.r, 0, Math.PI * 2)
        ctx.fill()
      }

      // 3. Draw concentric 3D elliptical orbital rings
      const uniqueRings = [0.44, 0.56, 0.72, 0.84, 0.94, 1.0]
      for (let i = 0; i < uniqueRings.length; i++) {
        const rx = maxRx * uniqueRings[i]
        const ry = rx * tilt
        ctx.strokeStyle = isDark
          ? `rgba(148, 163, 184, ${(0.16 - i * 0.015).toFixed(3)})`
          : `rgba(59, 130, 246, ${(0.16 - i * 0.014).toFixed(3)})`
        ctx.lineWidth = i % 2 === 0 ? 1 : 0.8
        ctx.beginPath()
        ctx.ellipse(cx, cy, rx, ry, smoothPtrX * 0.08, 0, Math.PI * 2)
        ctx.stroke()
      }

      // Compute 3D projected positions for all 6 AI models
      const rot = smoothPtrX * 0.08
      const cosR = Math.cos(rot)
      const sinR = Math.sin(rot)

      const projected = ORBIT_MODELS.map((m) => {
        const angle = t * m.speed + m.offset
        const rx = maxRx * m.ring
        const ry = rx * tilt
        const lx = Math.cos(angle) * rx
        const ly = Math.sin(angle) * ry
        const x = cx + lx * cosR - ly * sinR
        const y = cy + lx * sinR + ly * cosR
        const depth = Math.sin(angle) // -1 (back) .. +1 (front)
        const scale = 0.82 + (depth + 1) * 0.16
        return { m, angle, rx, ry, x, y, depth, scale }
      })

      // Sort back-to-front so foreground models pass over the core cleanly
      const backNodes = projected.filter((p) => p.depth < 0).sort((a, b) => a.depth - b.depth)
      const frontNodes = projected.filter((p) => p.depth >= 0).sort((a, b) => a.depth - b.depth)

      const drawSatellite = (p: (typeof projected)[number]) => {
        const { m, angle, rx, ry, x, y, scale } = p
        const dir = m.speed >= 0 ? -1 : 1

        // Luminous comet trail along ellipse
        const steps = 12
        for (let k = 1; k <= steps; k++) {
          const a0 = angle + dir * (k - 1) * 0.055
          const a1 = angle + dir * k * 0.055
          const x0 = cx + Math.cos(a0) * rx * cosR - Math.sin(a0) * ry * sinR
          const y0 = cy + Math.cos(a0) * rx * sinR + Math.sin(a0) * ry * cosR
          const x1 = cx + Math.cos(a1) * rx * cosR - Math.sin(a1) * ry * sinR
          const y1 = cy + Math.cos(a1) * rx * sinR + Math.sin(a1) * ry * cosR
          const fade = (1 - k / steps) * (isDark ? 0.65 : 0.45)
          ctx.strokeStyle = rgba(m.color, fade)
          ctx.lineWidth = Math.max(0.8, 2.2 * scale * (1 - k / steps))
          ctx.beginPath()
          ctx.moveTo(x0, y0)
          ctx.lineTo(x1, y1)
          ctx.stroke()
        }

        // Subtle neural energy tether to core
        const tetherGrad = ctx.createLinearGradient(cx, cy, x, y)
        tetherGrad.addColorStop(0, rgba(m.color, isDark ? 0.14 : 0.08))
        tetherGrad.addColorStop(1, rgba(m.color, isDark ? 0.34 : 0.2))
        ctx.strokeStyle = tetherGrad
        ctx.lineWidth = 0.75
        ctx.beginPath()
        ctx.moveTo(cx, cy)
        ctx.lineTo(x, y)
        ctx.stroke()

        // Glowing node halo
        const haloR = 13 * scale
        const halo = ctx.createRadialGradient(x, y, 0.5, x, y, haloR)
        halo.addColorStop(0, rgba(m.color, isDark ? 0.75 : 0.45))
        halo.addColorStop(1, rgba(m.color, 0))
        ctx.fillStyle = halo
        ctx.beginPath()
        ctx.arc(x, y, haloR, 0, Math.PI * 2)
        ctx.fill()

        // Core dot
        ctx.fillStyle = rgba(m.color, 1)
        ctx.beginPath()
        ctx.arc(x, y, 4.4 * scale, 0, Math.PI * 2)
        ctx.fill()

        ctx.fillStyle = 'rgba(255,255,255,0.85)'
        ctx.beginPath()
        ctx.arc(x - 1, y - 1, 1.4 * scale, 0, Math.PI * 2)
        ctx.fill()

        // Crisp pill label clamped inside viewport bounds
        ctx.font = `600 ${Math.round(10.5 * scale)}px Inter, system-ui, sans-serif`
        const textW = ctx.measureText(m.label).width
        const pillW = textW + 12
        const pillH = 18
        let lx = x + 9 * scale
        if (lx + pillW > width - 8) lx = x - pillW - 9 * scale
        const ly = Math.max(8, Math.min(height - pillH - 8, y - pillH / 2))

        ctx.fillStyle = isDark ? 'rgba(15, 23, 42, 0.84)' : 'rgba(255, 255, 255, 0.88)'
        ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.28)' : 'rgba(148, 163, 184, 0.38)'
        ctx.lineWidth = 0.8
        ctx.beginPath()
        ctx.roundRect(lx, ly, pillW, pillH, 999)
        ctx.fill()
        ctx.stroke()

        ctx.fillStyle = isDark ? '#f1f5f9' : '#0f172a'
        ctx.textAlign = 'left'
        ctx.textBaseline = 'middle'
        ctx.fillText(m.label, lx + 6, ly + pillH / 2 + 0.5)
      }

      // Draw back satellites
      for (const p of backNodes) drawSatellite(p)

      // 4. Central Luminous OmniAI Core
      const corePulse = 1 + Math.sin(t * 2.4) * 0.08
      const coreHalo = ctx.createRadialGradient(cx, cy, 2, cx, cy, 34 * corePulse)
      coreHalo.addColorStop(0, isDark ? 'rgba(96, 165, 250, 0.72)' : 'rgba(37, 99, 235, 0.42)')
      coreHalo.addColorStop(0.5, isDark ? 'rgba(139, 92, 246, 0.28)' : 'rgba(99, 102, 241, 0.15)')
      coreHalo.addColorStop(1, 'rgba(59, 130, 246, 0)')
      ctx.fillStyle = coreHalo
      ctx.beginPath()
      ctx.arc(cx, cy, 34 * corePulse, 0, Math.PI * 2)
      ctx.fill()

      ctx.strokeStyle = isDark ? 'rgba(147, 197, 253, 0.5)' : 'rgba(37, 99, 235, 0.35)'
      ctx.lineWidth = 1.2
      ctx.beginPath()
      ctx.arc(cx, cy, 13 * corePulse, 0, Math.PI * 2)
      ctx.stroke()

      const coreFill = ctx.createRadialGradient(cx - 2, cy - 2, 1, cx, cy, 9)
      coreFill.addColorStop(0, '#93c5fd')
      coreFill.addColorStop(0.5, '#3b82f6')
      coreFill.addColorStop(1, '#4f46e5')
      ctx.fillStyle = coreFill
      ctx.beginPath()
      ctx.arc(cx, cy, 8.5, 0, Math.PI * 2)
      ctx.fill()

      // Draw front satellites on top of core
      for (const p of frontNodes) drawSatellite(p)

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
      data-effect="omni-model-constellation"
      data-quality={quality}
      onPointerMove={(event) => {
        const rect = event.currentTarget.getBoundingClientRect()
        if (rect.width > 0 && rect.height > 0) {
          pointerRef.current = {
            x: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)),
            y: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)),
          }
        }
      }}
      onPointerLeave={() => {
        pointerRef.current = null
      }}
      className={`relative overflow-hidden rounded-2xl border border-[var(--ds-line)] bg-[var(--ds-bg)]/85 ${className}`}
    >
      {quality === 'static' ? (
        <div className="flex h-full w-full items-center justify-center bg-[radial-gradient(circle_at_50%_50%,rgba(59,130,246,0.14),transparent_65%)] text-xs font-medium text-[var(--ds-text-2)]">
          OmniAI Multi-Model Constellation
        </div>
      ) : (
        <canvas
          ref={canvasRef}
          aria-label="Unified 3D multi-model constellation animation"
          className="block h-full w-full"
        />
      )}
    </div>
  )
}
