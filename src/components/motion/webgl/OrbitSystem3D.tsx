'use client'

import { useEffect, useRef, type PointerEvent } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { useElementVisibility } from '@/components/motion/useElementVisibility'
import type { BaseEffectProps } from '@/lib/motion'
import { resizeCanvasToContainer } from './webgl2-utils'

export interface OrbitSystem3DProps extends BaseEffectProps {
  nodes?: readonly { label: string; ring: number; color?: string }[]
  className?: string
}

const DEFAULT_NODES = [
  { label: 'GPT', ring: 0, color: '#10b981' },
  { label: 'Claude', ring: 0, color: '#f59e0b' },
  { label: 'Gemini', ring: 1, color: '#3b82f6' },
  { label: 'Ollama', ring: 1, color: '#a1a1aa' },
  { label: 'DeepSeek', ring: 2, color: '#06b6d4' },
  { label: 'Mistral', ring: 2, color: '#f97316' },
] as const

/**
 * Effect 51 — 3D Orbit System
 * Interactive 3D orbital projection representing multi-model routing with pointer orbit drag.
 */
export function OrbitSystem3D({
  nodes = DEFAULT_NODES,
  enabled = true,
  intensity = 0.85,
  qualityOverride,
  className = '',
}: OrbitSystem3DProps) {
  const { effectiveQuality, isPageVisible, registerActiveEffect } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality

  const rootRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const isVisible = useElementVisibility(rootRef)
  const orbitRef = useRef({ tiltX: 0.48, tiltY: 0, targetTiltX: 0.48, targetTiltY: 0 })

  useEffect(() => {
    if (quality === 'static' || !isVisible || !isPageVisible) return
    const canvas = canvasRef.current
    const root = rootRef.current
    if (!canvas || !root) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const unregister = registerActiveEffect()
    const maxDpr = quality === 'full' ? 1.75 : 1.25
    let size = resizeCanvasToContainer(canvas, root, maxDpr)
    let resizeRaf = 0
    const ro = new ResizeObserver(() => {
      if (resizeRaf) cancelAnimationFrame(resizeRaf)
      resizeRaf = requestAnimationFrame(() => {
        size = resizeCanvasToContainer(canvas, root, maxDpr)
      })
    })
    ro.observe(root)

    let rafId = 0
    let angle = 0

    const render = () => {
      const { width, height, dpr } = size
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, width, height)

      orbitRef.current.tiltX += (orbitRef.current.targetTiltX - orbitRef.current.tiltX) * 0.08
      orbitRef.current.tiltY += (orbitRef.current.targetTiltY - orbitRef.current.tiltY) * 0.08

      const cx = width * 0.5
      const cy = height * 0.5
      // Aspect-aware elliptical orbit radii so wide banners never squash or clip
      const maxRx = Math.min(width * 0.36, Math.max(height * 1.15, 110))
      const maxRy = Math.min(height * 0.34, maxRx * 0.48)
      const tiltScale = Math.max(0.42, Math.cos(orbitRef.current.tiltX * 0.65))
      const dark = document.documentElement.classList.contains('dark')
      const ringStroke = dark ? 'rgba(148,163,184,0.22)' : 'rgba(59,130,246,0.18)'
      const coreFill = dark ? '#e0f2fe' : '#1d4ed8'

      // Draw soft glowing core halo + nucleus
      const coreGlow = ctx.createRadialGradient(cx, cy, 2, cx, cy, Math.max(20, maxRy * 0.55))
      coreGlow.addColorStop(0, dark ? 'rgba(56,189,248,0.38)' : 'rgba(59,130,246,0.24)')
      coreGlow.addColorStop(1, 'rgba(59,130,246,0)')
      ctx.beginPath()
      ctx.arc(cx, cy, Math.max(20, maxRy * 0.55), 0, Math.PI * 2)
      ctx.fillStyle = coreGlow
      ctx.fill()

      ctx.beginPath()
      ctx.arc(cx, cy, 6.5, 0, Math.PI * 2)
      ctx.fillStyle = coreFill
      ctx.fill()

      // Draw 3 tilted concentric elliptical orbits
      const ringFactors = [0.46, 0.73, 1.0]
      for (let r = 0; r < ringFactors.length; r++) {
        const rx = maxRx * ringFactors[r]!
        const ry = maxRy * ringFactors[r]! * tiltScale
        ctx.save()
        ctx.translate(cx, cy)
        ctx.rotate(orbitRef.current.tiltY * 0.16 + (r - 1) * 0.07)
        ctx.beginPath()
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2)
        ctx.strokeStyle = ringStroke
        ctx.lineWidth = 1.15
        ctx.stroke()
        ctx.restore()
      }

      // Draw projected orbital nodes + subtle comet trails sorted by depth
      const projected = nodes.map((node, idx) => {
        const ringIdx = node.ring % 3
        const rx = maxRx * ringFactors[ringIdx]!
        const ry = maxRy * ringFactors[ringIdx]! * tiltScale
        const speed = (0.42 + ringIdx * 0.14) * (idx % 2 === 0 ? 1 : -0.82) * intensity
        const theta = angle * speed + idx * ((Math.PI * 2) / nodes.length)
        const rot = orbitRef.current.tiltY * 0.16 + (ringIdx - 1) * 0.07
        const cosR = Math.cos(rot)
        const sinR = Math.sin(rot)
        const lx = Math.cos(theta) * rx
        const ly = Math.sin(theta) * ry
        const px = cx + lx * cosR - ly * sinR
        const py = cy + lx * sinR + ly * cosR
        const trailTheta = theta - 0.34 * Math.sign(speed)
        const tlx = Math.cos(trailTheta) * rx
        const tly = Math.sin(trailTheta) * ry
        const tpx = cx + tlx * cosR - tly * sinR
        const tpy = cy + tlx * sinR + tly * cosR
        const depth = Math.sin(theta)
        return { node, px, py, tpx, tpy, depth }
      })
      projected.sort((a, b) => a.depth - b.depth)

      const drawnLabels: Array<{ x: number; y: number }> = []
      for (const item of projected) {
        const scale = 0.84 + (item.depth + 1) * 0.2
        const color = item.node.color || '#3b82f6'

        // Comet tail
        const grad = ctx.createLinearGradient(item.tpx, item.tpy, item.px, item.py)
        grad.addColorStop(0, 'rgba(59,130,246,0)')
        grad.addColorStop(1, color)
        ctx.beginPath()
        ctx.moveTo(item.tpx, item.tpy)
        ctx.lineTo(item.px, item.py)
        ctx.strokeStyle = grad
        ctx.lineWidth = 2.2 * scale
        ctx.lineCap = 'round'
        ctx.stroke()

        // Node halo + planet dot
        ctx.beginPath()
        ctx.arc(item.px, item.py, 9 * scale, 0, Math.PI * 2)
        ctx.fillStyle = dark ? 'rgba(255,255,255,0.08)' : 'rgba(59,130,246,0.1)'
        ctx.fill()

        ctx.beginPath()
        ctx.arc(item.px, item.py, 4.8 * scale, 0, Math.PI * 2)
        ctx.fillStyle = color
        ctx.fill()

        let labelX = item.px + 10
        let labelY = item.py + 3.5
        // MOTION-0145: Repel overlapping orbital labels for crisp legibility at all depth alignments
        for (const prev of drawnLabels) {
          if (Math.abs(labelX - prev.x) < 62 && Math.abs(labelY - prev.y) < 16) {
            labelY = prev.y + (labelY >= prev.y ? 16 : -16)
          }
        }
        labelX = Math.min(width - 62, Math.max(10, labelX))
        labelY = Math.min(height - 10, Math.max(14, labelY))
        drawnLabels.push({ x: labelX, y: labelY })

        ctx.font = '600 10.5px Inter, system-ui, sans-serif'
        ctx.fillStyle = dark ? 'rgba(244,244,245,0.92)' : 'rgba(15,23,42,0.88)'
        ctx.fillText(item.node.label, labelX, labelY)
      }

      angle += 0.015
      rafId = window.requestAnimationFrame(render)
    }

    rafId = window.requestAnimationFrame(render)
    return () => {
      window.cancelAnimationFrame(rafId)
      if (resizeRaf) cancelAnimationFrame(resizeRaf)
      ro.disconnect()
      unregister()
    }
  }, [intensity, isPageVisible, isVisible, nodes, quality, registerActiveEffect])

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (quality === 'static' || !rootRef.current) return
    const rect = rootRef.current.getBoundingClientRect()
    const nx = (e.clientX - rect.left) / Math.max(1, rect.width) - 0.5
    const ny = (e.clientY - rect.top) / Math.max(1, rect.height) - 0.5
    orbitRef.current.targetTiltY = nx * 1.4
    orbitRef.current.targetTiltX = 0.48 + ny * 0.65
  }

  return (
    <div
      ref={rootRef}
      onPointerMove={quality !== 'static' ? onPointerMove : undefined}
      data-effect="orbit-system-3d"
      data-effect-number="51"
      data-quality={quality}
      className={`relative overflow-hidden rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] ${className}`}
    >
      {quality === 'static' ? (
        <div className="flex h-full min-h-[220px] flex-wrap items-center justify-center gap-2 p-6">
          {nodes.map((n) => (
            <span
              key={n.label}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--ds-line)] bg-[var(--ds-panel-2)] px-3 py-1 text-xs font-medium text-[var(--ds-text)]"
            >
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: n.color || '#3b82f6' }} />
              {n.label}
            </span>
          ))}
        </div>
      ) : (
        <canvas ref={canvasRef} aria-label="3D multi-model orbit visualization" className="block h-full w-full" />
      )}
    </div>
  )
}
