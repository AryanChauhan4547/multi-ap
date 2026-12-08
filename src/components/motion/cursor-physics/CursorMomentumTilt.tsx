'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { SPRING_PRESETS, stepSpring, type BaseEffectProps } from '@/lib/motion'

export interface CursorMomentumTiltProps extends BaseEffectProps {
  children: ReactNode
  maxTiltDeg?: number
}

/**
 * Effect 30 — Cursor Momentum Tilt
 * 3D perspective card tilt with angular momentum damping and moving specular light sheen.
 */
export function CursorMomentumTilt({
  children,
  maxTiltDeg = 9,
  enabled = true,
  intensity = 0.8,
  qualityOverride,
  className = '',
}: CursorMomentumTiltProps) {
  const { effectiveQuality, capabilities } = useMotion()
  const quality =
    !enabled || capabilities.isTouchPrimary ? 'static' : qualityOverride ?? effectiveQuality

  const rootRef = useRef<HTMLDivElement>(null)
  const cardRef = useRef<HTMLDivElement>(null)
  const sheenRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (quality === 'static') return
    const root = rootRef.current
    const card = cardRef.current
    if (!root || !card) return

    let rx = 0
    let ry = 0
    let vrx = 0
    let vry = 0
    let targetRx = 0
    let targetRy = 0
    let rafId = 0

    const tick = () => {
      const sx = stepSpring(rx, vrx, targetRx, SPRING_PRESETS.snappy)
      const sy = stepSpring(ry, vry, targetRy, SPRING_PRESETS.snappy)
      rx = sx.value
      vrx = sx.velocity
      ry = sy.value
      vry = sy.velocity

      card.style.transform = `rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`

      if (Math.abs(targetRx - rx) > 0.04 || Math.abs(targetRy - ry) > 0.04 || Math.hypot(vrx, vry) > 0.1) {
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
      const nx = (e.clientX - rect.left) / Math.max(1, rect.width) - 0.5
      const ny = (e.clientY - rect.top) / Math.max(1, rect.height) - 0.5
      const limit = maxTiltDeg * intensity
      targetRx = -ny * limit * 2
      targetRy = nx * limit * 2
      if (sheenRef.current) {
        sheenRef.current.style.opacity = '1'
        sheenRef.current.style.background = `radial-gradient(240px circle at ${((nx + 0.5) * 100).toFixed(1)}% ${((ny + 0.5) * 100).toFixed(1)}%, rgba(255,255,255,0.14), transparent 70%)`
      }
      wake()
    }

    const onLeave = () => {
      targetRx = 0
      targetRy = 0
      if (sheenRef.current) sheenRef.current.style.opacity = '0'
      wake()
    }

    root.addEventListener('pointermove', onMove, { passive: true })
    root.addEventListener('pointerleave', onLeave, { passive: true })
    return () => {
      if (rafId) cancelAnimationFrame(rafId)
      root.removeEventListener('pointermove', onMove)
      root.removeEventListener('pointerleave', onLeave)
    }
  }, [intensity, maxTiltDeg, quality])

  return (
    <div
      ref={rootRef}
      data-effect="cursor-momentum-tilt"
      data-effect-number="30"
      data-quality={quality}
      className={`relative ${className}`}
      style={{ perspective: '1000px' }}
    >
      <div ref={cardRef} className="relative will-change-transform" style={{ transformStyle: 'preserve-3d' }}>
        {children}
        {quality !== 'static' && (
          <div
            ref={sheenRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-[inherit] opacity-0 transition-opacity duration-200"
          />
        )}
      </div>
    </div>
  )
}
