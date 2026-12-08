'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { useElementVisibility } from '@/components/motion/useElementVisibility'
import type { BaseEffectProps } from '@/lib/motion'
import { resizeCanvasToContainer } from './webgl2-utils'

export interface ProceduralInkDiffusionProps extends BaseEffectProps {
  children: ReactNode
  triggerKey?: string | number
  className?: string
}

/**
 * Effect 60 — Procedural Ink Diffusion
 * One-shot organic ink-bleed bloom settling cleanly into crisp editorial content.
 */
export function ProceduralInkDiffusion({
  children,
  triggerKey = 'default',
  enabled = true,
  qualityOverride,
  className = '',
}: ProceduralInkDiffusionProps) {
  const { effectiveQuality, isPageVisible, registerActiveEffect } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality

  const rootRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const isVisible = useElementVisibility(rootRef)

  useEffect(() => {
    const canvas = canvasRef.current
    const root = rootRef.current
    if (!root) return
    if (quality === 'static' || !isVisible || !isPageVisible || !canvas) {
      root.dataset.settled = 'true'
      if (canvas) canvas.style.opacity = '0'
      return
    }
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      root.dataset.settled = 'true'
      return
    }

    root.dataset.settled = 'false'
    canvas.style.opacity = '1'
    const unregister = registerActiveEffect()
    const size = resizeCanvasToContainer(canvas, root, quality === 'full' ? 1.5 : 1)
    let rafId = 0
    const start = performance.now()
    const duration = 760

    const lobes = [
      { cx: 0.25, cy: 0.45, phase: 0.1 },
      { cx: 0.52, cy: 0.38, phase: 1.4 },
      { cx: 0.76, cy: 0.56, phase: 2.3 },
    ]

    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration)
      const eased = 1 - Math.pow(1 - p, 3)
      ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0)
      ctx.clearRect(0, 0, size.width, size.height)

      const dark = document.documentElement.classList.contains('dark')
      const alpha = (1 - p) * 0.22
      const rgb = dark ? '228,228,231' : '24,24,27'

      for (const lobe of lobes) {
        const radius = eased * Math.max(size.width, size.height) * 0.55
        const grad = ctx.createRadialGradient(
          lobe.cx * size.width,
          lobe.cy * size.height,
          4,
          lobe.cx * size.width,
          lobe.cy * size.height,
          Math.max(8, radius),
        )
        grad.addColorStop(0, `rgba(${rgb}, ${alpha.toFixed(3)})`)
        grad.addColorStop(0.7, `rgba(${rgb}, ${(alpha * 0.35).toFixed(3)})`)
        grad.addColorStop(1, 'transparent')
        ctx.fillStyle = grad
        ctx.fillRect(0, 0, size.width, size.height)
      }

      if (p < 1) {
        rafId = window.requestAnimationFrame(tick)
      } else {
        ctx.clearRect(0, 0, size.width, size.height)
        canvas.style.opacity = '0'
        root.dataset.settled = 'true'
      }
    }

    rafId = window.requestAnimationFrame(tick)
    return () => {
      window.cancelAnimationFrame(rafId)
      unregister()
    }
  }, [isPageVisible, isVisible, quality, registerActiveEffect, triggerKey])

  return (
    <div
      ref={rootRef}
      data-effect="procedural-ink-diffusion"
      data-effect-number="60"
      data-quality={quality}
      data-settled={quality === 'static' ? 'true' : 'false'}
      className={`relative overflow-hidden ${className}`}
    >
      {children}
      {quality !== 'static' && (
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full transition-opacity duration-200"
        />
      )}
    </div>
  )
}
