'use client'

import { useEffect, useRef } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { useElementVisibility } from '../useElementVisibility'

export type LauncherRibbonMode = 'chat' | 'ai-studio' | 'research' | 'image'

export interface PromptHarmonicRibbonProps {
  mode: LauncherRibbonMode
  promptLength: number
  isFocused?: boolean
  pointerX?: number | null
  className?: string
}

type Rgb = [number, number, number]

const MODE_PALETTES: Record<LauncherRibbonMode, { a: Rgb; b: Rgb; c: Rgb }> = {
  chat: { a: [59, 130, 246], b: [6, 182, 212], c: [125, 211, 252] },
  'ai-studio': { a: [139, 92, 246], b: [236, 72, 153], c: [244, 114, 182] },
  research: { a: [16, 185, 129], b: [20, 184, 166], c: [94, 234, 212] },
  image: { a: [245, 158, 11], b: [244, 63, 94], c: [251, 146, 60] },
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

function lerpRgb(from: Rgb, to: Rgb, t: number): Rgb {
  return [lerp(from[0], to[0], t), lerp(from[1], to[1], t), lerp(from[2], to[2], t)]
}

function rgba(rgb: Rgb, alpha: number): string {
  return `rgba(${Math.round(rgb[0])}, ${Math.round(rgb[1])}, ${Math.round(rgb[2])}, ${alpha.toFixed(3)})`
}

/**
 * MOTION-000239 — Prompt Harmonic Ribbon
 * Bespoke studio-instrument harmonic oscilloscope & traveling photon-pulse ribbon
 * engineered specifically for the Quick-Prompt Launcher header strip.
 */
export function PromptHarmonicRibbon({
  mode,
  promptLength,
  isFocused = false,
  pointerX = null,
  className = '',
}: PromptHarmonicRibbonProps) {
  const { effectiveQuality, isPageVisible, registerActiveEffect } = useMotion()
  const quality = effectiveQuality
  const rootRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const isVisible = useElementVisibility(rootRef)

  const modeRef = useRef<LauncherRibbonMode>(mode)
  const focusedRef = useRef<boolean>(isFocused)
  const pointerXRef = useRef<number | null>(pointerX)
  const impulseRef = useRef<number>(0)
  const prevLenRef = useRef<number>(promptLength)

  useEffect(() => {
    modeRef.current = mode
    impulseRef.current = Math.min(1.4, impulseRef.current + 0.65)
  }, [mode])

  useEffect(() => {
    focusedRef.current = isFocused
    if (isFocused) {
      impulseRef.current = Math.min(1.2, impulseRef.current + 0.4)
    }
  }, [isFocused])

  useEffect(() => {
    pointerXRef.current = pointerX
  }, [pointerX])

  useEffect(() => {
    if (promptLength !== prevLenRef.current) {
      prevLenRef.current = promptLength
      impulseRef.current = Math.min(1.6, impulseRef.current + 0.55)
    }
  }, [promptLength])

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

    let curA: Rgb = [...MODE_PALETTES[modeRef.current].a]
    let curB: Rgb = [...MODE_PALETTES[modeRef.current].b]
    let curC: Rgb = [...MODE_PALETTES[modeRef.current].c]
    let smoothFocus = focusedRef.current ? 1 : 0
    let smoothPointer = 0.5
    let pointerInfluence = 0

    let rafId = 0
    let lastNow = performance.now()
    let phase = 0
    const minFrameInterval = quality === 'full' ? 1000 / 40 : 1000 / 30

    const render = (now: number) => {
      const elapsed = now - lastNow
      if (elapsed < minFrameInterval) {
        rafId = window.requestAnimationFrame(render)
        return
      }
      const dt = Math.min(0.05, Math.max(0.001, elapsed / 1000))
      lastNow = now

      if (width <= 1 || height <= 1) {
        rafId = window.requestAnimationFrame(render)
        return
      }

      const isDark = document.documentElement.classList.contains('dark')
      const targetPal = MODE_PALETTES[modeRef.current]
      const colorStep = Math.min(1, dt * 6)
      curA = lerpRgb(curA, targetPal.a, colorStep)
      curB = lerpRgb(curB, targetPal.b, colorStep)
      curC = lerpRgb(curC, targetPal.c, colorStep)

      smoothFocus = lerp(smoothFocus, focusedRef.current ? 1 : 0, Math.min(1, dt * 7))
      impulseRef.current = Math.max(0, impulseRef.current - dt * 1.45)

      const ptr = pointerXRef.current
      if (ptr !== null) {
        smoothPointer = lerp(smoothPointer, ptr, Math.min(1, dt * 12))
        pointerInfluence = lerp(pointerInfluence, 1, Math.min(1, dt * 8))
      } else {
        pointerInfluence = lerp(pointerInfluence, 0, Math.min(1, dt * 5))
      }

      phase += dt * (1.15 + smoothFocus * 0.45 + impulseRef.current * 1.2)

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, width, height)

      const midY = height * 0.52
      const energy = 1 + smoothFocus * 0.28 + impulseRef.current * 0.65
      const samples = quality === 'full' ? 64 : 36

      // Subtle mode-tinted ambient wash in center-right corridor
      const wash = ctx.createLinearGradient(0, 0, width, 0)
      wash.addColorStop(0, rgba(curA, 0))
      wash.addColorStop(0.28, rgba(curA, isDark ? 0.08 : 0.045))
      wash.addColorStop(0.65, rgba(curB, isDark ? 0.1 : 0.055))
      wash.addColorStop(1, rgba(curB, 0))
      ctx.fillStyle = wash
      ctx.fillRect(0, 0, width, height)

      // Compute 3 phase-locked harmonic silk curves
      const curvePts: Array<Array<{ x: number; y: number }>> = [[], [], []]
      for (let i = 0; i <= samples; i++) {
        const u = i / samples
        const x = u * width
        // Smooth edge fade envelope so left label & right badge stay clean and legible
        const edgeEnv = Math.sin(u * Math.PI) ** 0.72
        // Magnetic hover resonance lens
        const ptrDist = u - smoothPointer
        const ptrBoost = pointerInfluence * Math.exp(-(ptrDist * ptrDist) / 0.012) * 5.2

        const y0 =
          midY +
          (Math.sin(u * 9.5 - phase * 1.4) * 5.4 + Math.cos(u * 18.0 + phase * 0.9) * 2.1) *
            edgeEnv *
            energy -
          ptrBoost
        const y1 =
          midY +
          (Math.sin(u * 7.2 - phase * 1.05 + 1.1) * 7.2 + Math.sin(u * 14.5 - phase * 1.9) * 1.8) *
            edgeEnv *
            energy -
          ptrBoost * 0.7
        const y2 =
          midY +
          (Math.cos(u * 11.2 - phase * 1.65 + 2.2) * 4.5 + Math.sin(u * 6.0 + phase * 0.7) * 2.6) *
            edgeEnv *
            energy +
          ptrBoost * 0.45

        curvePts[0].push({ x, y: y0 })
        curvePts[1].push({ x, y: y1 })
        curvePts[2].push({ x, y: y2 })
      }

      // Translucent silk ribbon fill between curve 0 and curve 2
      const ribbonGrad = ctx.createLinearGradient(0, 0, width, 0)
      ribbonGrad.addColorStop(0, rgba(curA, 0))
      ribbonGrad.addColorStop(0.22, rgba(curA, isDark ? 0.16 : 0.11))
      ribbonGrad.addColorStop(0.55, rgba(curB, isDark ? 0.2 : 0.13))
      ribbonGrad.addColorStop(0.84, rgba(curC, isDark ? 0.14 : 0.09))
      ribbonGrad.addColorStop(1, rgba(curC, 0))

      ctx.beginPath()
      ctx.moveTo(curvePts[0][0].x, curvePts[0][0].y)
      for (let i = 1; i < curvePts[0].length; i++) {
        ctx.lineTo(curvePts[0][i].x, curvePts[0][i].y)
      }
      for (let i = curvePts[2].length - 1; i >= 0; i--) {
        ctx.lineTo(curvePts[2][i].x, curvePts[2][i].y)
      }
      ctx.closePath()
      ctx.fillStyle = ribbonGrad
      ctx.fill()

      // Studio precision baseline micro-ticks (subtle instrument scale)
      const tickCount = Math.min(54, Math.max(24, Math.floor(width / 18)))
      for (let t = 1; t < tickCount; t++) {
        const u = t / tickCount
        const x = u * width
        const edgeFade = Math.sin(u * Math.PI) ** 1.1
        const ptrGlow = pointerInfluence * Math.exp(-((u - smoothPointer) ** 2) / 0.008)
        const tickH = (t % 4 === 0 ? 5.5 : 3) + ptrGlow * 4
        ctx.fillStyle = rgba(curB, (isDark ? 0.16 : 0.14) * edgeFade + ptrGlow * 0.35)
        ctx.fillRect(x, height - tickH - 2, 1, tickH)
      }

      // Stroke all 3 harmonic silk filaments
      const strokeConfigs = [
        { pts: curvePts[2], width: 1, alpha: isDark ? 0.34 : 0.28 },
        { pts: curvePts[0], width: 1.25, alpha: isDark ? 0.56 : 0.44 },
        { pts: curvePts[1], width: 1.75, alpha: isDark ? 0.88 : 0.72 },
      ]

      for (const sc of strokeConfigs) {
        const strokeGrad = ctx.createLinearGradient(0, 0, width, 0)
        strokeGrad.addColorStop(0, rgba(curA, 0))
        strokeGrad.addColorStop(0.16, rgba(curA, sc.alpha))
        strokeGrad.addColorStop(0.55, rgba(curB, sc.alpha))
        strokeGrad.addColorStop(0.86, rgba(curC, sc.alpha * 0.9))
        strokeGrad.addColorStop(1, rgba(curC, 0))

        ctx.beginPath()
        ctx.moveTo(sc.pts[0].x, sc.pts[0].y)
        for (let i = 1; i < sc.pts.length - 1; i++) {
          const xc = (sc.pts[i].x + sc.pts[i + 1].x) * 0.5
          const yc = (sc.pts[i].y + sc.pts[i + 1].y) * 0.5
          ctx.quadraticCurveTo(sc.pts[i].x, sc.pts[i].y, xc, yc)
        }
        ctx.strokeStyle = strokeGrad
        ctx.lineWidth = sc.width
        ctx.stroke()
      }

      // 3 traveling photon packets gliding along the primary harmonic crest
      const photons = [
        { speed: 0.16, offset: 0.0, size: 2.3, color: curC },
        { speed: 0.23, offset: 0.37, size: 1.9, color: curB },
        { speed: 0.12, offset: 0.71, size: 1.7, color: curA },
      ]
      for (const ph of photons) {
        const u = (phase * ph.speed + ph.offset) % 1
        const idx = Math.min(curvePts[1].length - 1, Math.floor(u * (curvePts[1].length - 1)))
        const pt = curvePts[1][idx]
        const env = Math.sin(u * Math.PI)
        if (env < 0.08) continue

        const glowRadius = (10 + impulseRef.current * 5) * env
        const glow = ctx.createRadialGradient(pt.x, pt.y, 0.5, pt.x, pt.y, glowRadius)
        glow.addColorStop(0, rgba(ph.color, (isDark ? 0.9 : 0.65) * env))
        glow.addColorStop(0.45, rgba(ph.color, (isDark ? 0.35 : 0.22) * env))
        glow.addColorStop(1, rgba(ph.color, 0))
        ctx.fillStyle = glow
        ctx.beginPath()
        ctx.arc(pt.x, pt.y, glowRadius, 0, Math.PI * 2)
        ctx.fill()

        ctx.fillStyle = isDark
          ? `rgba(255,255,255,${(0.92 * env).toFixed(3)})`
          : rgba(ph.color, 0.95 * env)
        ctx.beginPath()
        ctx.arc(pt.x, pt.y, ph.size, 0, Math.PI * 2)
        ctx.fill()
      }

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
      data-effect="prompt-harmonic-ribbon"
      data-motion-id="MOTION-000239"
      data-quality={quality}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}
    >
      {quality === 'static' ? (
        <svg viewBox="0 0 800 44" preserveAspectRatio="none" className="h-full w-full opacity-45">
          <path
            d="M 0 24 Q 200 10 400 22 T 800 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            className="text-[var(--ds-info)]"
          />
        </svg>
      ) : (
        <canvas ref={canvasRef} className="block h-full w-full" />
      )}
    </div>
  )
}
