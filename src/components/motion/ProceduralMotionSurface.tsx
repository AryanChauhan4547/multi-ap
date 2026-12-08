'use client'

import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import {
  ALL_SHADER_RECIPES,
  buildComposedFragmentShader,
  type AnyShaderRecipeId,
} from '@/lib/motion/shader-composer'
import { useElementVisibility } from './useElementVisibility'
import { createFullscreenShader, resizeCanvasToContainer } from './webgl/webgl2-utils'

export interface ProceduralMotionSurfaceProps {
  recipe: AnyShaderRecipeId
  intensity?: number
  className?: string
  children?: ReactNode
}

const DEFAULT_FALLBACK_ACCENT: [string, string] = ['rgba(59, 130, 246, 0.16)', 'rgba(99, 102, 241, 0.12)']

const FALLBACK_ACCENTS: Partial<Record<AnyShaderRecipeId, [string, string]>> = {
  'voronoi-prism': ['rgba(59, 130, 246, 0.16)', 'rgba(99, 102, 241, 0.12)'],
  'curl-aurora': ['rgba(16, 185, 129, 0.16)', 'rgba(59, 130, 246, 0.12)'],
  'chromatic-lens': ['rgba(99, 102, 241, 0.16)', 'rgba(14, 165, 233, 0.12)'],
  'liquid-chrome': ['rgba(148, 163, 184, 0.18)', 'rgba(100, 116, 139, 0.12)'],
  'torus-sdf': ['rgba(59, 130, 246, 0.18)', 'rgba(56, 189, 248, 0.12)'],
  'caustic-basin': ['rgba(14, 165, 233, 0.16)', 'rgba(37, 99, 235, 0.12)'],
  'filament-synapse': ['rgba(99, 102, 241, 0.16)', 'rgba(6, 182, 212, 0.12)'],
  'iridescent-film': ['rgba(139, 92, 246, 0.14)', 'rgba(14, 165, 233, 0.12)'],
  'contour-topography': ['rgba(71, 85, 105, 0.14)', 'rgba(59, 130, 246, 0.10)'],
  'brushed-anisotropic': ['rgba(148, 163, 184, 0.15)', 'rgba(203, 213, 225, 0.10)'],
}

export function ProceduralMotionSurface({
  recipe,
  intensity = 0.85,
  className = '',
  children,
}: ProceduralMotionSurfaceProps) {
  const { effectiveQuality, isPageVisible, registerActiveEffect } = useMotion()
  const quality = effectiveQuality
  const spec = ALL_SHADER_RECIPES[recipe]

  const rootRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const pointerTargetRef = useRef<{ x: number; y: number }>({ x: 0.5, y: 0.5 })
  const pointerSmoothRef = useRef<{ x: number; y: number }>({ x: 0.5, y: 0.5 })

  const isVisible = useElementVisibility(rootRef)
  const [contextLost, setContextLost] = useState(false)

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const el = rootRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return
    pointerTargetRef.current = {
      x: Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, 1 - (e.clientY - rect.top) / rect.height)),
    }
  }

  const handlePointerLeave = () => {
    pointerTargetRef.current = { x: 0.5, y: 0.5 }
  }

  useEffect(() => {
    if (quality === 'static' || !isVisible || !isPageVisible || contextLost) return
    const canvas = canvasRef.current
    const root = rootRef.current
    if (!canvas || !root) return

    const unregister = registerActiveEffect()
    const maxDpr = quality === 'full' ? 1.25 : 0.85
    let size = resizeCanvasToContainer(canvas, root, maxDpr)
    let resizeRaf = 0
    const ro = new ResizeObserver(() => {
      if (resizeRaf) cancelAnimationFrame(resizeRaf)
      resizeRaf = requestAnimationFrame(() => {
        size = resizeCanvasToContainer(canvas, root, maxDpr)
      })
    })
    ro.observe(root)

    const fragmentSource = buildComposedFragmentShader(recipe)
    const shader = createFullscreenShader(canvas, fragmentSource, quality)

    const onLost = (e: Event) => {
      e.preventDefault()
      setContextLost(true)
    }
    const onRestored = () => setContextLost(false)
    canvas.addEventListener('webglcontextlost', onLost)
    canvas.addEventListener('webglcontextrestored', onRestored)

    let rafId = 0
    const start = performance.now()
    const clampedIntensity = Math.min(1.5, Math.max(0, intensity))

    if (shader) {
      const { gl, program, vao } = shader
      const uTime = gl.getUniformLocation(program, 'u_time')
      const uPointer = gl.getUniformLocation(program, 'u_pointer')
      const uRes = gl.getUniformLocation(program, 'u_res')
      const uDark = gl.getUniformLocation(program, 'u_dark')
      const uIntensity = gl.getUniformLocation(program, 'u_intensity')

      const frame = (now: number) => {
        const ptr = pointerSmoothRef.current
        const tgt = pointerTargetRef.current
        ptr.x += (tgt.x - ptr.x) * 0.12
        ptr.y += (tgt.y - ptr.y) * 0.12

        gl.viewport(0, 0, canvas.width, canvas.height)
        gl.useProgram(program)
        gl.bindVertexArray(vao)
        gl.uniform1f(uTime, (now - start) * 0.001)
        gl.uniform2f(uPointer, ptr.x, ptr.y)
        gl.uniform2f(uRes, Math.max(1, canvas.width), Math.max(1, canvas.height))
        gl.uniform1f(uDark, document.documentElement.classList.contains('dark') ? 1 : 0)
        gl.uniform1f(uIntensity, clampedIntensity)
        gl.drawArrays(gl.TRIANGLES, 0, 6)
        rafId = window.requestAnimationFrame(frame)
      }
      rafId = window.requestAnimationFrame(frame)
    } else {
      const ctx2d = canvas.getContext('2d')
      const [accentA, accentB] = FALLBACK_ACCENTS[recipe] ?? DEFAULT_FALLBACK_ACCENT
      const frame2d = (now: number) => {
        if (!ctx2d) return
        const t = (now - start) * 0.001
        const ptr = pointerSmoothRef.current
        const tgt = pointerTargetRef.current
        ptr.x += (tgt.x - ptr.x) * 0.1
        ptr.y += (tgt.y - ptr.y) * 0.1

        ctx2d.setTransform(size.dpr, 0, 0, size.dpr, 0, 0)
        ctx2d.clearRect(0, 0, size.width, size.height)

        const cx1 = size.width * (0.28 + ptr.x * 0.24 + Math.sin(t * 0.7) * 0.06)
        const cy1 = size.height * (0.45 + (1 - ptr.y) * 0.18 + Math.cos(t * 0.6) * 0.1)
        const r1 = Math.max(size.width, size.height) * 0.55
        const g1 = ctx2d.createRadialGradient(cx1, cy1, 4, cx1, cy1, r1)
        g1.addColorStop(0, accentA)
        g1.addColorStop(1, 'transparent')
        ctx2d.fillStyle = g1
        ctx2d.fillRect(0, 0, size.width, size.height)

        const cx2 = size.width * (0.72 - ptr.x * 0.16 + Math.cos(t * 0.55) * 0.07)
        const cy2 = size.height * (0.55 - (1 - ptr.y) * 0.12 + Math.sin(t * 0.65) * 0.1)
        const g2 = ctx2d.createRadialGradient(cx2, cy2, 4, cx2, cy2, r1 * 0.85)
        g2.addColorStop(0, accentB)
        g2.addColorStop(1, 'transparent')
        ctx2d.fillStyle = g2
        ctx2d.fillRect(0, 0, size.width, size.height)

        rafId = window.requestAnimationFrame(frame2d)
      }
      rafId = window.requestAnimationFrame(frame2d)
    }

    return () => {
      window.cancelAnimationFrame(rafId)
      if (resizeRaf) cancelAnimationFrame(resizeRaf)
      canvas.removeEventListener('webglcontextlost', onLost)
      canvas.removeEventListener('webglcontextrestored', onRestored)
      ro.disconnect()
      shader?.dispose()
      unregister()
    }
  }, [contextLost, intensity, isPageVisible, isVisible, quality, recipe, registerActiveEffect])

  return (
    <div
      ref={rootRef}
      data-effect="procedural-motion-surface"
      data-recipe={recipe}
      data-motion-id={spec.motionId}
      data-quality={quality}
      onPointerMove={quality === 'static' ? undefined : handlePointerMove}
      onPointerLeave={quality === 'static' ? undefined : handlePointerLeave}
      className={`relative overflow-hidden bg-[var(--ds-panel)] ${className}`}
    >
      {quality === 'static' || contextLost ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_65%_40%,rgba(59,130,246,0.10),transparent_68%)]"
        />
      ) : (
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 block h-full w-full"
        />
      )}
      {children ? <div className="relative z-10 h-full w-full">{children}</div> : null}
    </div>
  )
}

export default ProceduralMotionSurface
