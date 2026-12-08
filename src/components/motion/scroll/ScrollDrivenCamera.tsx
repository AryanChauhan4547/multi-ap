'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { useElementVisibility } from '../useElementVisibility'
import type { BaseEffectProps } from '@/lib/motion'

export interface ScrollDrivenCameraProps extends BaseEffectProps {
  children?: ReactNode
}

/**
 * Effect 34 — Scroll-driven Camera
 * Perspective 3D wireframe architectural corridor whose camera yaw, pitch, and focal depth scrub with native scroll.
 */
export function ScrollDrivenCamera({
  children,
  enabled = true,
  intensity = 0.85,
  qualityOverride,
  className = '',
}: ScrollDrivenCameraProps) {
  const { effectiveQuality, isPageVisible } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality
  const rootRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const isVisible = useElementVisibility(rootRef)

  useEffect(() => {
    if (quality === 'static' || !isVisible || !isPageVisible) return
    const root = rootRef.current
    const canvas = canvasRef.current
    if (!root || !canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let width = 400
    let height = 260
    let rafId = 0

    const resize = () => {
      const rect = root.getBoundingClientRect()
      width = Math.max(1, rect.width)
      height = Math.max(1, rect.height)
      const dpr = Math.min(1.5, window.devicePixelRatio || 1)
      canvas.width = Math.floor(width * dpr)
      canvas.height = Math.floor(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    const render = () => {
      rafId = 0
      const rect = root.getBoundingClientRect()
      const vh = window.innerHeight || 800
      const p = Math.max(0, Math.min(1, (vh - rect.top) / (vh + rect.height)))
      const isDark = document.documentElement.classList.contains('dark')

      ctx.clearRect(0, 0, width, height)
      const cx = width * 0.5
      const cy = height * 0.5
      const yaw = (p - 0.5) * 0.55 * intensity
      const pitch = (p - 0.5) * 0.25 * intensity
      const camZ = -3.8 + p * 2.4 * intensity
      const fov = Math.min(width, height) * 0.85

      const project = (x: number, y: number, z: number): [number, number] | null => {
        const cosY = Math.cos(yaw)
        const sinY = Math.sin(yaw)
        const rx = x * cosY - z * sinY
        const rz = x * sinY + z * cosY
        const cosP = Math.cos(pitch)
        const sinP = Math.sin(pitch)
        const ry = y * cosP - rz * sinP
        const fz = y * sinP + rz * cosP - camZ
        if (fz <= 0.25) return null
        return [cx + (rx / fz) * fov, cy + (ry / fz) * fov]
      }

      const rings = quality === 'full' ? 9 : 6
      ctx.lineWidth = 1

      for (let i = 0; i < rings; i += 1) {
        const z = -2 + i * 0.7
        const corners: Array<[number, number, number]> = [
          [-1.5, -0.9, z],
          [1.5, -0.9, z],
          [1.5, 0.9, z],
          [-1.5, 0.9, z],
        ]
        const projected = corners.map(([x, y, cz]) => project(x, y, cz))
        if (projected.some((pt) => !pt)) continue

        const alpha = Math.max(0.08, 0.34 - i * 0.025)
        ctx.strokeStyle = isDark ? `rgba(148, 163, 184, ${alpha})` : `rgba(37, 99, 235, ${alpha})`
        ctx.beginPath()
        projected.forEach((pt, idx) => {
          if (!pt) return
          if (idx === 0) ctx.moveTo(pt[0], pt[1])
          else ctx.lineTo(pt[0], pt[1])
        })
        ctx.closePath()
        ctx.stroke()
      }
    }

    resize()
    render()
    let roRafId = 0
    const ro = new ResizeObserver(() => {
      if (roRafId) return
      roRafId = requestAnimationFrame(() => {
        roRafId = 0
        resize()
        render()
      })
    })
    ro.observe(root)

    const onScroll = () => {
      if (!rafId) rafId = requestAnimationFrame(render)
    }

    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      ro.disconnect()
      if (roRafId) cancelAnimationFrame(roRafId)
      window.removeEventListener('scroll', onScroll)
      if (rafId) cancelAnimationFrame(rafId)
    }
  }, [intensity, isPageVisible, isVisible, quality])

  return (
    <div
      ref={rootRef}
      data-effect="scroll-driven-camera"
      data-effect-number="34"
      data-quality={quality}
      className={`relative overflow-hidden ${className}`}
    >
      {quality !== 'static' && (
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full"
        />
      )}
      <div className="relative z-10">{children}</div>
    </div>
  )
}
