'use client'

import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { useElementVisibility } from '@/components/motion/useElementVisibility'
import type { BaseEffectProps } from '@/lib/motion'
import { createFullscreenShader, resizeCanvasToContainer } from './webgl2-utils'

export interface MetaballMorphingProps extends BaseEffectProps {
  className?: string
}

const METABALL_FRAG_GLSL = `#version 300 es
precision mediump float;
in vec2 v_uv;
out vec4 outColor;
uniform float u_time;
uniform vec2 u_pointer;
uniform vec2 u_res;
uniform float u_dark;
uniform float u_intensity;

float smin(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}

void main() {
  float ar = u_res.x / max(1.0, u_res.y);
  vec2 aspect = vec2(ar, 1.0);
  vec2 p = (v_uv - 0.5) * aspect;
  vec2 m = (u_pointer - 0.5) * aspect;
  float spread = max(0.32, ar * 0.34);

  vec2 c1 = vec2(sin(u_time * 0.72) * spread * 0.95 - spread * 0.25, cos(u_time * 0.85) * 0.14);
  vec2 c2 = vec2(cos(u_time * 0.64) * spread * 0.88 + spread * 0.2, sin(u_time * 1.05) * 0.15);
  vec2 c3 = vec2(sin(u_time * 0.52 + 2.1) * spread * 0.6, cos(u_time * 0.9 + 1.2) * 0.12);
  vec2 c4 = mix(vec2(0.0, 0.0), m, 0.65 * u_intensity);

  float d1 = length(p - c1) - 0.22;
  float d2 = length(p - c2) - 0.20;
  float d3 = length(p - c3) - 0.18;
  float d4 = length(p - c4) - 0.16;
  float d = smin(smin(d1, d2, 0.24), smin(d3, d4, 0.24), 0.24);

  float edge = 1.0 - smoothstep(-0.015, 0.02, d);
  float rim = smoothstep(-0.07, 0.0, d) * (1.0 - smoothstep(0.0, 0.025, d));

  vec3 bg = mix(vec3(0.965, 0.97, 0.985), vec3(0.07, 0.075, 0.095), u_dark);
  vec3 fill = mix(vec3(0.28, 0.38, 0.68), vec3(0.55, 0.66, 0.95), u_dark);
  vec3 accent = mix(vec3(0.31, 0.42, 0.95), vec3(0.45, 0.68, 1.0), u_dark);

  vec3 col = mix(bg, fill, edge * 0.26);
  col = mix(col, accent, rim * 0.58 * u_intensity);

  outColor = vec4(col, 1.0);
}`

/**
 * Effect 59 — Metaball Morphing
 * Implicit-surface SDF metaball WebGL2 fragment shader blending organic shapes in real time.
 */
export function MetaballMorphing({
  enabled = true,
  intensity = 0.85,
  qualityOverride,
  className = '',
}: MetaballMorphingProps) {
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
    let size = resizeCanvasToContainer(canvas, root, quality === 'full' ? 1.5 : 1)
    const ro = new ResizeObserver(() => {
      window.requestAnimationFrame(() => {
        size = resizeCanvasToContainer(canvas, root, quality === 'full' ? 1.5 : 1)
      })
    })
    ro.observe(root)

    const shader = createFullscreenShader(canvas, METABALL_FRAG_GLSL)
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
      const uRes = gl.getUniformLocation(program, 'u_res')
      const uDark = gl.getUniformLocation(program, 'u_dark')
      const uIntensity = gl.getUniformLocation(program, 'u_intensity')

      const frame = (now: number) => {
        pointerRef.current.x += (pointerRef.current.tx - pointerRef.current.x) * 0.1
        pointerRef.current.y += (pointerRef.current.ty - pointerRef.current.y) * 0.1
        gl.viewport(0, 0, canvas.width, canvas.height)
        gl.useProgram(program)
        gl.bindVertexArray(vao)
        gl.uniform1f(uTime, (now - start) * 0.001)
        gl.uniform2f(uPtr, pointerRef.current.x, 1 - pointerRef.current.y)
        gl.uniform2f(uRes, size.width, size.height)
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
        const cx = size.width * 0.5
        const cy = size.height * 0.5
        for (let i = 0; i < 3; i++) {
          ctx2d.beginPath()
          ctx2d.arc(cx + Math.sin(t + i * 2) * 28, cy + Math.cos(t * 0.9 + i) * 16, 26, 0, Math.PI * 2)
          ctx2d.fillStyle = 'rgba(59,130,246,0.16)'
          ctx2d.fill()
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

  const hasExplicitHeight = /\bh-/.test(className)

  return (
    <div
      ref={rootRef}
      onPointerMove={quality !== 'static' ? onPointerMove : undefined}
      data-effect="metaball-morphing"
      data-effect-number="59"
      data-quality={quality}
      className={`relative overflow-hidden rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] ${hasExplicitHeight ? '' : 'min-h-[140px]'} ${className}`}
    >
      {quality === 'static' || contextLost ? (
        <div className="flex h-full items-center justify-center text-xs text-[var(--ds-text-3)]">
          Organic SDF Surface
        </div>
      ) : (
        <canvas ref={canvasRef} aria-hidden="true" className="block h-full w-full" />
      )}
    </div>
  )
}
