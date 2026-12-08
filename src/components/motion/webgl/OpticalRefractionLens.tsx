'use client'

import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { useElementVisibility } from '@/components/motion/useElementVisibility'
import type { BaseEffectProps } from '@/lib/motion'
import { createFullscreenShader, resizeCanvasToContainer } from './webgl2-utils'

export interface OpticalRefractionLensProps extends BaseEffectProps {
  className?: string
}

const LENS_FRAG_GLSL = `#version 300 es
precision mediump float;
in vec2 v_uv;
out vec4 outColor;
uniform float u_time;
uniform vec2 u_pointer;
uniform vec2 u_res;
uniform float u_dark;
uniform float u_intensity;

float gridPattern(vec2 p) {
  vec2 scaled = p * 5.2;
  vec2 g = abs(fract(scaled - 0.5) - 0.5) / max(vec2(0.001), fwidth(scaled));
  float line = min(g.x, g.y);
  float lines = 1.0 - min(line, 1.0);
  vec2 cell = fract(scaled) - 0.5;
  float dots = 1.0 - smoothstep(0.04, 0.085, length(cell));
  return clamp(lines * 0.65 + dots * 0.85, 0.0, 1.0);
}

void main() {
  vec2 aspect = vec2(u_res.x / max(1.0, u_res.y), 1.0);
  vec2 p = (v_uv - 0.5) * aspect;
  vec2 m = (u_pointer - 0.5) * aspect;
  float r = 0.34;
  float d = length(p - m);

  vec2 refractedR = p;
  vec2 refractedG = p;
  vec2 refractedB = p;
  float rim = 0.0;
  float glow = exp(-d * 3.1) * 0.28 * u_intensity;
  float specular = 0.0;

  if (d < r) {
    float normD = d / r;
    float k = 1.0 - normD * normD;
    vec2 offset = (p - m) * k * 0.42 * u_intensity;
    refractedR = p - offset * 1.12;
    refractedG = p - offset * 1.0;
    refractedB = p - offset * 0.88;
    rim = smoothstep(r - 0.05, r, d) * 0.72 + smoothstep(r - 0.015, r, d) * 0.45;
    vec2 specCenter = m + vec2(-0.11, 0.11);
    specular = exp(-length(p - specCenter) * 14.0) * 0.48;
  }

  float gR = gridPattern(refractedR);
  float gG = gridPattern(refractedG);
  float gB = gridPattern(refractedB);

  vec3 bg = mix(vec3(0.955, 0.968, 0.992), vec3(0.055, 0.068, 0.105), u_dark);
  vec3 gridCol = mix(vec3(0.28, 0.46, 0.85), vec3(0.32, 0.56, 0.95), u_dark);
  vec3 col = bg;
  col.r = mix(bg.r, gridCol.r + 0.12, gR * 0.52);
  col.g = mix(bg.g, gridCol.g + 0.06, gG * 0.52);
  col.b = mix(bg.b, gridCol.b + 0.14, gB * 0.58);

  vec3 prism = vec3(
    0.35 + 0.45 * sin(u_time * 1.4 + d * 12.0),
    0.58 + 0.35 * sin(u_time * 1.4 + d * 12.0 + 2.09),
    0.92 + 0.08 * sin(u_time * 1.4 + d * 12.0 + 4.18)
  );
  col += prism * (rim * 0.52 + glow * 0.75);
  col += vec3(specular * 0.85, specular * 0.92, specular);

  outColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`

/**
 * Effect 55 — Optical Refraction Lens
 * Snell-law spherical lens shader with subtle RGB chromatic dispersion under pointer.
 */
export function OpticalRefractionLens({
  enabled = true,
  intensity = 0.9,
  qualityOverride,
  className = '',
}: OpticalRefractionLensProps) {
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
    const scale = quality === 'full' ? 1.15 : 0.75
    let size = resizeCanvasToContainer(canvas, root, scale)
    let resizeRaf = 0
    const ro = new ResizeObserver(() => {
      if (resizeRaf) cancelAnimationFrame(resizeRaf)
      resizeRaf = requestAnimationFrame(() => {
        size = resizeCanvasToContainer(canvas, root, scale)
      })
    })
    ro.observe(root)

    const shader = createFullscreenShader(canvas, LENS_FRAG_GLSL, quality)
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
          pointerRef.current.tx = 0.5 + Math.sin(t * 0.65) * 0.24
          pointerRef.current.ty = 0.5 + Math.sin(t * 1.3) * 0.14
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
          pointerRef.current.tx = 0.5 + Math.sin(t * 0.65) * 0.24
          pointerRef.current.ty = 0.5 + Math.sin(t * 1.3) * 0.14
        }
        pointerRef.current.x += (pointerRef.current.tx - pointerRef.current.x) * 0.12
        pointerRef.current.y += (pointerRef.current.ty - pointerRef.current.y) * 0.12
        ctx2d.setTransform(size.dpr, 0, 0, size.dpr, 0, 0)
        ctx2d.clearRect(0, 0, size.width, size.height)
        const lx = pointerRef.current.x * size.width
        const ly = pointerRef.current.y * size.height
        const rad = Math.max(28, Math.min(size.height * 0.38, 56))
        const g = ctx2d.createRadialGradient(lx, ly, rad * 0.1, lx, ly, rad)
        g.addColorStop(0, 'rgba(59,130,246,0.28)')
        g.addColorStop(1, 'rgba(59,130,246,0)')
        ctx2d.beginPath()
        ctx2d.arc(lx, ly, rad, 0, Math.PI * 2)
        ctx2d.fillStyle = g
        ctx2d.fill()
        ctx2d.strokeStyle = 'rgba(99,102,241,0.55)'
        ctx2d.lineWidth = 1.5
        ctx2d.stroke()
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
    pointerRef.current.tx = Math.max(0.05, Math.min(0.95, (e.clientX - rect.left) / Math.max(1, rect.width)))
    pointerRef.current.ty = Math.max(0.05, Math.min(0.95, (e.clientY - rect.top) / Math.max(1, rect.height)))
  }

  return (
    <div
      ref={rootRef}
      onPointerMove={quality !== 'static' ? onPointerMove : undefined}
      onPointerLeave={() => {
        pointerRef.current.hovering = false
      }}
      data-effect="optical-refraction-lens"
      data-effect-number="55"
      data-quality={quality}
      className={`relative overflow-hidden rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] ${className}`}
    >
      {quality === 'static' || contextLost ? (
        <div className="flex h-full items-center justify-center text-xs text-[var(--ds-text-3)]">
          Optical Lens Surface
        </div>
      ) : (
        <canvas ref={canvasRef} aria-hidden="true" className="block h-full w-full" />
      )}
    </div>
  )
}
