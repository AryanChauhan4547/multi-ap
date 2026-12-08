'use client'

import { useEffect, useRef } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { useElementVisibility } from '@/components/motion/useElementVisibility'
import type { BaseEffectProps } from '@/lib/motion'

export interface DataFlowParticlesProps extends BaseEffectProps {
  sourceLabel?: string
  targetLabel?: string
  className?: string
}

/**
 * Effect 92 — Data Flow Particles
 * Bounded Canvas 2D pulse stream illustrating conceptual pipeline ingestion and routing.
 */
export function DataFlowParticles({
  sourceLabel = 'Sources',
  targetLabel = 'Index',
  enabled = true,
  qualityOverride,
  className = '',
}: DataFlowParticlesProps) {
  const { effectiveQuality, isPageVisible, registerActiveEffect } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality

  const rootRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const isVisible = useElementVisibility(rootRef)

  useEffect(() => {
    if (quality === 'static' || !isVisible || !isPageVisible) return
    const canvas = canvasRef.current
    const root = rootRef.current
    if (!canvas || !root) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const unregister = registerActiveEffect()
    const syncSize = () => {
      const rect = root.getBoundingClientRect()
      const dpr = Math.min(1.5, window.devicePixelRatio || 1)
      canvas.width = Math.max(120, Math.round(rect.width * dpr))
      canvas.height = Math.max(36, Math.round(rect.height * dpr))
      return { w: Math.max(120, rect.width), h: Math.max(36, rect.height), dpr }
    }
    let dims = syncSize()
    const ro = new ResizeObserver(() => {
      window.requestAnimationFrame(() => {
        dims = syncSize()
      })
    })
    ro.observe(root)

    const pulses = Array.from({ length: 16 }, (_, i) => ({
      t: i / 16,
      lane: (i % 3) - 1,
      speed: 0.0055 + (i % 4) * 0.0012,
    }))

    let rafId = 0
    const tick = () => {
      const { w, h, dpr } = dims
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, w, h)

      ctx.strokeStyle = 'rgba(148,163,184,0.22)'
      ctx.lineWidth = 1
      for (const lane of [-1, 0, 1]) {
        const y = h * 0.5 + lane * 8
        ctx.beginPath()
        ctx.moveTo(12, y)
        ctx.lineTo(w - 12, y)
        ctx.stroke()
      }

      for (const p of pulses) {
        p.t = (p.t + p.speed) % 1
        const x = 12 + p.t * (w - 24)
        const y = h * 0.5 + p.lane * 8
        ctx.beginPath()
        ctx.arc(x, y, 2.2, 0, Math.PI * 2)
        ctx.fillStyle = `rgba(59,130,246,${(Math.sin(p.t * Math.PI) * 0.85).toFixed(2)})`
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
  }, [isPageVisible, isVisible, quality, registerActiveEffect])

  return (
    <div
      ref={rootRef}
      data-effect="data-flow-particles"
      data-effect-number="92"
      data-quality={quality}
      className={`relative flex items-center justify-between gap-2 overflow-hidden rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-2)] px-3 py-2 ${className}`}
    >
      <span className="z-10 font-mono text-[10px] text-[var(--ds-text-2)]">{sourceLabel}</span>
      <div className="relative h-8 flex-1">
        {quality === 'static' ? (
          <div className="flex h-full items-center justify-center text-xs text-[var(--ds-text-3)]">→ → →</div>
        ) : (
          <canvas ref={canvasRef} aria-hidden="true" className="block h-full w-full" />
        )}
      </div>
      <span className="z-10 font-mono text-[10px] text-[var(--ds-text-2)]">{targetLabel}</span>
    </div>
  )
}
