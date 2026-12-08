'use client'

import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { useElementVisibility } from '@/components/motion/useElementVisibility'
import type { BaseEffectProps } from '@/lib/motion'
import { createFullscreenShader, resizeCanvasToContainer } from './webgl2-utils'

export interface GpuSmokeSimulationProps extends BaseEffectProps {
  className?: string
}

const SMOKE_FRAG_GLSL = `#version 300 es
precision mediump float;
in vec2 v_uv;
out vec4 outColor;
uniform float u_time;
uniform vec2 u_pointer;
uniform float u_dark;
uniform float u_intensity;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p *= 2.04;
    a *= 0.5;
  }
  return v;
}

void main() {
  vec2 uv = v_uv;
  vec2 flow = vec2(u_time * 0.06, -u_time * 0.11);
  float ptrInfluence = exp(-length(uv - u_pointer) * 4.2) * 0.35 * u_intensity;
  float n1 = fbm(uv * 3.2 + flow + (u_pointer - 0.5) * 0.45);
  float n2 = fbm(uv * 5.6 - flow * 0.7 + n1 * 0.65);
  float density = clamp((n2 * 0.8 + ptrInfluence) * u_intensity, 0.0, 1.0);

  vec3 bg = mix(vec3(0.96, 0.965, 0.975), vec3(0.055, 0.06, 0.072), u_dark);
  vec3 mist = mix(vec3(0.78, 0.82, 0.89), vec3(0.24, 0.27, 0.34), u_dark);
  vec3 col = mix(bg, mist, smoothstep(0.28, 0.85, density) * 0.48);

  outColor = vec4(col, 1.0);
}`

/**
 * Effect 57 — GPU Smoke Simulation
 * Bounded WebGL2 FBM volumetric mist shader reacting gently to pointer vorticity.
 */
export function GpuSmokeSimulation({
  enabled = true,
  intensity = 0.8,
  qualityOverride,
  className = '',
}: GpuSmokeSimulationProps) {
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

    const shader = createFullscreenShader(canvas, SMOKE_FRAG_GLSL)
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
        const gx = (0.5 + Math.sin(t * 0.6) * 0.2) * size.width
        const gy = (0.5 + Math.cos(t * 0.4) * 0.15) * size.height
        const g = ctx2d.createRadialGradient(gx, gy, 10, gx, gy, size.width * 0.5)
        g.addColorStop(0, 'rgba(148,163,184,0.18)')
        g.addColorStop(1, 'transparent')
        ctx2d.fillStyle = g
        ctx2d.fillRect(0, 0, size.width, size.height)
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

  return (
    <div
      ref={rootRef}
      onPointerMove={quality !== 'static' ? onPointerMove : undefined}
      data-effect="gpu-smoke-simulation"
      data-effect-number="57"
      data-quality={quality}
      className={`relative overflow-hidden rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] ${className}`}
    >
      {quality === 'static' || contextLost ? (
        <div className="h-full min-h-[150px] w-full bg-[radial-gradient(ellipse_at_center,rgba(148,163,184,0.12),transparent_70%)]" />
      ) : (
        <canvas ref={canvasRef} aria-hidden="true" className="block h-full min-h-[150px] w-full" />
      )}
    </div>
  )
}
