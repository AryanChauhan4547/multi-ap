'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import type { BaseEffectProps } from '@/lib/motion'

export interface LiquidMorphTransitionProps extends BaseEffectProps {
  activeKey: string | number
  children: ReactNode
  fillColor?: string
}

/**
 * Effect 14 — Liquid Morph Transition
 * SVG organic bezier wave curtain morphing smoothly across the viewport on scene changes.
 */
export function LiquidMorphTransition({
  activeKey,
  children,
  fillColor = 'var(--ds-accent)',
  enabled = true,
  qualityOverride,
  className = '',
}: LiquidMorphTransitionProps) {
  const { effectiveQuality, isPageVisible, registerActiveEffect } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality
  const svgRef = useRef<SVGSVGElement>(null)
  const pathRef = useRef<SVGPathElement>(null)
  const prevKeyRef = useRef<string | number>(activeKey)

  useEffect(() => {
    if (prevKeyRef.current === activeKey) return
    prevKeyRef.current = activeKey
    if (quality === 'static' || !isPageVisible) return

    const svg = svgRef.current
    const path = pathRef.current
    if (!svg || !path) return

    svg.style.display = 'block'
    const unregister = registerActiveEffect()
    const startedAt = performance.now()
    const durationMs = 660
    let rafId = 0

    const tick = (now: number) => {
      const t = Math.min(1, (now - startedAt) / durationMs)
      // Bell-shaped bezier crest sweeping top-to-bottom
      const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2
      const topY = ease < 0.5 ? 0 : (ease - 0.5) * 200
      const botY = ease < 0.5 ? ease * 200 : 100
      const arch = Math.sin(t * Math.PI) * 28
      const d = `M 0 ${topY.toFixed(1)} Q 50 ${(topY + arch).toFixed(1)} 100 ${topY.toFixed(1)} L 100 ${botY.toFixed(1)} Q 50 ${(botY + arch).toFixed(1)} 0 ${botY.toFixed(1)} Z`
      path.setAttribute('d', d)

      if (t < 1) {
        rafId = requestAnimationFrame(tick)
      } else {
        svg.style.display = 'none'
        unregister()
      }
    }

    rafId = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(rafId)
      svg.style.display = 'none'
      unregister()
    }
  }, [activeKey, isPageVisible, quality, registerActiveEffect])

  return (
    <div
      data-effect="liquid-morph-transition"
      data-effect-number="14"
      data-quality={quality}
      className={`relative overflow-hidden ${className}`}
    >
      {children}
      {quality !== 'static' && (
        <svg
          ref={svgRef}
          aria-hidden="true"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 z-20 hidden h-full w-full"
        >
          <path ref={pathRef} fill={fillColor} fillOpacity="0.92" />
        </svg>
      )}
    </div>
  )
}
