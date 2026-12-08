'use client'

import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { useElementVisibility } from '@/components/motion/useElementVisibility'
import type { BaseEffectProps } from '@/lib/motion'
import { createFullscreenShader, resizeCanvasToContainer } from './webgl2-utils'

export interface ProceduralFabricWavesProps extends BaseEffectProps {
  className?: string
}

const FABRIC_FRAG_GLSL = `#version 300 es
precision mediump float;
in vec2 v_uv;
out vec4 outColor;
uniform float u_time;
uniform vec2 u_pointer;
uniform float u_dark;
uniform float u_intensity;

void main() {
  vec2 uv = v_uv;
  float ripple = sin((uv.x * 9.0 + uv.y * 4.5) - u_time * 1.1) * 0.5 + 0.5;
  float fold = sin(uv.x * 16.0 - uv.y * 7.0 + u_time * 0.8 + u_pointer.x * 3.0) * 0.5 + 0.5;
  float sheen = pow(ripple * 0.65 + fold * 0.35, 2.2) * u_intensity;
  float ptrDist = length(uv - u_pointer);
  float glow = exp(-ptrDist * 4.5) * 0.16 * u_intensity;

  vec3 darkBg = vec3(0.055, 0.058, 0.068);
  vec3 lightBg = vec3(0.955, 0.96, 0.972);
  vec3 base = mix(lightBg, darkBg, u_dark);
  vec3 highlight = mix(vec3(0.84, 0.87, 0.94), vec3(0.22, 0.25, 0.32), u_dark);

  vec3 col = mix(base, highlight, sheen * 0.24 + glow);
  outColor = vec4(col, 1.0);
}`

/**
 * Effect 54 — Procedural Fabric Waves
 * GLSL anisotropic woven highlight shader responding to pointer sweep.
 */
export function ProceduralFabricWaves({
  enabled = true,
  intensity = 0.75,
  qualityOverride,
  className = '',
}: ProceduralFabricWavesProps) {
  const { effectiveQuality, isPageVisible, registerActiveEffect } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality

  const rootRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const isVisible = useElementVisibility(rootRef)
  const pointerRef = useRef({ x: 0.5, y: 0.5, tx: 0.5, ty: 0.5 })
  const [contextLost, setContextLost] = useState(false)

  useEffect(() => {
    if (quality === 'static' || !isVisible || !isPageVisible || contextLost) return
    const canvas = canvasRef.current
    const root = rootRef.current
    if (!canvas || !root) return

    const unregister = registerActiveEffect()
    const scale = quality === 'full' ? 0.85 : 0.65
    let size = resizeCanvasToContainer(canvas, root, scale)
    const ro = new ResizeObserver(() => {
      window.requestAnimationFrame(() => {
        size = resizeCanvasToContainer(canvas, root, scale)
      })
    })
    ro.observe(root)

    const shader = createFullscreenShader(canvas, FABRIC_FRAG_GLSL)
    const onLost = (e: Event) => {
      e.preventDefault()
      setContextLost(true)
    }
    const onRestored = () => setContextLost(false)
    canvas.addEventListener('webglcontextlost', onLost)
    canvas.addEventListener('webglcontextrestored', onRestored)

    let rafId = 0
    const start = performance.now()

    if (shader) {
      const { gl, program, vao } = shader
      const uTime = gl.getUniformLocation(program, 'u_time')
      const uPtr = gl.getUniformLocation(program, 'u_pointer')
      const uDark = gl.getUniformLocation(program, 'u_dark')
      const uIntensity = gl.getUniformLocation(program, 'u_intensity')

      const frame = (now: number) => {
        pointerRef.current.x += (pointerRef.current.tx - pointerRef.current.x) * 0.08
        pointerRef.current.y += (pointerRef.current.ty - pointerRef.current.y) * 0.08
        gl.viewport(0, 0, canvas.width, canvas.height)
        gl.useProgram(program)
        gl.bindVertexArray(vao)
        gl.uniform1f(uTime, (now - start) * 0.001)
        gl.uniform2f(uPtr, pointerRef.current.x, 1 - pointerRef.current.y)
        gl.uniform1f(uDark, document.documentElement.classList.contains('dark') ? 1 : 0)
        gl.uniform1f(uIntensity, intensity)
        gl.drawArrays(gl.TRIANGLES, 0, 6)
        rafId = window.requestAnimationFrame(frame)
      }
      rafId = window.requestAnimationFrame(frame)
    } else {
      const ctx2d = canvas.getContext('2d')
      const frame2d = (now: number) => {
        if (!ctx2d) return
        const t = (now - start) * 0.001
        ctx2d.setTransform(size.dpr, 0, 0, size.dpr, 0, 0)
        ctx2d.clearRect(0, 0, size.width, size.height)
        for (let i = 0; i < 6; i++) {
          const y = (size.height / 6) * i + Math.sin(t + i) * 10
          ctx2d.beginPath()
          ctx2d.moveTo(0, y)
          ctx2d.bezierCurveTo(size.width * 0.35, y - 16, size.width * 0.65, y + 16, size.width, y)
          ctx2d.strokeStyle = 'rgba(148,163,184,0.16)'
          ctx2d.stroke()
        }
        rafId = window.requestAnimationFrame(frame2d)
      }
      rafId = window.requestAnimationFrame(frame2d)
    }

    return () => {
      window.cancelAnimationFrame(rafId)
      canvas.removeEventListener('webglcontextlost', onLost)
      canvas.removeEventListener('webglcontextrestored', onRestored)
      ro.disconnect()
      shader?.dispose()
      unregister()
    }
  }, [contextLost, intensity, isPageVisible, isVisible, quality, registerActiveEffect])

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (quality === 'static' || !rootRef.current) return
    const rect = rootRef.current.getBoundingClientRect()
    pointerRef.current.tx = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)))
    pointerRef.current.ty = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)))
  }

  const isAbsolute = /\babsolute\b/.test(className)

  return (
    <div
      ref={rootRef}
      onPointerMove={quality !== 'static' ? onPointerMove : undefined}
      data-effect="procedural-fabric-waves"
      data-effect-number="54"
      data-quality={quality}
      className={`${isAbsolute ? '' : 'relative min-h-[120px]'} overflow-hidden rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] ${className}`}
    >
      {quality === 'static' || contextLost ? (
        <div className="h-full w-full bg-[linear-gradient(125deg,rgba(148,163,184,0.08),transparent_45%,rgba(148,163,184,0.1))]" />
      ) : (
        <canvas ref={canvasRef} aria-hidden="true" className="block h-full w-full" />
      )}
    </div>
  )
}
