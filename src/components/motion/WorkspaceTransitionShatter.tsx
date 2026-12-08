'use client'

import { useEffect, useRef } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { isEffectAllowedOnRoute } from '@/lib/motion'

interface Shard {
  cx: number
  cy: number
  points: Array<[number, number]>
  vx: number
  vy: number
  rot: number
  vrot: number
  alpha: number
  specular: number
}

/**
 * Non-blocking Glass Shatter transition overlay for major workspace section switches.
 * Uses pointer-events-none so navigation and user input are never delayed.
 */
export function WorkspaceTransitionShatter({
  sectionKey,
  pathname,
}: {
  sectionKey: string
  pathname: string
}) {
  const { effectiveQuality, isPageVisible, registerActiveEffect } = useMotion()
  const prevSectionRef = useRef<string>(sectionKey)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const rafRef = useRef<number>(0)

  useEffect(() => {
    const prev = prevSectionRef.current
    prevSectionRef.current = sectionKey

    if (prev === sectionKey) return
    if (effectiveQuality === 'static' || !isPageVisible) return
    if (!isEffectAllowedOnRoute('glass-shatter', pathname)) return

    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const width = window.innerWidth
    const height = window.innerHeight
    const dpr = Math.min(effectiveQuality === 'full' ? 1.5 : 1, window.devicePixelRatio || 1)
    canvas.width = Math.max(1, Math.floor(width * dpr))
    canvas.height = Math.max(1, Math.floor(height * dpr))
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    canvas.style.opacity = '1'

    const cols = effectiveQuality === 'full' ? 5 : 4
    const rows = effectiveQuality === 'full' ? 3 : 2
    const cellW = width / cols
    const cellH = height / rows
    const shards: Shard[] = []

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x0 = c * cellW
        const y0 = r * cellH
        const x1 = x0 + cellW
        const y1 = y0 + cellH
        const xm = x0 + cellW * (0.4 + Math.random() * 0.2)
        const ym = y0 + cellH * (0.4 + Math.random() * 0.2)
        const tris: Array<Array<[number, number]>> = [
          [[x0, y0], [x1, y0], [xm, ym]],
          [[x1, y0], [x1, y1], [xm, ym]],
          [[x1, y1], [x0, y1], [xm, ym]],
          [[x0, y1], [x0, y0], [xm, ym]],
        ]
        for (const pts of tris) {
          const cx = (pts[0][0] + pts[1][0] + pts[2][0]) / 3
          const cy = (pts[0][1] + pts[1][1] + pts[2][1]) / 3
          const dx = cx - width * 0.5
          const dy = cy - height * 0.45
          const dist = Math.hypot(dx, dy) || 1
          const speed = 3.2 + Math.random() * 4.5
          shards.push({
            cx,
            cy,
            points: pts.map(([px, py]) => [px - cx, py - cy]),
            vx: (dx / dist) * speed,
            vy: (dy / dist) * speed - 1.5,
            rot: 0,
            vrot: (Math.random() - 0.5) * 0.14,
            alpha: 0.68,
            specular: 0.45 + Math.random() * 0.45,
          })
        }
      }
    }

    const unregister = registerActiveEffect()
    let released = false
    const release = () => {
      if (released) return
      released = true
      unregister()
    }
    const start = performance.now()
    const duration = 520

    const tick = (now: number) => {
      const elapsed = now - start
      const progress = Math.min(1, elapsed / duration)
      ctx.clearRect(0, 0, width, height)

      for (const s of shards) {
        s.cx += s.vx
        s.cy += s.vy
        s.vy += 0.24
        s.rot += s.vrot
        const alpha = Math.max(0, s.alpha * (1 - progress * progress))
        if (alpha <= 0.01) continue

        ctx.save()
        ctx.translate(s.cx, s.cy)
        ctx.rotate(s.rot)
        ctx.beginPath()
        ctx.moveTo(s.points[0][0], s.points[0][1])
        ctx.lineTo(s.points[1][0], s.points[1][1])
        ctx.lineTo(s.points[2][0], s.points[2][1])
        ctx.closePath()

        ctx.fillStyle = `rgba(148, 163, 184, ${alpha * 0.26})`
        ctx.fill()
        ctx.strokeStyle = `rgba(255, 255, 255, ${alpha * s.specular})`
        ctx.lineWidth = 1.25
        ctx.stroke()
        ctx.restore()
      }

      if (progress < 1) {
        rafRef.current = window.requestAnimationFrame(tick)
      } else {
        ctx.clearRect(0, 0, width, height)
        canvas.style.opacity = '0'
        rafRef.current = 0
        release()
      }
    }

    rafRef.current = window.requestAnimationFrame(tick)

    return () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current)
        rafRef.current = 0
      }
      ctx.clearRect(0, 0, width, height)
      canvas.style.opacity = '0'
      release()
    }
  }, [effectiveQuality, isPageVisible, pathname, registerActiveEffect, sectionKey])

  return (
    <canvas
      ref={canvasRef}
      data-effect="glass-shatter"
      data-quality={effectiveQuality}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-40 h-full w-full opacity-0 transition-opacity duration-150"
    />
  )
}
