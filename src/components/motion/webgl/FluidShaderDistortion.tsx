'use client'

import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { useElementVisibility } from '@/components/motion/useElementVisibility'
import type { BaseEffectProps } from '@/lib/motion'
import { createFullscreenShader, resizeCanvasToContainer } from './webgl2-utils'

export interface FluidShaderDistortionProps extends BaseEffectProps {
  className?: string
  accentHex?: [number, number, number]
}

const FLUID_FRAG_GLSL = `#version 300 es
precision mediump float;
in vec2 v_uv;
out vec4 outColor;
uniform float u_time;
uniform vec2 u_pointer;
uniform vec2 u_res;
uniform float u_dark;
uniform float u_intensity;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.52;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = rot * p * 2.04 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return v;
}

void main() {
  vec2 aspect = vec2(u_res.x / max(1.0, u_res.y), 1.0);
  vec2 p = (v_uv - 0.5) * aspect;
  vec2 m = (u_pointer - 0.5) * aspect;
  float dist = length(p - m);

  // Domain-warped fluid advection + pointer-driven vortex swirl
  float t = u_time * 0.55;
  vec2 swirlDir = vec2(-(p.y - m.y), p.x - m.x);
  float vortex = exp(-dist * 2.8) * 0.65 * u_intensity;
  vec2 q = p * 2.3 + swirlDir * vortex;

  vec2 warp1 = vec2(fbm(q + vec2(t, -t * 0.7)), fbm(q + vec2(-t * 0.8, t * 1.1)));
  vec2 warp2 = vec2(fbm(q + 2.2 * warp1 + vec2(1.7, 4.2) + t * 0.45), fbm(q + 2.2 * warp1 + vec2(6.3, 2.8) - t * 0.35));
  float f = fbm(q + 1.8 * warp2);

  // Flowing iridescent contour ribbons & caustic crests
  float ripple = sin(dist * 18.0 - u_time * 3.4) * exp(-dist * 3.2) * 0.35 * u_intensity;
  float ribbons = smoothstep(0.18, 0.88, sin((f * 9.5 + ripple * 4.0) * 1.15) * 0.5 + 0.5);
  float crest = pow(smoothstep(0.45, 0.96, f + ripple * 0.5), 2.4);
  float contour = 1.0 - smoothstep(0.0, 0.085, abs(fract(f * 5.5 + u_time * 0.12) - 0.5));

  vec3 baseDark = vec3(0.04, 0.06, 0.11);
  vec3 baseLight = vec3(0.92, 0.95, 0.99);
  vec3 base = mix(baseLight, baseDark, u_dark);

  vec3 cobalt = mix(vec3(0.16, 0.42, 0.92), vec3(0.14, 0.48, 0.98), u_dark);
  vec3 cyan = mix(vec3(0.05, 0.68, 0.78), vec3(0.08, 0.82, 0.88), u_dark);
  vec3 violet = mix(vec3(0.48, 0.32, 0.92), vec3(0.56, 0.36, 0.98), u_dark);

  vec3 col = mix(base, cobalt, (0.36 + 0.42 * ribbons) * u_intensity);
  col = mix(col, cyan, smoothstep(0.32, 0.82, warp2.x) * 0.48 * u_intensity);
  col = mix(col, violet, smoothstep(0.42, 0.88, warp2.y) * 0.36 * u_intensity);
  col += mix(vec3(0.2, 0.55, 1.0), vec3(0.55, 0.92, 1.0), u_dark) * (crest * 0.55 + contour * 0.22);
  col += exp(-dist * 3.6) * 0.32 * u_intensity * cyan;

  outColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`

/**
 * Effect 52 — Fluid Shader Distortion
 * Real WebGL2 GLSL fragment shader creating pointer-reactive fluid advection with Canvas 2D fallback.
 */
export function FluidShaderDistortion({
  enabled = true,
  intensity = 0.85,
  qualityOverride,
  className = '',
}: FluidShaderDistortionProps) {
  const { effectiveQuality, isPageVisible, registerActiveEffect } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality

  const rootRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const isVisible = useElementVisibility(rootRef)
  const pointerRef = useRef({ x: 0.5, y: 0.5, tx: 0.5, ty: 0.5, hovering: false })
  const [contextLost, setContextLost] = useState(false)

  useEffect(() => {
    if (quality === 'static' || !isVisible || !isPageVisible || contextLost) return
    const canvas = canvasRef.current
    const root = rootRef.current
    if (!canvas || !root) return

    const unregister = registerActiveEffect()
    const maxDpr = quality === 'full' ? 1.15 : 0.75
    let size = resizeCanvasToContainer(canvas, root, maxDpr)
    let resizeRaf = 0
    const ro = new ResizeObserver(() => {
      if (resizeRaf) cancelAnimationFrame(resizeRaf)
      resizeRaf = requestAnimationFrame(() => {
        size = resizeCanvasToContainer(canvas, root, maxDpr)
      })
    })
    ro.observe(root)

    const shader = createFullscreenShader(canvas, FLUID_FRAG_GLSL, quality)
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
        const t = (now - start) * 0.001
        if (!pointerRef.current.hovering) {
          pointerRef.current.tx = 0.5 + Math.sin(t * 0.7) * 0.24
          pointerRef.current.ty = 0.5 + Math.sin(t * 1.15) * 0.18
        }
        pointerRef.current.x += (pointerRef.current.tx - pointerRef.current.x) * 0.12
        pointerRef.current.y += (pointerRef.current.ty - pointerRef.current.y) * 0.12
        gl.viewport(0, 0, canvas.width, canvas.height)
        gl.useProgram(program)
        gl.bindVertexArray(vao)
        gl.uniform1f(uTime, t)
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
        if (!pointerRef.current.hovering) {
          pointerRef.current.tx = 0.5 + Math.sin(t * 0.7) * 0.24
          pointerRef.current.ty = 0.5 + Math.sin(t * 1.15) * 0.18
        }
        pointerRef.current.x += (pointerRef.current.tx - pointerRef.current.x) * 0.12
        pointerRef.current.y += (pointerRef.current.ty - pointerRef.current.y) * 0.12
        ctx2d.setTransform(size.dpr, 0, 0, size.dpr, 0, 0)
        ctx2d.clearRect(0, 0, size.width, size.height)
        const gx = pointerRef.current.x * size.width
        const gy = pointerRef.current.y * size.height
        const grad = ctx2d.createRadialGradient(gx, gy, 10, gx, gy, Math.max(size.width, size.height) * 0.65)
        grad.addColorStop(0, 'rgba(56,189,248,0.45)')
        grad.addColorStop(0.5 + Math.sin(t) * 0.08, 'rgba(99,102,241,0.32)')
        grad.addColorStop(1, 'transparent')
        ctx2d.fillStyle = grad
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
  }, [contextLost, intensity, isPageVisible, isVisible, quality, registerActiveEffect])

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (quality === 'static' || !rootRef.current) return
    const rect = rootRef.current.getBoundingClientRect()
    pointerRef.current.hovering = true
    pointerRef.current.tx = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)))
    pointerRef.current.ty = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)))
  }

  return (
    <div
      ref={rootRef}
      onPointerMove={quality !== 'static' ? onPointerMove : undefined}
      onPointerLeave={() => {
        pointerRef.current.hovering = false
      }}
      data-effect="fluid-shader-distortion"
      data-effect-number="52"
      data-quality={quality}
      className={`relative overflow-hidden rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] ${className}`}
    >
      {quality === 'static' || contextLost ? (
        <div className="h-full min-h-[180px] w-full bg-[radial-gradient(circle_at_30%_30%,rgba(59,130,246,0.14),transparent_60%)]" />
      ) : (
        <canvas ref={canvasRef} aria-hidden="true" className="block h-full min-h-[180px] w-full" />
      )}
    </div>
  )
}
