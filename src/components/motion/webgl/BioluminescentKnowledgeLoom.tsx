'use client'

import { useEffect, useRef, type PointerEvent } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { useElementVisibility } from '../useElementVisibility'
import type { BaseEffectProps } from '@/lib/motion'

interface BranchSegment {
  x0: number
  y0: number
  cx1: number
  cy1: number
  cx2: number
  cy2: number
  x1: number
  y1: number
  depth: number
  treeIdx: number
  phase: number
  isTip: boolean
}

interface PulsePacket {
  segIdx: number
  t: number
  speed: number
  hue: 'gold' | 'emerald' | 'cyan'
}

interface SporeBloom {
  x: number
  y: number
  age: number
  maxAge: number
  hue: 'gold' | 'emerald' | 'cyan'
}

function seededRand(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 0xffffffff
  }
}

function buildKnowledgeCanopy(width: number, height: number): BranchSegment[] {
  const segments: BranchSegment[] = []
  const rand = seededRand(42197)
  const treeCount = 7

  const grow = (
    x0: number,
    y0: number,
    angle: number,
    length: number,
    depth: number,
    treeIdx: number,
  ) => {
    const bend = (rand() - 0.5) * 0.42
    const x1 = x0 + Math.cos(angle) * length
    const y1 = y0 + Math.sin(angle) * length
    const midAngle1 = angle + bend * 0.6
    const midAngle2 = angle - bend * 0.45
    const cx1 = x0 + Math.cos(midAngle1) * (length * 0.38)
    const cy1 = y0 + Math.sin(midAngle1) * (length * 0.38)
    const cx2 = x0 + Math.cos(midAngle2) * (length * 0.72)
    const cy2 = y0 + Math.sin(midAngle2) * (length * 0.72)

    const isTip = depth >= 3
    segments.push({
      x0,
      y0,
      cx1,
      cy1,
      cx2,
      cy2,
      x1,
      y1,
      depth,
      treeIdx,
      phase: rand() * Math.PI * 2,
      isTip,
    })

    if (depth >= 3) return
    const spread = depth === 0 ? 0.44 : depth === 1 ? 0.5 : 0.42
    const forks = depth === 0 ? 3 : 2
    for (let i = 0; i < forks; i += 1) {
      const offset = forks === 3 ? (i - 1) * spread : (i === 0 ? -0.55 : 0.55) * spread
      const jitter = (rand() - 0.5) * 0.16
      const nextLen = length * (0.62 + rand() * 0.14)
      grow(x1, y1, angle + offset + jitter, nextLen, depth + 1, treeIdx)
    }
  }

  for (let i = 0; i < treeCount; i += 1) {
    const frac = (i + 0.5) / treeCount
    const rootX = width * (0.06 + frac * 0.88)
    const rootY = height + 4
    const baseAngle = -Math.PI / 2 + (rand() - 0.5) * 0.24
    const trunkLen = Math.min(height * 0.38, 62) * (0.85 + rand() * 0.28)
    grow(rootX, rootY, baseAngle, trunkLen, 0, i)
  }

  return segments
}

function evalCubic(
  p0: number,
  c1: number,
  c2: number,
  p1: number,
  t: number,
): number {
  const u = 1 - t
  return u * u * u * p0 + 3 * u * u * t * c1 + 3 * u * t * t * c2 + t * t * t * p1
}

/**
 * Exclusive Knowledge Base S+ visualization:
 * Living Bioluminescent Botanical-Neural Mycelium Filaments & Semantic Spore Blooms.
 * Unique to /workspace/knowledge — exists nowhere else in OmniAI Studio.
 */
export function BioluminescentKnowledgeLoom({
  enabled = true,
  intensity = 0.92,
  qualityOverride,
  className = '',
}: BaseEffectProps) {
  const { effectiveQuality, isPageVisible, registerActiveEffect } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality

  const rootRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const pointerRef = useRef<{ x: number; y: number; active: boolean }>({ x: -999, y: -999, active: false })
  const burstsRef = useRef<SporeBloom[]>([])
  const isVisible = useElementVisibility(rootRef)

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const el = rootRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    pointerRef.current = {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      active: true,
    }
  }

  const handlePointerLeave = () => {
    pointerRef.current = { x: -999, y: -999, active: false }
  }

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    const el = rootRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const x = e.clientX - rect.left
    const y = e.clientY - rect.top
    burstsRef.current.push(
      { x, y, age: 0, maxAge: 1.3, hue: 'gold' },
      { x: x + 8, y: y - 5, age: 0.08, maxAge: 1.15, hue: 'emerald' },
    )
    if (burstsRef.current.length > 24) burstsRef.current.splice(0, burstsRef.current.length - 24)
  }

  useEffect(() => {
    if (quality === 'static' || !isVisible || !isPageVisible) return
    const root = rootRef.current
    const canvas = canvasRef.current
    if (!root || !canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const unregister = registerActiveEffect()
    let width = Math.max(300, root.clientWidth)
    let height = Math.max(120, root.clientHeight)
    const maxDpr = quality === 'full' ? 1.5 : 1
    let dpr = Math.min(maxDpr, window.devicePixelRatio || 1)
    let segments = buildKnowledgeCanopy(width, height)

    const resize = () => {
      width = Math.max(300, root.clientWidth)
      height = Math.max(120, root.clientHeight)
      dpr = Math.min(maxDpr, window.devicePixelRatio || 1)
      canvas.width = Math.floor(width * dpr)
      canvas.height = Math.floor(height * dpr)
      segments = buildKnowledgeCanopy(width, height)
    }
    resize()

    let roRaf = 0
    const ro = new ResizeObserver(() => {
      if (roRaf) cancelAnimationFrame(roRaf)
      roRaf = requestAnimationFrame(resize)
    })
    ro.observe(root)

    const packetCount = quality === 'full' ? 28 : 14
    const hues: Array<'gold' | 'emerald' | 'cyan'> = ['gold', 'emerald', 'cyan']
    const packets: PulsePacket[] = Array.from({ length: packetCount }, (_, idx) => ({
      segIdx: idx % Math.max(1, segments.length),
      t: (idx * 0.37) % 1,
      speed: 0.24 + (idx % 5) * 0.055,
      hue: hues[idx % hues.length],
    }))

    let rafId = 0
    let lastNow = performance.now()
    const startNow = lastNow

    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) * 0.001))
      lastNow = now
      const t = (now - startNow) * 0.001
      const isDark = document.documentElement.classList.contains('dark')
      const ptr = pointerRef.current

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

      // Rich organic atmospheric backdrop
      const bgGrad = ctx.createLinearGradient(0, 0, width, height)
      if (isDark) {
        bgGrad.addColorStop(0, '#071318')
        bgGrad.addColorStop(0.5, '#091b22')
        bgGrad.addColorStop(1, '#08131d')
      } else {
        bgGrad.addColorStop(0, '#f4f8f5')
        bgGrad.addColorStop(0.5, '#eef6f3')
        bgGrad.addColorStop(1, '#f3f6fa')
      }
      ctx.fillStyle = bgGrad
      ctx.fillRect(0, 0, width, height)

      // Subtle ambient bioluminescent horizon mist
      const mist = ctx.createRadialGradient(
        width * 0.52,
        height * 0.92,
        10,
        width * 0.52,
        height * 0.92,
        width * 0.55,
      )
      if (isDark) {
        mist.addColorStop(0, `rgba(16, 185, 129, ${0.14 * intensity})`)
        mist.addColorStop(0.55, `rgba(14, 165, 233, ${0.06 * intensity})`)
        mist.addColorStop(1, 'rgba(0,0,0,0)')
      } else {
        mist.addColorStop(0, `rgba(16, 185, 129, ${0.11 * intensity})`)
        mist.addColorStop(0.55, `rgba(217, 119, 6, ${0.05 * intensity})`)
        mist.addColorStop(1, 'rgba(255,255,255,0)')
      }
      ctx.fillStyle = mist
      ctx.fillRect(0, 0, width, height)

      // Draw living tapered cubic-Bezier mycelium branches with gentle breeze + pointer attraction
      for (let i = 0; i < segments.length; i += 1) {
        const seg = segments[i]
        const swayAmp = (seg.depth + 1) * 2.1
        const sway = Math.sin(t * 0.85 + seg.phase + seg.treeIdx * 0.7) * swayAmp

        let pullX = 0
        let pullY = 0
        let glowBoost = 0
        if (ptr.active) {
          const dx = ptr.x - seg.x1
          const dy = ptr.y - seg.y1
          const dist = Math.hypot(dx, dy)
          if (dist < 140) {
            const k = (1 - dist / 140) * (1 - dist / 140)
            pullX = dx * k * 0.14
            pullY = dy * k * 0.14
            glowBoost = k
          }
        }

        const ex1 = seg.x1 + sway + pullX
        const ey1 = seg.y1 + pullY
        const ecx2 = seg.cx2 + sway * 0.65 + pullX * 0.5
        const ecy2 = seg.cy2 + pullY * 0.5

        ctx.beginPath()
        ctx.moveTo(seg.x0 + sway * 0.25, seg.y0)
        ctx.bezierCurveTo(seg.cx1 + sway * 0.4, seg.cy1, ecx2, ecy2, ex1, ey1)

        const baseAlpha = (seg.depth === 0 ? 0.56 : seg.depth === 1 ? 0.42 : seg.depth === 2 ? 0.32 : 0.24) * intensity
        const alpha = Math.min(0.95, baseAlpha + glowBoost * 0.48)
        if (isDark) {
          ctx.strokeStyle =
            glowBoost > 0.2
              ? `rgba(251, 191, 36, ${alpha})`
              : `rgba(45, 212, 191, ${alpha})`
        } else {
          ctx.strokeStyle =
            glowBoost > 0.2
              ? `rgba(180, 83, 9, ${alpha})`
              : `rgba(15, 118, 110, ${alpha})`
        }
        ctx.lineWidth = Math.max(0.75, 2.5 - seg.depth * 0.52 + glowBoost * 0.7)
        ctx.lineCap = 'round'
        ctx.stroke()

        // Delicate citation spore bud at branch tips
        if (seg.isTip) {
          const r = 1.6 + glowBoost * 2.2 + Math.sin(t * 1.6 + seg.phase) * 0.35
          ctx.beginPath()
          ctx.arc(ex1, ey1, Math.max(0.8, r), 0, Math.PI * 2)
          ctx.fillStyle = isDark
            ? `rgba(167, 243, 208, ${0.35 + glowBoost * 0.55})`
            : `rgba(13, 148, 136, ${0.32 + glowBoost * 0.48})`
          ctx.fill()
        }
      }

      // Advance and draw luminous semantic pulse packets traveling along branches
      for (let i = 0; i < packets.length; i += 1) {
        const pkt = packets[i]
        pkt.t += pkt.speed * dt
        if (pkt.t >= 1) {
          const prevSeg = segments[pkt.segIdx]
          if (prevSeg && prevSeg.isTip && burstsRef.current.length < 22) {
            burstsRef.current.push({
              x: prevSeg.x1,
              y: prevSeg.y1,
              age: 0,
              maxAge: 1.15,
              hue: pkt.hue,
            })
          }
          pkt.t = 0
          pkt.segIdx = (pkt.segIdx + 7 + (i % 5)) % Math.max(1, segments.length)
        }
        const seg = segments[pkt.segIdx]
        if (!seg) continue
        const sway = Math.sin(t * 0.85 + seg.phase + seg.treeIdx * 0.7) * (seg.depth + 1) * 2.1
        const px = evalCubic(seg.x0 + sway * 0.25, seg.cx1 + sway * 0.4, seg.cx2 + sway * 0.65, seg.x1 + sway, pkt.t)
        const py = evalCubic(seg.y0, seg.cy1, seg.cy2, seg.y1, pkt.t)

        const color =
          pkt.hue === 'gold'
            ? isDark
              ? '251, 191, 36'
              : '217, 119, 6'
            : pkt.hue === 'emerald'
              ? isDark
                ? '52, 211, 153'
                : '5, 150, 105'
              : isDark
                ? '56, 189, 248'
                : '2, 132, 199'

        const halo = ctx.createRadialGradient(px, py, 0.5, px, py, 9)
        halo.addColorStop(0, `rgba(${color}, 0.92)`)
        halo.addColorStop(0.4, `rgba(${color}, 0.35)`)
        halo.addColorStop(1, `rgba(${color}, 0)`)
        ctx.fillStyle = halo
        ctx.beginPath()
        ctx.arc(px, py, 9, 0, Math.PI * 2)
        ctx.fill()

        ctx.fillStyle = isDark ? '#fffbeb' : '#ffffff'
        ctx.beginPath()
        ctx.arc(px, py, 1.7, 0, Math.PI * 2)
        ctx.fill()
      }

      // Expanding citation spore bloom rings
      for (let i = burstsRef.current.length - 1; i >= 0; i -= 1) {
        const b = burstsRef.current[i]
        b.age += dt
        if (b.age >= b.maxAge) {
          burstsRef.current.splice(i, 1)
          continue
        }
        const p = b.age / b.maxAge
        const alpha = (1 - p) * 0.6
        const radius = 3 + p * 22
        ctx.beginPath()
        ctx.arc(b.x, b.y, radius, 0, Math.PI * 2)
        ctx.strokeStyle =
          b.hue === 'gold'
            ? isDark
              ? `rgba(251, 191, 36, ${alpha})`
              : `rgba(217, 119, 6, ${alpha})`
            : isDark
              ? `rgba(52, 211, 153, ${alpha})`
              : `rgba(5, 150, 105, ${alpha})`
        ctx.lineWidth = 1.25 * (1 - p * 0.5)
        ctx.stroke()
      }

      rafId = requestAnimationFrame(frame)
    }

    rafId = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(rafId)
      if (roRaf) cancelAnimationFrame(roRaf)
      ro.disconnect()
      unregister()
    }
  }, [intensity, isPageVisible, isVisible, quality, registerActiveEffect])

  return (
    <div
      ref={rootRef}
      data-effect="bioluminescent-knowledge-loom"
      data-quality={quality}
      onPointerMove={quality === 'static' ? undefined : handlePointerMove}
      onPointerLeave={quality === 'static' ? undefined : handlePointerLeave}
      onPointerDown={quality === 'static' ? undefined : handlePointerDown}
      className={`relative overflow-hidden ${className}`}
    >
      {quality === 'static' ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_30%_75%,rgba(16,185,129,0.14),transparent_55%),radial-gradient(circle_at_75%_35%,rgba(217,119,6,0.10),transparent_55%)]"
        />
      ) : (
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 block h-full w-full"
        />
      )}
    </div>
  )
}

export default BioluminescentKnowledgeLoom
