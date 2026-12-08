'use client'

import { useEffect, useRef } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { useElementVisibility } from '../useElementVisibility'

export type AIStudioStageTab = 'create' | 'workflows' | 'orchestration' | 'library' | 'evaluate'

export interface NeuralCircuitStageProps {
  activeTab: AIStudioStageTab
  isOptimizing?: boolean
  pointer?: { x: number; y: number } | null
  className?: string
}

type Rgb = [number, number, number]

const TAB_PALETTES: Record<AIStudioStageTab, { a: Rgb; b: Rgb }> = {
  create: { a: [99, 102, 241], b: [6, 182, 212] },
  workflows: { a: [16, 185, 129], b: [20, 184, 166] },
  orchestration: { a: [139, 92, 246], b: [217, 70, 239] },
  library: { a: [245, 158, 11], b: [249, 115, 22] },
  evaluate: { a: [244, 63, 94], b: [236, 72, 153] },
}

const PIPELINE_NODES = ['Intent', 'Context', 'Engine', 'Output'] as const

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
 * Bespoke S+ Synaptic Prompt-Compiler Matrix Stage
 * Replaces stacked SilkPage + Gyroid + Metaballs in AI Studio with one unified,
 * tab-reactive neural circuit & signal pipeline stage.
 */
export function NeuralCircuitStage({
  activeTab,
  isOptimizing = false,
  pointer = null,
  className = '',
}: NeuralCircuitStageProps) {
  const { effectiveQuality, isPageVisible, registerActiveEffect } = useMotion()
  const quality = effectiveQuality
  const rootRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const isVisible = useElementVisibility(rootRef)

  const tabRef = useRef<AIStudioStageTab>(activeTab)
  const optRef = useRef<boolean>(isOptimizing)
  const ptrRef = useRef<{ x: number; y: number } | null>(pointer)

  useEffect(() => {
    tabRef.current = activeTab
  }, [activeTab])

  useEffect(() => {
    optRef.current = isOptimizing
  }, [isOptimizing])

  useEffect(() => {
    ptrRef.current = pointer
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

    let curA: Rgb = [...TAB_PALETTES[tabRef.current].a]
    let curB: Rgb = [...TAB_PALETTES[tabRef.current].b]
    let optEnergy = optRef.current ? 1 : 0
    let smoothPtrX = 0.5
    let smoothPtrY = 0.5
    let ptrAlpha = 0

    let rafId = 0
    let lastNow = performance.now()
    let phase = 0

    const render = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000))
      lastNow = now

      if (width <= 1 || height <= 1) {
        rafId = window.requestAnimationFrame(render)
        return
      }

      const isDark = document.documentElement.classList.contains('dark')
      const targetPal = TAB_PALETTES[tabRef.current]
      curA = lerpRgb(curA, targetPal.a, Math.min(1, dt * 6))
      curB = lerpRgb(curB, targetPal.b, Math.min(1, dt * 6))
      optEnergy = lerp(optEnergy, optRef.current ? 1 : 0, Math.min(1, dt * 5))

      const ptr = ptrRef.current
      if (ptr) {
        smoothPtrX = lerp(smoothPtrX, ptr.x, Math.min(1, dt * 10))
        smoothPtrY = lerp(smoothPtrY, ptr.y, Math.min(1, dt * 10))
        ptrAlpha = lerp(ptrAlpha, 1, Math.min(1, dt * 7))
      } else {
        ptrAlpha = lerp(ptrAlpha, 0, Math.min(1, dt * 4))
      }

      phase += dt * (1.0 + optEnergy * 2.2)

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, width, height)

      // 1. Subtle blueprint micro-dot matrix illuminated by traveling chromatic sweep
      const step = quality === 'full' ? 22 : 30
      const sweepX = ((phase * 0.14) % 1.4 - 0.2) * width
      const ptrX = smoothPtrX * width
      const ptrY = smoothPtrY * height

      for (let x = step * 0.5; x < width; x += step) {
        for (let y = step * 0.5; y < height; y += step) {
          const dSweep = Math.abs(x - sweepX)
          const sweepGlow = Math.exp(-(dSweep * dSweep) / 26000)
          const dPtr = ptrAlpha > 0.02 ? Math.hypot(x - ptrX, y - ptrY) : 999
          const ptrGlow = ptrAlpha * Math.exp(-(dPtr * dPtr) / 18000)
          const boost = Math.min(1, sweepGlow * 0.7 + ptrGlow * 0.9 + optEnergy * 0.25)
          const baseAlpha = isDark ? 0.1 : 0.12
          ctx.fillStyle =
            boost > 0.15
              ? rgba(lerpRgb(curA, curB, x / width), baseAlpha + boost * (isDark ? 0.45 : 0.35))
              : isDark
                ? 'rgba(148, 163, 184, 0.10)'
                : 'rgba(100, 116, 139, 0.13)'
          ctx.beginPath()
          ctx.arc(x, y, 1.05 + boost * 0.85, 0, Math.PI * 2)
          ctx.fill()
        }
      }

      // 2. Ambient top-right chromatic halo
      const halo = ctx.createRadialGradient(
        width * (0.72 + Math.sin(phase * 0.35) * 0.08),
        height * 0.32,
        4,
        width * 0.72,
        height * 0.32,
        width * 0.45,
      )
      halo.addColorStop(0, rgba(curA, isDark ? 0.16 + optEnergy * 0.08 : 0.09 + optEnergy * 0.05))
      halo.addColorStop(0.55, rgba(curB, isDark ? 0.08 : 0.045))
      halo.addColorStop(1, rgba(curB, 0))
      ctx.fillStyle = halo
      ctx.fillRect(0, 0, width, height)

      // 3. Lower Synaptic Pipeline Conduit (4 connected nodes along bottom rail)
      const railY = height - 24
      const marginX = Math.max(48, width * 0.08)
      const usableW = Math.max(120, width - marginX * 2)
      const nodePositions = PIPELINE_NODES.map((label, idx) => ({
        label,
        x: marginX + (usableW * idx) / (PIPELINE_NODES.length - 1),
        y: railY + Math.sin(phase * 1.1 + idx * 1.2) * (1.8 + optEnergy * 1.6),
      }))

      // Braided bezier conduits between consecutive nodes
      for (let i = 0; i < nodePositions.length - 1; i++) {
        const a = nodePositions[i]
        const b = nodePositions[i + 1]
        const mx = (a.x + b.x) * 0.5

        for (let strand = -1; strand <= 1; strand += 2) {
          const cy = railY + strand * (7 + optEnergy * 4) * Math.sin(phase * 0.9 + i)
          const grad = ctx.createLinearGradient(a.x, a.y, b.x, b.y)
          grad.addColorStop(0, rgba(curA, isDark ? 0.45 : 0.32))
          grad.addColorStop(1, rgba(curB, isDark ? 0.45 : 0.32))
          ctx.strokeStyle = grad
          ctx.lineWidth = strand === -1 ? 1.4 : 1.0
          ctx.beginPath()
          ctx.moveTo(a.x, a.y)
          ctx.quadraticCurveTo(mx, cy, b.x, b.y)
          ctx.stroke()
        }

        // Traveling signal packet along conduit
        const u = (phase * 0.42 + i * 0.27) % 1
        const cy = railY - (7 + optEnergy * 4) * Math.sin(phase * 0.9 + i)
        const inv = 1 - u
        const sx = inv * inv * a.x + 2 * inv * u * mx + u * u * b.x
        const sy = inv * inv * a.y + 2 * inv * u * cy + u * u * b.y

        const pktGlow = ctx.createRadialGradient(sx, sy, 0.5, sx, sy, 9 + optEnergy * 5)
        pktGlow.addColorStop(0, rgba(curB, isDark ? 0.92 : 0.72))
        pktGlow.addColorStop(1, rgba(curB, 0))
        ctx.fillStyle = pktGlow
        ctx.beginPath()
        ctx.arc(sx, sy, 9 + optEnergy * 5, 0, Math.PI * 2)
        ctx.fill()

        ctx.fillStyle = isDark ? '#ffffff' : rgba(curA, 0.95)
        ctx.beginPath()
        ctx.arc(sx, sy, 2.2, 0, Math.PI * 2)
        ctx.fill()
      }

      // Draw pipeline nodes + crisp micro labels
      ctx.font = '500 10px ui-monospace, SFMono-Regular, Menlo, monospace'
      ctx.textAlign = 'center'
      for (let i = 0; i < nodePositions.length; i++) {
        const np = nodePositions[i]
        const pulse = 0.65 + 0.35 * Math.sin(phase * 2.2 - i * 0.85)
        const col = lerpRgb(curA, curB, i / (nodePositions.length - 1))

        ctx.strokeStyle = rgba(col, (isDark ? 0.55 : 0.42) * pulse)
        ctx.lineWidth = 1.25
        ctx.beginPath()
        ctx.arc(np.x, np.y, 5.2 + pulse * 1.6, 0, Math.PI * 2)
        ctx.stroke()

        ctx.fillStyle = isDark ? '#f8fafc' : rgba(col, 0.95)
        ctx.beginPath()
        ctx.arc(np.x, np.y, 2.6, 0, Math.PI * 2)
        ctx.fill()

        ctx.fillStyle = isDark ? 'rgba(226, 232, 240, 0.72)' : 'rgba(51, 65, 85, 0.78)'
        ctx.fillText(np.label.toUpperCase(), np.x, np.y + 15)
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
      data-effect="neural-circuit-stage"
      data-motion-id="MOTION-000397"
      data-quality={quality}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}
    >
      {quality === 'static' ? (
        <div className="h-full w-full bg-[radial-gradient(ellipse_at_72%_32%,rgba(99,102,241,0.12),transparent_60%)]" />
      ) : (
        <canvas ref={canvasRef} className="block h-full w-full" />
      )}
    </div>
  )
}
