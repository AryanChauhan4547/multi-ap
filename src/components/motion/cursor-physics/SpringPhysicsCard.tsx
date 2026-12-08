'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { SPRING_PRESETS, stepSpring, type BaseEffectProps } from '@/lib/motion'

export interface SpringPhysicsCardProps extends BaseEffectProps {
  children: ReactNode
  maxDragPx?: number
}

/**
 * Effect 27 — Spring Physics
 * Tactile Hooke-law draggable card that stretches against pointer drag and rebounds elastically on release.
 */
export function SpringPhysicsCard({
  children,
  maxDragPx = 42,
  enabled = true,
  intensity = 0.85,
  qualityOverride,
  className = '',
}: SpringPhysicsCardProps) {
  const { effectiveQuality } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality
  const cardRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (quality === 'static') return
    const el = cardRef.current
    if (!el) return

    let dragging = false
    let hovered = false
    let startX = 0
    let startY = 0
    let x = 0
    let y = 0
    let vx = 0
    let vy = 0
    let targetX = 0
    let targetY = 0
    let tiltX = 0
    let tiltY = 0
    let vTiltX = 0
    let vTiltY = 0
    let targetTiltX = 0
    let targetTiltY = 0
    let scale = 1
    let vScale = 0
    let targetScale = 1
    let rafId = 0

    const limit = maxDragPx * intensity

    const tick = () => {
      const sx = stepSpring(x, vx, targetX, SPRING_PRESETS.wobbly)
      const sy = stepSpring(y, vy, targetY, SPRING_PRESETS.wobbly)
      const stx = stepSpring(tiltX, vTiltX, targetTiltX, SPRING_PRESETS.snappy)
      const sty = stepSpring(tiltY, vTiltY, targetTiltY, SPRING_PRESETS.snappy)
      const ss = stepSpring(scale, vScale, targetScale, SPRING_PRESETS.snappy)

      x = sx.value
      vx = sx.velocity
      y = sy.value
      vy = sy.velocity
      tiltX = stx.value
      vTiltX = stx.velocity
      tiltY = sty.value
      vTiltY = sty.velocity
      scale = ss.value
      vScale = ss.velocity

      const dragRot = (x / Math.max(1, limit)) * 4.5
      el.style.transform = `perspective(800px) translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) rotateX(${tiltX.toFixed(2)}deg) rotateY(${tiltY.toFixed(2)}deg) rotate(${dragRot.toFixed(2)}deg) scale(${scale.toFixed(4)})`

      const moving =
        dragging ||
        hovered ||
        Math.abs(x - targetX) > 0.08 ||
        Math.abs(y - targetY) > 0.08 ||
        Math.abs(tiltX - targetTiltX) > 0.06 ||
        Math.abs(tiltY - targetTiltY) > 0.06 ||
        Math.abs(scale - targetScale) > 0.001 ||
        Math.hypot(vx, vy) > 0.15

      if (moving) {
        rafId = requestAnimationFrame(tick)
      } else {
        el.style.transform = 'translate3d(0, 0, 0)'
        rafId = 0
      }
    }

    const wake = () => {
      if (!rafId) rafId = requestAnimationFrame(tick)
    }

    const onDown = (e: PointerEvent) => {
      if (e.button !== 0) return
      dragging = true
      startX = e.clientX - x
      startY = e.clientY - y
      wake()
    }

    const onMove = (e: PointerEvent) => {
      const rect = el.getBoundingClientRect()
      const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1
      const ny = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1

      if (dragging) {
        const dx = e.clientX - startX
        const dy = e.clientY - startY
        targetX = Math.max(-limit, Math.min(limit, dx * 0.55))
        targetY = Math.max(-limit, Math.min(limit, dy * 0.55))
      } else {
        hovered = true
        targetX = nx * 5 * intensity
        targetY = -3 + ny * 3 * intensity
        targetTiltY = nx * 6 * intensity
        targetTiltX = -ny * 6 * intensity
        targetScale = 1.015
      }
      wake()
    }

    const onUp = () => {
      dragging = false
      if (!hovered) {
        targetX = 0
        targetY = 0
        targetTiltX = 0
        targetTiltY = 0
        targetScale = 1
      }
      wake()
    }

    const onLeave = () => {
      dragging = false
      hovered = false
      targetX = 0
      targetY = 0
      targetTiltX = 0
      targetTiltY = 0
      targetScale = 1
      wake()
    }

    el.addEventListener('pointerdown', onDown)
    el.addEventListener('pointermove', onMove)
    el.addEventListener('pointerup', onUp)
    el.addEventListener('pointercancel', onUp)
    el.addEventListener('pointerleave', onLeave)
    return () => {
      if (rafId) cancelAnimationFrame(rafId)
      el.removeEventListener('pointerdown', onDown)
      el.removeEventListener('pointermove', onMove)
      el.removeEventListener('pointerup', onUp)
      el.removeEventListener('pointercancel', onUp)
      el.removeEventListener('pointerleave', onLeave)
    }
  }, [intensity, maxDragPx, quality])

  return (
    <div
      ref={cardRef}
      data-effect="spring-physics"
      data-effect-number="27"
      data-quality={quality}
      className={`select-none touch-pan-y will-change-transform ${quality !== 'static' ? 'cursor-grab active:cursor-grabbing' : ''} ${className}`}
    >
      {children}
    </div>
  )
}
