'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { useElementVisibility } from '../useElementVisibility'
import { SPRING_PRESETS, stepSpring, type BaseEffectProps } from '@/lib/motion'

export interface CursorInertiaProps extends BaseEffectProps {
  children: ReactNode
  maxOffsetPx?: number
}

/**
 * Effect 23 — Cursor Inertia
 * Momentum-lagged surface layer drifting smoothly with damped physical inertia toward the pointer.
 */
export function CursorInertia({
  children,
  maxOffsetPx = 18,
  enabled = true,
  intensity = 0.75,
  qualityOverride,
  className = '',
}: CursorInertiaProps) {
  const { effectiveQuality, capabilities, isPageVisible } = useMotion()
  const quality =
    !enabled || capabilities.isTouchPrimary ? 'static' : qualityOverride ?? effectiveQuality

  const rootRef = useRef<HTMLDivElement>(null)
  const layerRef = useRef<HTMLDivElement>(null)
  const isVisible = useElementVisibility(rootRef)

  useEffect(() => {
    if (quality === 'static' || !isVisible || !isPageVisible) return
    const root = rootRef.current
    const layer = layerRef.current
    if (!root || !layer) return

    let targetX = 0
    let targetY = 0
    let x = 0
    let y = 0
    let vx = 0
    let vy = 0
    let rafId = 0

    const tick = () => {
      const sx = stepSpring(x, vx, targetX, SPRING_PRESETS.heavy)
      const sy = stepSpring(y, vy, targetY, SPRING_PRESETS.heavy)
      x = sx.value
      vx = sx.velocity
      y = sy.value
      vy = sy.velocity

      layer.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`

      if (Math.abs(targetX - x) > 0.08 || Math.abs(targetY - y) > 0.08 || Math.hypot(vx, vy) > 0.15) {
        rafId = requestAnimationFrame(tick)
      } else {
        rafId = 0
      }
    }

    const wake = () => {
      if (!rafId) rafId = requestAnimationFrame(tick)
    }

    const onMove = (e: PointerEvent) => {
      const rect = root.getBoundingClientRect()
      const nx = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2
      const ny = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2
      const limit = maxOffsetPx * intensity
      targetX = Math.max(-limit, Math.min(limit, nx * limit))
      targetY = Math.max(-limit, Math.min(limit, ny * limit))
      wake()
    }

    const onLeave = () => {
      targetX = 0
      targetY = 0
      wake()
    }

    root.addEventListener('pointermove', onMove, { passive: true })
    root.addEventListener('pointerleave', onLeave, { passive: true })
    return () => {
      if (rafId) cancelAnimationFrame(rafId)
      root.removeEventListener('pointermove', onMove)
      root.removeEventListener('pointerleave', onLeave)
    }
  }, [intensity, isPageVisible, isVisible, maxOffsetPx, quality])

  return (
    <div
      ref={rootRef}
      data-effect="cursor-inertia"
      data-effect-number="23"
      data-quality={quality}
      className={`relative ${className}`}
    >
      <div ref={layerRef} className="will-change-transform">
        {children}
      </div>
    </div>
  )
}
