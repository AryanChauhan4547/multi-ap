'use client'

import { acquireGpuSlot, type GpuPoolQuality } from '@/lib/motion/gpu-pool'

let shaderInstanceCounter = 1

export interface FullscreenShaderProgram {
  gl: WebGL2RenderingContext
  program: WebGLProgram
  vao: WebGLVertexArrayObject
  buffer: WebGLBuffer
  dispose: () => void
}

export const FULLSCREEN_VERTEX_GLSL = `#version 300 es
in vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`

export function createFullscreenShader(
  canvas: HTMLCanvasElement,
  fragmentSource: string,
  quality: GpuPoolQuality = 'full',
): FullscreenShaderProgram | null {
  if (quality === 'static') return null

  let gl: WebGL2RenderingContext | null = null
  try {
    gl = canvas.getContext('webgl2', {
      alpha: true,
      antialias: false,
      powerPreference: 'default',
      preserveDrawingBuffer: false,
    })
  } catch {
    return null
  }
  if (!gl) return null

  const compile = (type: number, src: string): WebGLShader | null => {
    const shader = gl!.createShader(type)
    if (!shader) return null
    gl!.shaderSource(shader, src)
    gl!.compileShader(shader)
    if (!gl!.getShaderParameter(shader, gl!.COMPILE_STATUS)) {
      gl!.deleteShader(shader)
      return null
    }
    return shader
  }

  const vs = compile(gl.VERTEX_SHADER, FULLSCREEN_VERTEX_GLSL)
  const fs = compile(gl.FRAGMENT_SHADER, fragmentSource)
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs)
    if (fs) gl.deleteShader(fs)
    return null
  }

  const program = gl.createProgram()
  if (!program) {
    gl.deleteShader(vs)
    gl.deleteShader(fs)
    return null
  }
  gl.attachShader(program, vs)
  gl.attachShader(program, fs)
  gl.linkProgram(program)
  gl.deleteShader(vs)
  gl.deleteShader(fs)

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program)
    return null
  }

  const vao = gl.createVertexArray()
  const buffer = gl.createBuffer()
  if (!vao || !buffer) {
    if (vao) gl.deleteVertexArray(vao)
    if (buffer) gl.deleteBuffer(buffer)
    gl.deleteProgram(program)
    return null
  }

  gl.bindVertexArray(vao)
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
    gl.STATIC_DRAW,
  )
  const loc = gl.getAttribLocation(program, 'a_pos')
  gl.enableVertexAttribArray(loc)
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
  gl.bindVertexArray(null)

  let disposed = false
  let releaseGpuSlot: () => void = () => {}

  const dispose = () => {
    if (disposed) return
    disposed = true
    releaseGpuSlot()
    if (!gl) return
    gl.deleteBuffer(buffer)
    gl.deleteVertexArray(vao)
    gl.deleteProgram(program)
  }

  releaseGpuSlot = acquireGpuSlot(
    `webgl2-fullscreen-${shaderInstanceCounter++}`,
    quality,
    dispose,
  )

  return { gl, program, vao, buffer, dispose }
}

export function resizeCanvasToContainer(
  canvas: HTMLCanvasElement,
  container: HTMLElement,
  maxDpr = 1.5,
): { width: number; height: number; dpr: number } {
  const rect = container.getBoundingClientRect()
  const dpr = Math.min(maxDpr, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1)
  const cssW = Math.max(120, Math.round(rect.width))
  const cssH = Math.max(40, Math.round(rect.height))
  const pxW = Math.round(cssW * dpr)
  const pxH = Math.round(cssH * dpr)
  if (canvas.width !== pxW || canvas.height !== pxH) {
    canvas.width = pxW
    canvas.height = pxH
  }
  return { width: cssW, height: cssH, dpr }
}
