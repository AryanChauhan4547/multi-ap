'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { useElementVisibility } from '../useElementVisibility'
import type { BaseEffectProps } from '@/lib/motion'

export interface PourScrollProps extends BaseEffectProps {
  children: ReactNode
  accentColor?: string
  staticFillPercent?: number
}

export function PourScroll({
  children,
  accentColor = '#3B82F6',
  staticFillPercent = 64,
  enabled = true,
  intensity = 0.8,
  qualityOverride,
  className = '',
}: PourScrollProps) {
  const { effectiveQuality, isPageVisible, registerActiveEffect } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality
  const sectionRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const badgeRef = useRef<HTMLSpanElement>(null)
  const isVisible = useElementVisibility(sectionRef)
  const progressRef = useRef(staticFillPercent / 100)

  // Passive native scroll listener — zero scroll hijacking, zero React re-renders
  useEffect(() => {
    if (quality === 'static') return

    const updateProgress = () => {
      const el = sectionRef.current
      if (!el) return
      const rect = el.getBoundingClientRect()
      const vh = window.innerHeight || 800
      const raw = (vh - rect.top) / (vh + rect.height * 0.65)
      const clamped = Math.max(0.08, Math.min(0.92, raw))
      progressRef.current = clamped
      if (badgeRef.current) {
        badgeRef.current.textContent = `Fill ${Math.round(clamped * 100)}%`
      }
    }

    updateProgress()
    const scrollParent = sectionRef.current?.closest('main')
    window.addEventListener('scroll', updateProgress, { passive: true })
    window.addEventListener('resize', updateProgress, { passive: true })
    scrollParent?.addEventListener('scroll', updateProgress, { passive: true })
    return () => {
      window.removeEventListener('scroll', updateProgress)
      window.removeEventListener('resize', updateProgress)
      scrollParent?.removeEventListener('scroll', updateProgress)
    }
  }, [quality])

  useEffect(() => {
    if (quality === 'static' || !isVisible || !isPageVisible) return
    const section = sectionRef.current
    const canvas = canvasRef.current
    if (!section || !canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const unregister = registerActiveEffect()
    let rafId = 0
    let w = 0
    let h = 0
    let smoothLevel = progressRef.current
    let t = 0

    const resize = () => {
      const rect = section.getBoundingClientRect()
      w = Math.max(1, rect.width)
      h = Math.max(1, rect.height)
      const dpr = Math.min(quality === 'full' ? 1.5 : 1, window.devicePixelRatio || 1)
      canvas.width = Math.floor(w * dpr)
      canvas.height = Math.floor(h * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    resize()
    const ro = new ResizeObserver(() => { window.requestAnimationFrame(resize) })
    ro.observe(section)

    const draw = () => {
      t += 0.035 * intensity
      smoothLevel += (progressRef.current - smoothLevel) * 0.09
      ctx.clearRect(0, 0, w, h)

      const baseY = h * (1 - smoothLevel)
      const amp = (quality === 'full' ? 11 : 7) * intensity

      ctx.beginPath()
      ctx.moveTo(0, h)
      for (let x = 0; x <= w; x += 12) {
        const y = baseY + Math.sin(x * 0.012 + t * 0.9) * amp + Math.cos(x * 0.007 - t) * (amp * 0.5)
        ctx.lineTo(x, y)
      }
      ctx.lineTo(w, h)
      ctx.closePath()
      ctx.fillStyle = `${accentColor}26`
      ctx.fill()

      ctx.beginPath()
      ctx.moveTo(0, h)
      for (let x = 0; x <= w; x += 12) {
        const y = baseY + 6 + Math.sin(x * 0.015 - t * 1.25) * (amp * 0.85)
        ctx.lineTo(x, y)
      }
      ctx.lineTo(w, h)
      ctx.closePath()
      ctx.fillStyle = `${accentColor}3A`
      ctx.fill()

      ctx.beginPath()
      for (let x = 0; x <= w; x += 12) {
        const y = baseY + 6 + Math.sin(x * 0.015 - t * 1.25) * (amp * 0.85)
        if (x === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.strokeStyle = `${accentColor}66`
      ctx.lineWidth = 1.5
      ctx.stroke()

      rafId = requestAnimationFrame(draw)
    }

    rafId = requestAnimationFrame(draw)
    return () => {
      cancelAnimationFrame(rafId)
      ro.disconnect()
      unregister()
    }
  }, [accentColor, intensity, isPageVisible, isVisible, quality, registerActiveEffect])

  return (
    <div
      ref={sectionRef}
      data-effect="pour-scroll"
      data-effect-number="04"
      data-quality={quality}
      className={`relative overflow-hidden rounded-2xl border border-[var(--ds-line)] bg-[var(--ds-panel)] ${className}`}
    >
      {quality === 'static' ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0"
          style={{
            height: `${staticFillPercent}%`,
            background: `linear-gradient(180deg, ${accentColor}26 0%, ${accentColor}12 100%)`,
          }}
        />
      ) : (
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full"
        />
      )}

      <div className="relative z-10 p-6">
        <div className="mb-2 flex items-center justify-end">
          <span
            ref={badgeRef}
            className="rounded-md border border-[var(--ds-line)] bg-[var(--ds-panel)]/90 px-2 py-0.5 font-mono text-[11px] tabular-nums text-[var(--ds-text-2)]"
          >
            Fill {staticFillPercent}%
          </span>
        </div>
        {children}
      </div>
    </div>
  )
}
