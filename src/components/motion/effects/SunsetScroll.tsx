'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { useElementVisibility } from '../useElementVisibility'
import type { BaseEffectProps } from '@/lib/motion'

export interface SunsetScrollProps extends BaseEffectProps {
  children: ReactNode
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

function lerpRgb(c1: [number, number, number], c2: [number, number, number], t: number): string {
  const r = Math.round(lerp(c1[0], c2[0], t))
  const g = Math.round(lerp(c1[1], c2[1], t))
  const b = Math.round(lerp(c1[2], c2[2], t))
  return `rgb(${r}, ${g}, ${b})`
}

export function SunsetScroll({
  children,
  enabled = true,
  intensity = 0.85,
  qualityOverride,
  className = '',
}: SunsetScrollProps) {
  const { effectiveQuality, isPageVisible } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality
  const sectionRef = useRef<HTMLDivElement>(null)
  const sunRef = useRef<HTMLDivElement>(null)
  const starsRef = useRef<HTMLDivElement>(null)
  const labelRef = useRef<HTMLSpanElement>(null)
  const isVisible = useElementVisibility(sectionRef)

  useEffect(() => {
    if (quality === 'static' || !isVisible || !isPageVisible) return

    let rafId = 0

    const applyProgress = () => {
      rafId = 0
      const el = sectionRef.current
      if (!el) return
      const rect = el.getBoundingClientRect()
      const vh = window.innerHeight || 800
      const raw = (vh - rect.top) / (vh + rect.height)
      const p = Math.max(0, Math.min(1, raw))

      const topColor =
        p < 0.5
          ? lerpRgb([30, 58, 138], [124, 45, 18], p * 2)
          : lerpRgb([124, 45, 18], [15, 23, 42], (p - 0.5) * 2)
      const bottomColor =
        p < 0.5
          ? lerpRgb([37, 99, 235], [180, 83, 9], p * 2)
          : lerpRgb([180, 83, 9], [11, 15, 25], (p - 0.5) * 2)

      el.style.background = `linear-gradient(180deg, ${topColor} 0%, ${bottomColor} 100%)`

      if (sunRef.current) {
        const sunX = 16 + p * 68
        const sunY = Math.min(92, 22 + Math.pow(p - 0.35, 2) * 110 * intensity)
        sunRef.current.style.left = `${sunX.toFixed(2)}%`
        sunRef.current.style.top = `${sunY.toFixed(2)}%`
        sunRef.current.style.opacity = Math.max(0.18, 1 - p * 0.75).toFixed(3)
      }

      if (starsRef.current) {
        starsRef.current.style.opacity = Math.max(0, (p - 0.55) * 1.9).toFixed(3)
      }

      if (labelRef.current) {
        const phaseLabel = p < 0.35 ? 'Daylight' : p < 0.7 ? 'Golden Hour' : 'Twilight'
        labelRef.current.textContent = `${phaseLabel} · ${Math.round(p * 100)}%`
      }
    }

    const onScroll = () => {
      if (!rafId) rafId = requestAnimationFrame(applyProgress)
    }

    applyProgress()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      if (rafId) cancelAnimationFrame(rafId)
    }
  }, [intensity, isPageVisible, isVisible, quality])

  return (
    <div
      ref={sectionRef}
      data-effect="sunset-scroll"
      data-effect-number="07"
      data-quality={quality}
      className={`relative overflow-hidden rounded-2xl border border-white/15 text-white ${className}`}
      style={{
        background: 'linear-gradient(180deg, rgb(113, 43, 21) 0%, rgb(163, 76, 11) 100%)',
      }}
    >
      <div
        ref={sunRef}
        aria-hidden="true"
        className="pointer-events-none absolute h-20 w-20 -translate-x-1/2 -translate-y-1/2 rounded-full"
        style={{
          left: '53.4%',
          top: '25.7%',
          background: 'radial-gradient(circle, rgba(254, 240, 138, 0.92) 0%, rgba(251, 146, 60, 0.45) 55%, transparent 75%)',
          opacity: 0.59,
        }}
      />

      <div
        ref={starsRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          opacity: 0,
          backgroundImage:
            'radial-gradient(1px 1px at 18% 22%, #fff, transparent), radial-gradient(1.5px 1.5px at 42% 16%, #fff, transparent), radial-gradient(1px 1px at 76% 24%, #fff, transparent), radial-gradient(1.5px 1.5px at 88% 12%, #fff, transparent)',
        }}
      />

      <div className="relative z-10 bg-black/35 p-6 backdrop-blur-[1px]">
        <div className="mb-2 flex items-center justify-end">
          <span
            ref={labelRef}
            className="rounded-md border border-white/20 bg-black/30 px-2 py-0.5 font-mono text-[11px] text-white/90"
          >
            Golden Hour · 55%
          </span>
        </div>
        {children}
      </div>
    </div>
  )
}
