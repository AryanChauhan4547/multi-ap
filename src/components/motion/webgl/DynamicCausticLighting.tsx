'use client'

import { useEffect, useRef, useState } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { useElementVisibility } from '@/components/motion/useElementVisibility'
import type { BaseEffectProps } from '@/lib/motion'
import { createFullscreenShader, resizeCanvasToContainer } from './webgl2-utils'

export interface DynamicCausticLightingProps extends BaseEffectProps {
  className?: string
}

const CAUSTIC_FRAG_GLSL = `#version 300 es
precision mediump float;
in vec2 v_uv;
out vec4 outColor;
uniform float u_time;
uniform float u_dark;
uniform float u_intensity;

float causticLayer(vec2 p, float t) {
  vec2 i = p;
  float c = 1.0;
  float inten = 0.005;
  for (int n = 0; n < 4; n++) {
    float tn = t * (1.0 - (3.5 / float(n + 1)));
    i = p + vec2(cos(tn - i.x) + sin(tn + i.y), sin(tn - i.y) + cos(tn + i.x));
    c += 1.0 / length(vec2(p.x / max(0.05, sin(i.x + tn) / inten), p.y / max(0.05, cos(i.y + tn) / inten)));
  }
  c /= 4.0;
  c = 1.17 - pow(c, 1.4);
  return pow(abs(c), 7.0);
}

void main() {
  vec2 p = v_uv * 3.14159 - 1.5;
  float val = clamp(causticLayer(p, u_time * 0.45), 0.0, 1.0) * u_intensity;
  vec3 bg = mix(vec3(0.955, 0.962, 0.975), vec3(0.06, 0.065, 0.08), u_dark);
  vec3 lightCol = mix(vec3(0.18, 0.48, 0.85), vec3(0.32, 0.65, 0.95), u_dark);
  vec3 col = mix(bg, lightCol, val * 0.35);
  outColor = vec4(col, 1.0);
}`

/**
 * Effect 56 — Dynamic Caustic Lighting
 * Procedural WebGL2 optical caustic patterns shimmering across neutral surfaces.
 */
export function DynamicCausticLighting({
  enabled = true,
  intensity = 0.85,
  qualityOverride,
  className = '',
}: DynamicCausticLightingProps) {
  const { effectiveQuality, isPageVisible, registerActiveEffect } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality

  const rootRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const isVisible = useElementVisibility(rootRef)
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

    const shader = createFullscreenShader(canvas, CAUSTIC_FRAG_GLSL)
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
      const uDark = gl.getUniformLocation(program, 'u_dark')
      const uIntensity = gl.getUniformLocation(program, 'u_intensity')

      const frame = (now: number) => {
        gl.viewport(0, 0, canvas.width, canvas.height)
        gl.useProgram(program)
        gl.bindVertexArray(vao)
        gl.uniform1f(uTime, (now - start) * 0.001)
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
        for (let i = 0; i < 4; i++) {
          const cx = size.width * (0.25 + i * 0.18 + Math.sin(t + i) * 0.05)
          const cy = size.height * (0.5 + Math.cos(t * 0.8 + i) * 0.14)
          const grad = ctx2d.createRadialGradient(cx, cy, 4, cx, cy, 70)
          grad.addColorStop(0, 'rgba(59,130,246,0.18)')
          grad.addColorStop(1, 'transparent')
          ctx2d.fillStyle = grad
          ctx2d.fillRect(0, 0, size.width, size.height)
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

  return (
    <div
      ref={rootRef}
      data-effect="dynamic-caustic-lighting"
      data-effect-number="56"
      data-quality={quality}
      className={`relative overflow-hidden rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] ${className}`}
    >
      {quality === 'static' || contextLost ? (
        <div className="h-full min-h-[150px] w-full bg-[radial-gradient(circle_at_60%_40%,rgba(59,130,246,0.14),transparent_65%)]" />
      ) : (
        <canvas ref={canvasRef} aria-hidden="true" className="block h-full min-h-[150px] w-full" />
      )}
    </div>
  )
}
