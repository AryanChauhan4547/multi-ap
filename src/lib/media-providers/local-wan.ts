import 'server-only'
import { spawn } from 'node:child_process'
import { constants } from 'node:fs'
import { access, mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { LOCAL_MOTION_DEFAULT_SIZE, localMotionRenderSize, type LocalMotionSize } from '@/lib/local-motion-options'
import type { AnimationProvider } from './types'

const root = join(process.cwd(), '.local/media')
const bin = join(root, 'wan-venv/bin')
const python = join(bin, 'python')
const script = join(root, 'mlx-examples/video/wan2.1/txt2video.py')
let generating = false

export async function isLocalWanReady() {
  try {
    await Promise.all([access(python, constants.X_OK), access(join(bin, 'ffmpeg'), constants.X_OK), access(script, constants.R_OK), access(join(root, 'wan-ready'), constants.R_OK)])
    return true
  } catch {
    return false
  }
}

export async function generateWanClip(prompt: string, seed?: number, signal?: AbortSignal, size: LocalMotionSize = LOCAL_MOTION_DEFAULT_SIZE) {
  if (generating) throw new Error('Wan is already generating a clip. Try again when it finishes.')
  generating = true
  let directory: string | undefined
  try {
    directory = await mkdtemp(join(tmpdir(), 'omniai-wan-'))
    const output = join(directory, 'clip.mp4')
    const renderSize = localMotionRenderSize(size)
    const args = [script, '--size', renderSize, '--frames', '17', '--steps', '8', '--guidance', '1', '--quantize', '--no-cache', '--output', output]
    if (seed !== undefined) args.push('--seed', String(seed))
    args.push('--', prompt)
    const timeout = AbortSignal.timeout(20 * 60_000)
    await new Promise<void>((resolve, reject) => {
      const child = spawn(python, args, {
        cwd: root,
        env: { ...process.env, HF_HUB_OFFLINE: '1', PATH: bin + ':' + (process.env.PATH ?? '') },
        stdio: 'ignore',
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      })
      let failure: Error | undefined
      child.on('error', error => { failure = error })
      child.on('close', code => code === 0 && !failure ? resolve() : reject(new Error('Local Wan could not generate this clip.', { cause: failure })))
    })
    let exportFile = output
    if (renderSize !== size) {
      const [width, height] = size.split('x')
      exportFile = join(directory, 'export.mp4')
      const filter = `scale=${width}:${height}:force_original_aspect_ratio=decrease:force_divisible_by=2:flags=lanczos,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2,setsar=1`
      await new Promise<void>((resolve, reject) => {
        const child = spawn(join(bin, 'ffmpeg'), [
          '-nostdin', '-v', 'error', '-i', output, '-vf', filter,
          '-c:v', 'libx264', '-threads', '2', '-preset', 'veryfast',
          '-pix_fmt', 'yuv420p', '-movflags', '+faststart', exportFile,
        ], {
          stdio: 'ignore',
          signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
        })
        let failure: Error | undefined
        child.on('error', error => { failure = error })
        child.on('close', code => code === 0 && !failure ? resolve() : reject(new Error('Could not export the requested resolution.', { cause: failure })))
      })
    }
    const bytes = await readFile(exportFile)
    if (bytes.length < 1000 || bytes.toString('ascii', 4, 8) !== 'ftyp') throw new Error('Wan returned no playable MP4.')
    return { urls: ['data:video/mp4;base64,' + bytes.toString('base64')], metadata: { duration: 17 / 16, fps: 16, format: 'mp4', resolution: size.replace('x', ' × '), size: String(bytes.length) } }
  } finally {
    try {
      if (directory) await rm(directory, { recursive: true, force: true })
    } finally {
      generating = false
    }
  }
}

export const localWanAnimationProvider: AnimationProvider = {
  key: 'local-wan',
  name: 'Local Wan',
  generateAnimation(request, signal) {
    return generateWanClip(`${request.style ?? 'cinematic'} animation. ${request.prompt}`, request.seed, signal, request.localSize)
  },
}
