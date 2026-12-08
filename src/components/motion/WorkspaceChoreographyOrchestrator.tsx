'use client'

import { useEffect, useRef, useState } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import {
  DEFAULT_WORKSPACE_TRANSITION_SPEC,
  TRANSITION_BY_SECTION,
  resolveWorkspaceTransition,
  type NavigationDirection,
  type WorkspaceTransitionSpec,
} from '@/lib/motion/motion-router'

export type { WorkspaceTransitionSpec }

interface Shard {
  cx: number
  cy: number
  points: Array<[number, number]>
  vx: number
  vy: number
  rot: number
  vrot: number
  alpha: number
}

/**
 * Context-specific, non-blocking workspace transition orchestrator (MOTION-0101..MOTION-0114).
 * Replaces universal Glass Shatter overuse: every workspace receives a deterministic visual identity,
 * while Glass Shatter is restricted strictly to cinematic jumps into Media Studio (never on protected video search).
 */
export function WorkspaceChoreographyOrchestrator({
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
  const timerRef = useRef<number>(0)

  const [activeTransition, setActiveTransition] = useState<{
    spec: WorkspaceTransitionSpec
    direction: NavigationDirection
    key: number
    from: string
    to: string
  } | null>(null)
  const [lastFiredSpec, setLastFiredSpec] = useState<WorkspaceTransitionSpec>(
    TRANSITION_BY_SECTION[sectionKey] ?? DEFAULT_WORKSPACE_TRANSITION_SPEC,
  )
  const [lastDirection, setLastDirection] = useState<NavigationDirection>('lateral')

  useEffect(() => {
    const prev = prevSectionRef.current
    prevSectionRef.current = sectionKey

    if (prev === sectionKey) return
    if (effectiveQuality === 'static' || !isPageVisible) return

    const isProtectedVideo = pathname.startsWith('/workspace/video/search')
    if (isProtectedVideo) return

    const { spec, direction, useShatterAccent } = resolveWorkspaceTransition({
      fromSection: prev,
      toSection: sectionKey,
      pathname,
      quality: effectiveQuality,
    })

    if (timerRef.current) {
      window.clearTimeout(timerRef.current)
      timerRef.current = 0
    }
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current)
      rafRef.current = 0
    }

    const unregister = registerActiveEffect()
    let released = false
    const release = () => {
      if (released) return
      released = true
      unregister()
    }

    const canvasEl = canvasRef.current
    const startId = window.requestAnimationFrame(() => {
      setLastFiredSpec(spec)
      setLastDirection(direction)
      setActiveTransition({ spec, direction, key: Date.now(), from: prev, to: sectionKey })
    })

    if (spec.mode === 'canvas') {
      const canvas = canvasEl
      const ctx = canvas?.getContext('2d')
      if (canvas && ctx) {
        const width = window.innerWidth
        const height = window.innerHeight
        const dpr = Math.min(effectiveQuality === 'full' ? 1.5 : 1, window.devicePixelRatio || 1)
        canvas.width = Math.max(1, Math.floor(width * dpr))
        canvas.height = Math.max(1, Math.floor(height * dpr))
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
        canvas.style.opacity = '1'

        const dark = document.documentElement.classList.contains('dark')
        const start = performance.now()
        const duration = Number.isFinite(spec.durationMs) ? Math.max(1, spec.durationMs) : 1

        // Prepare optional Media Studio controlled Glass Shatter shards
        const shards: Shard[] = []
        if (useShatterAccent) {
          const cols = 4
          const rows = 3
          const cellW = width / cols
          const cellH = height / rows
          for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
              const x0 = c * cellW
              const y0 = r * cellH
              const x1 = x0 + cellW
              const y1 = y0 + cellH
              const xm = x0 + cellW * 0.5
              const ym = y0 + cellH * 0.5
              const tris: Array<Array<[number, number]>> = [
                [[x0, y0], [x1, y0], [xm, ym]],
                [[x1, y0], [x1, y1], [xm, ym]],
                [[x1, y1], [x0, y1], [xm, ym]],
              ]
              for (const pts of tris) {
                const cx = (pts[0][0] + pts[1][0] + pts[2][0]) / 3
                const cy = (pts[0][1] + pts[1][1] + pts[2][1]) / 3
                const dx = cx - width * 0.5
                const dy = cy - height * 0.5
                const dist = Math.hypot(dx, dy) || 1
                shards.push({
                  cx,
                  cy,
                  points: pts.map(([px, py]) => [px - cx, py - cy]),
                  vx: (dx / dist) * (3 + Math.random() * 3.5),
                  vy: (dy / dist) * (3 + Math.random() * 3.5) - 1.2,
                  rot: 0,
                  vrot: (Math.random() - 0.5) * 0.12,
                  alpha: 0.45,
                })
              }
            }
          }
        }

        const tick = (now: number) => {
          // Keep animation progress in range even if the first animation frame
          // arrives before the timestamp used to start this transition.
          const t = Math.max(0, Math.min(1, (now - start) / duration))
          const ease = 1 - Math.pow(1 - t, 3)
          const fade = Math.sin(t * Math.PI)
          ctx.clearRect(0, 0, width, height)

          if (spec.id === 'spatial-iris-overview') {
            const cx = width * 0.52
            const cy = height * 0.48
            const maxR = Math.max(0, Math.hypot(width, height) * 0.72)
            const r = Math.max(0, ease * maxR)
            ctx.beginPath()
            ctx.arc(cx, cy, r, 0, Math.PI * 2)
            ctx.strokeStyle = dark ? `rgba(129, 140, 248, ${fade * 0.55})` : `rgba(79, 70, 229, ${fade * 0.42})`
            ctx.lineWidth = Math.max(1.5, 16 * (1 - t))
            ctx.stroke()

            ctx.beginPath()
            ctx.arc(cx, cy, Math.max(4, r * 0.78), 0, Math.PI * 2)
            ctx.strokeStyle = dark ? `rgba(255, 255, 255, ${fade * 0.25})` : `rgba(15, 23, 42, ${fade * 0.18})`
            ctx.lineWidth = 1.5
            ctx.stroke()
          } else if (spec.id === 'acoustic-wave-chat') {
            const sweepX = ease * (width + 240) - 120
            const grad = ctx.createLinearGradient(sweepX - 180, 0, sweepX + 120, 0)
            grad.addColorStop(0, 'rgba(59, 130, 246, 0)')
            grad.addColorStop(0.55, dark ? `rgba(96, 165, 250, ${fade * 0.18})` : `rgba(37, 99, 235, ${fade * 0.14})`)
            grad.addColorStop(1, 'rgba(59, 130, 246, 0)')
            ctx.fillStyle = grad
            ctx.fillRect(0, 0, width, height)

            for (let w = 0; w < 2; w++) {
              ctx.beginPath()
              for (let y = 0; y <= height; y += 16) {
                const wave = Math.sin(y * 0.015 + t * 8 + w * 1.4) * (24 * fade)
                const x = sweepX + wave + w * 22
                if (y === 0) ctx.moveTo(x, y)
                else ctx.lineTo(x, y)
              }
              ctx.strokeStyle = dark ? `rgba(147, 197, 253, ${fade * 0.55})` : `rgba(37, 99, 235, ${fade * 0.45})`
              ctx.lineWidth = w === 0 ? 2 : 1
              ctx.stroke()
            }
          } else if (spec.id === 'neural-orbit-agents') {
            const cx = width * 0.55
            const cy = height * 0.45
            for (let ring = 0; ring < 3; ring++) {
              const localT = Math.max(0, Math.min(1, (t - ring * 0.1) / 0.8))
              const radius = (0.15 + localT * 0.65) * Math.min(width, height)
              const alpha = Math.sin(localT * Math.PI) * 0.5
              ctx.beginPath()
              ctx.arc(cx, cy, radius, 0, Math.PI * 2)
              ctx.strokeStyle = dark ? `rgba(192, 132, 252, ${alpha})` : `rgba(126, 34, 206, ${alpha * 0.75})`
              ctx.lineWidth = 1.5
              ctx.stroke()

              const nodeAngle = localT * Math.PI * 2 + ring * 2.1
              ctx.beginPath()
              ctx.arc(cx + Math.cos(nodeAngle) * radius, cy + Math.sin(nodeAngle) * radius, 4.5, 0, Math.PI * 2)
              ctx.fillStyle = dark ? `rgba(216, 180, 254, ${alpha * 1.3})` : `rgba(126, 34, 206, ${alpha})`
              ctx.fill()
            }
          } else if (spec.id === 'optical-caustic-media') {
            const cx = width * 0.52
            const cy = height * 0.48
            const radius = ease * Math.hypot(width, height) * 0.65
            const grad = ctx.createRadialGradient(cx, cy, Math.max(2, radius * 0.7), cx, cy, Math.max(4, radius))
            grad.addColorStop(0, 'rgba(245, 158, 11, 0)')
            grad.addColorStop(0.7, `rgba(245, 158, 11, ${fade * 0.22})`)
            grad.addColorStop(1, 'rgba(245, 158, 11, 0)')
            ctx.fillStyle = grad
            ctx.fillRect(0, 0, width, height)

            for (const s of shards) {
              s.cx += s.vx
              s.cy += s.vy
              s.vy += 0.22
              s.rot += s.vrot
              const a = Math.max(0, s.alpha * (1 - t * t))
              if (a <= 0.01) continue
              ctx.save()
              ctx.translate(s.cx, s.cy)
              ctx.rotate(s.rot)
              ctx.beginPath()
              ctx.moveTo(s.points[0][0], s.points[0][1])
              ctx.lineTo(s.points[1][0], s.points[1][1])
              ctx.lineTo(s.points[2][0], s.points[2][1])
              ctx.closePath()
              ctx.fillStyle = `rgba(245, 158, 11, ${a * 0.16})`
              ctx.fill()
              ctx.strokeStyle = `rgba(255, 255, 255, ${a * 0.65})`
              ctx.lineWidth = 1.1
              ctx.stroke()
              ctx.restore()
            }
          }

          if (t < 1) {
            rafRef.current = window.requestAnimationFrame(tick)
          } else {
            ctx.clearRect(0, 0, width, height)
            canvas.style.opacity = '0'
            rafRef.current = 0
            setActiveTransition(null)
            release()
          }
        }

        rafRef.current = window.requestAnimationFrame(tick)
      }
    } else {
      timerRef.current = window.setTimeout(() => {
        setActiveTransition(null)
        release()
      }, spec.durationMs)
    }

    return () => {
      window.cancelAnimationFrame(startId)
      if (timerRef.current) {
        window.clearTimeout(timerRef.current)
        timerRef.current = 0
      }
      if (rafRef.current) {
        window.cancelAnimationFrame(rafRef.current)
        rafRef.current = 0
      }
      if (canvasEl) {
        const ctx = canvasEl.getContext('2d')
        ctx?.clearRect(0, 0, canvasEl.width, canvasEl.height)
        canvasEl.style.opacity = '0'
      }
      release()
    }
  }, [effectiveQuality, isPageVisible, pathname, registerActiveEffect, sectionKey])

  const currentSpec = activeTransition?.spec ?? lastFiredSpec
  const direction = activeTransition?.direction ?? lastDirection

  return (
    <div
      data-effect="workspace-choreography"
      data-motion-router="MOTION-000248"
      data-direction={direction}
      data-transition-id={currentSpec.id}
      data-motion-id={currentSpec.motionId}
      data-transition-active={activeTransition ? 'true' : 'false'}
      data-quality={effectiveQuality}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-40 overflow-hidden"
    >
      <canvas
        ref={canvasRef}
        className="pointer-events-none absolute inset-0 h-full w-full opacity-0 transition-opacity duration-150"
      />

      {activeTransition && activeTransition.spec.mode === 'css-bands' && (
        <div key={activeTransition.key} className="absolute inset-0 flex">
          {[0, 1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              style={{
                background: activeTransition.spec.accent,
                animation: `omniBandSweep 420ms cubic-bezier(0.76, 0, 0.24, 1) ${idx * 28}ms both`,
              }}
              className="h-full flex-1 border-r border-white/10"
            />
          ))}
        </div>
      )}

      {activeTransition && activeTransition.spec.mode === 'css-fold' && (
        <div
          key={activeTransition.key}
          style={{
            background: `linear-gradient(90deg, transparent 0%, ${activeTransition.spec.accent} 48%, rgba(255,255,255,0.22) 50%, transparent 100%)`,
            animation: 'omniFolioCrease 420ms cubic-bezier(0.22, 1, 0.36, 1) both',
          }}
          className="absolute inset-0"
        />
      )}

      {activeTransition && activeTransition.spec.mode === 'css-depth' && (
        <div key={activeTransition.key} className="absolute inset-0 flex items-center justify-center">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              style={{
                borderColor: activeTransition.spec.accent,
                animation: `omniDepthFrame 380ms cubic-bezier(0.16, 1, 0.3, 1) ${idx * 45}ms both`,
              }}
              className="absolute h-[70vh] w-[72vw] rounded-3xl border-2"
            />
          ))}
        </div>
      )}

      {activeTransition && activeTransition.spec.mode === 'css-blinds' && (
        <div key={activeTransition.key} className="absolute inset-0 grid grid-cols-4">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              style={{
                background: activeTransition.spec.accent,
                animation: `omniBlindDrop 400ms cubic-bezier(0.22, 1, 0.36, 1) ${idx * 35}ms both`,
              }}
              className="h-full border-r border-white/10"
            />
          ))}
        </div>
      )}

      {activeTransition && activeTransition.spec.mode === 'css-scanline' && (
        <div key={activeTransition.key} className="absolute inset-0">
          <div
            style={{
              background: `linear-gradient(180deg, transparent, ${activeTransition.spec.accent}, transparent)`,
              animation: 'omniScanlineSweep 400ms cubic-bezier(0.22, 1, 0.36, 1) both',
            }}
            className="absolute inset-x-0 h-28"
          />
        </div>
      )}

      {activeTransition && activeTransition.spec.mode === 'css-ribbon' && (
        <div key={activeTransition.key} className="absolute inset-0 flex flex-col justify-center gap-6">
          <div
            style={{
              background: activeTransition.spec.accent,
              animation: 'omniRibbonLeft 380ms cubic-bezier(0.16, 1, 0.3, 1) both',
            }}
            className="h-12 w-full"
          />
          <div
            style={{
              background: activeTransition.spec.accent,
              animation: 'omniRibbonRight 380ms cubic-bezier(0.16, 1, 0.3, 1) 40ms both',
            }}
            className="h-12 w-full"
          />
        </div>
      )}

      {activeTransition && activeTransition.spec.mode === 'css-bars' && (
        <div key={activeTransition.key} className="absolute inset-0 flex items-end gap-2 px-6">
          {[0, 1, 2, 3, 4, 5, 6, 7].map((idx) => (
            <div
              key={idx}
              style={{
                background: activeTransition.spec.accent,
                animation: `omniBarPulse 380ms cubic-bezier(0.22, 1, 0.36, 1) ${idx * 22}ms both`,
              }}
              className="h-full flex-1 rounded-t-lg"
            />
          ))}
        </div>
      )}

      {activeTransition && activeTransition.spec.mode === 'css-veil' && (
        <div
          key={activeTransition.key}
          data-motion-id="MOTION-000446"
          data-motion-tier="S+"
          className="absolute inset-0 overflow-hidden"
        >
          <div
            style={{
              background: `linear-gradient(118deg, transparent 15%, ${activeTransition.spec.accent} 46%, rgba(251, 191, 36, 0.32) 52%, transparent 82%)`,
              animation: 'omniVeilSweep 460ms cubic-bezier(0.16, 1, 0.3, 1) both',
            }}
            className="absolute inset-0"
          />
          <div
            style={{
              background: `linear-gradient(118deg, transparent 35%, rgba(255, 255, 255, 0.22) 50%, transparent 65%)`,
              animation: 'omniVeilSweep 460ms cubic-bezier(0.16, 1, 0.3, 1) 55ms both',
            }}
            className="absolute inset-0"
          />
        </div>
      )}

      {activeTransition && activeTransition.spec.mode === 'css-shutter' && (
        <div key={activeTransition.key} className="absolute inset-0 overflow-hidden">
          <div
            style={{
              background: `linear-gradient(180deg, ${activeTransition.spec.accent}, rgba(59, 130, 246, 0.16))`,
              animation: 'omniShutterTop 380ms cubic-bezier(0.16, 1, 0.3, 1) both',
            }}
            className="absolute inset-x-0 top-0 h-1/2 border-b border-[var(--ds-accent)]/35"
          />
          <div
            style={{
              background: `linear-gradient(0deg, ${activeTransition.spec.accent}, rgba(59, 130, 246, 0.16))`,
              animation: 'omniShutterBottom 380ms cubic-bezier(0.16, 1, 0.3, 1) both',
            }}
            className="absolute inset-x-0 bottom-0 h-1/2 border-t border-[var(--ds-accent)]/35"
          />
        </div>
      )}

      {activeTransition && activeTransition.spec.mode === 'css-rule' && (
        <div
          key={activeTransition.key}
          style={{
            background: activeTransition.spec.accent,
            animation: 'omniEditorialRule 300ms cubic-bezier(0.16, 1, 0.3, 1) both',
          }}
          className="absolute inset-x-0 top-0 h-[2px]"
        />
      )}
    </div>
  )
}
