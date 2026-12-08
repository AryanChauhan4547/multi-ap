'use client'

import { useEffect, useRef } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { useElementVisibility } from '../useElementVisibility'

export interface ChromaticPrismSpectrumProps {
  className?: string
}

const SPECTRUM_BANDS: ReadonlyArray<[number, number, number]> = [
  [34, 211, 238], // cyan
  [59, 130, 246], // azure
  [99, 102, 241], // indigo
  [168, 85, 247], // violet
  [236, 72, 153], // magenta
  [244, 63, 94],  // coral
  [245, 158, 11], // gold
]

function rgba(rgb: readonly [number, number, number], a: number): string {
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${a.toFixed(3)})`
}

/**
 * Bespoke S+ Optical Prism Dispersion & Spectral Light-Fan
 * Replaces washed-out DynamicCausticLighting on the landing page Chapter 4 card.
 */
export function ChromaticPrismSpectrum({ className = '' }: ChromaticPrismSpectrumProps) {
  const { effectiveQuality, isPageVisible, registerActiveEffect } = useMotion()
  const quality = effectiveQuality
  const rootRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const isVisible = useElementVisibility(rootRef)
  const pointerYRef = useRef<number | null>(null)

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

    let smoothAngle = 0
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
      const targetAngle = pointerYRef.current !== null ? (pointerYRef.current - 0.5) * 0.55 : Math.sin(t * 0.65) * 0.16
      smoothAngle += (targetAngle - smoothAngle) * Math.min(1, dt * 7)

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, width, height)

      // Subtle atmospheric backdrop
      const bg = ctx.createLinearGradient(0, 0, width, height)
      if (isDark) {
        bg.addColorStop(0, 'rgba(15, 23, 42, 0.92)')
        bg.addColorStop(1, 'rgba(9, 13, 24, 0.96)')
      } else {
        bg.addColorStop(0, 'rgba(248, 250, 252, 0.96)')
        bg.addColorStop(1, 'rgba(241, 245, 249, 0.98)')
      }
      ctx.fillStyle = bg
      ctx.fillRect(0, 0, width, height)

      const prismX = width * 0.27
      const prismY = height * 0.52
      const prismR = Math.min(height * 0.34, 34)

      // 1. Incoming coherent light beam from left edge to prism
      const inY = prismY + Math.sin(t * 0.9) * 5 - smoothAngle * 18
      const inGrad = ctx.createLinearGradient(0, inY, prismX - prismR * 0.4, prismY)
      inGrad.addColorStop(0, isDark ? 'rgba(224, 242, 254, 0.12)' : 'rgba(59, 130, 246, 0.08)')
      inGrad.addColorStop(1, isDark ? 'rgba(248, 250, 252, 0.92)' : 'rgba(37, 99, 235, 0.85)')

      ctx.strokeStyle = inGrad
      ctx.lineWidth = 3.2
      ctx.beginPath()
      ctx.moveTo(0, inY)
      ctx.lineTo(prismX - prismR * 0.35, prismY)
      ctx.stroke()

      // Soft outer glow on incoming beam
      ctx.strokeStyle = isDark ? 'rgba(186, 230, 253, 0.25)' : 'rgba(59, 130, 246, 0.18)'
      ctx.lineWidth = 10
      ctx.beginPath()
      ctx.moveTo(0, inY)
      ctx.lineTo(prismX - prismR * 0.35, prismY)
      ctx.stroke()

      // 2. 7 Refracted Chromatic Spectral Dispersion Ribbons fanning to the right
      const exitX = prismX + prismR * 0.45
      const samples = quality === 'full' ? 44 : 28
      for (let b = 0; b < SPECTRUM_BANDS.length; b++) {
        const band = SPECTRUM_BANDS[b]
        const norm = (b / (SPECTRUM_BANDS.length - 1)) * 2 - 1 // -1 .. +1
        const spreadY = norm * (height * 0.36) + smoothAngle * 24

        const grad = ctx.createLinearGradient(exitX, prismY, width, prismY + spreadY)
        grad.addColorStop(0, rgba(band, isDark ? 0.92 : 0.78))
        grad.addColorStop(0.55, rgba(band, isDark ? 0.62 : 0.48))
        grad.addColorStop(1, rgba(band, 0))

        ctx.beginPath()
        for (let i = 0; i <= samples; i++) {
          const u = i / samples
          const x = exitX + u * (width - exitX)
          const wave = Math.sin(u * 6.5 - t * (1.8 + b * 0.12) + b * 0.55) * (3.2 + u * 5.5)
          const y = prismY + spreadY * (u ** 0.88) + wave
          if (i === 0) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
        }
        ctx.strokeStyle = grad
        ctx.lineWidth = isDark ? 2.1 : 1.9
        ctx.stroke()

        // Traveling luminous dispersion spark on alternate bands
        if (b % 2 === 0) {
          const su = (t * (0.28 + b * 0.04) + b * 0.19) % 1
          const sx = exitX + su * (width - exitX)
          const swave = Math.sin(su * 6.5 - t * (1.8 + b * 0.12) + b * 0.55) * (3.2 + su * 5.5)
          const sy = prismY + spreadY * (su ** 0.88) + swave
          const env = Math.sin(su * Math.PI)
          const spark = ctx.createRadialGradient(sx, sy, 0.4, sx, sy, 9 * env)
          spark.addColorStop(0, rgba(band, (isDark ? 0.95 : 0.7) * env))
          spark.addColorStop(1, rgba(band, 0))
          ctx.fillStyle = spark
          ctx.beginPath()
          ctx.arc(sx, sy, 9 * env, 0, Math.PI * 2)
          ctx.fill()
        }
      }

      // 3. Geometric Translucent Rotating Crystal Prism
      const prismRot = -Math.PI / 2 + Math.sin(t * 0.55) * 0.12 + smoothAngle * 0.3
      const verts = [0, 1, 2].map((i) => {
        const a = prismRot + (i * Math.PI * 2) / 3
        return { x: prismX + Math.cos(a) * prismR, y: prismY + Math.sin(a) * prismR }
      })

      // Internal prism refraction glow
      const pGlow = ctx.createRadialGradient(prismX, prismY, 2, prismX, prismY, prismR * 1.45)
      pGlow.addColorStop(0, isDark ? 'rgba(224, 242, 254, 0.35)' : 'rgba(99, 102, 241, 0.22)')
      pGlow.addColorStop(1, 'rgba(99, 102, 241, 0)')
      ctx.fillStyle = pGlow
      ctx.beginPath()
      ctx.arc(prismX, prismY, prismR * 1.45, 0, Math.PI * 2)
      ctx.fill()

      ctx.beginPath()
      ctx.moveTo(verts[0].x, verts[0].y)
      ctx.lineTo(verts[1].x, verts[1].y)
      ctx.lineTo(verts[2].x, verts[2].y)
      ctx.closePath()
      ctx.fillStyle = isDark ? 'rgba(30, 41, 59, 0.72)' : 'rgba(255, 255, 255, 0.78)'
      ctx.fill()
      ctx.strokeStyle = isDark ? 'rgba(186, 230, 253, 0.72)' : 'rgba(79, 70, 229, 0.55)'
      ctx.lineWidth = 1.4
      ctx.stroke()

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
      data-effect="chromatic-prism-spectrum"
      data-quality={quality}
      onPointerMove={(event) => {
        const rect = event.currentTarget.getBoundingClientRect()
        if (rect.height > 0) {
          pointerYRef.current = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height))
        }
      }}
      onPointerLeave={() => {
        pointerYRef.current = null
      }}
      className={`relative overflow-hidden ${className}`}
    >
      {quality === 'static' ? (
        <div className="h-full w-full bg-[linear-gradient(105deg,rgba(59,130,246,0.14),rgba(168,85,247,0.14),rgba(245,158,11,0.12))]" />
      ) : (
        <canvas ref={canvasRef} aria-hidden="true" className="block h-full w-full" />
      )}
      <div className="pointer-events-none absolute bottom-2 right-2.5 z-10 rounded-full border border-[var(--ds-line)] bg-[var(--ds-panel)]/80 px-2.5 py-0.5 font-mono text-[10px] text-[var(--ds-text-2)] backdrop-blur-xs">
        Optical Prism Dispersion
      </div>
    </div>
  )
}
