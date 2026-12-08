import 'server-only'
import { spawn } from 'node:child_process'
import { mkdtemp, readFile, rm, open, access } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { createImageStepTracker } from '../image-progress'
import { getProjectRoot } from '../project-root'
import type { ImageProviderAdapter, ImageGenerationInput } from '../image-providers'

const root = path.join(getProjectRoot(), '.local')
export async function isLocalImageReady() {
  try { await access(path.join(root, 'z-image-ready')); return true } catch { return false }
}

export class LocalZImageAdapter implements ImageProviderAdapter {
  readonly providerKey = 'local-z-image' as const
  async generateImage(input: ImageGenerationInput, signal?: AbortSignal) {
    if (!await isLocalImageReady()) throw new Error('Local image setup has not passed verification yet.')
    if (input.modelId !== 'z-image-turbo-q4') throw new Error('Unsupported local image model.')
    if ((input.n ?? 1) !== 1) throw new Error('Local generation supports one image per request.')
    const size = input.size ?? '512x512'
    if (!['256x256', '512x512', '1024x1024', '1792x1024', '1024x1792'].includes(size)) throw new Error('Unsupported image size.')
    let lock
    try { lock = await open(path.join(root, 'z-image.lock'), 'wx') } catch { throw new Error('The local image server is busy. Try again after the current image finishes.') }
    let directory: string | undefined
    try {
      directory = await mkdtemp(path.join(tmpdir(), 'omni-image-'))
      const output = path.join(directory, 'image.png')
      const [width, height] = size.split('x')
      const styledPrompt = `${input.prompt}\nVisual treatment: ${input.style === 'natural' ? 'natural colors, subtle lighting, realistic textures, restrained contrast' : 'vivid colors, rich contrast, dramatic lighting, striking visual detail'}.`
      input.onProgress?.({ progress: 0.01, message: 'Loading local model and encoding prompt…' })
      const trackSteps = createImageStepTracker(input.quality === 'hd' ? 9 : 4, input.onProgress)
      await new Promise<void>((resolve, reject) => {
        let stderrTail = ''
        const child = spawn(path.join(root, 'z-image-venv/bin/mflux-generate-z-image-turbo'), [
          '--model', 'mflux-community/z-image-turbo-mflux-q4', '--base-model', 'z-image-turbo',
          '--low-ram', '--width', width, '--height', height, '--steps', input.quality === 'hd' ? '9' : '4',
          '--seed', String(input.seed ?? Math.floor(Math.random() * 2147483647)), '--prompt', styledPrompt, '--output', output,
        ], { env: { PATH: process.env.PATH, HOME: process.env.HOME, NODE_ENV: process.env.NODE_ENV, HF_HUB_OFFLINE: '1' }, stdio: ['ignore', 'ignore', 'pipe'], signal, timeout: 1800000 })
        child.stderr?.setEncoding('utf8')
        child.stderr?.on('data', (chunk: string) => {
          stderrTail = (stderrTail + chunk).slice(-800)
          trackSteps(chunk)
        })
        child.on('error', reject)
        child.on('close', (code) => {
          if (code === 0) return resolve()
          const detail = stderrTail.trim().split('\n').pop()?.trim()
          reject(new Error(detail ? `Local image generation failed: ${detail}` : 'Local image generation failed or timed out.'))
        })
      })
      input.onProgress?.({ progress: 0.99, message: 'Image generated; reading output…' })
      const bytes = await readFile(output)
      return { urls: [`data:image/png;base64,${bytes.toString('base64')}`] }
    } finally {
      await lock.close()
      await rm(path.join(root, 'z-image.lock'), { force: true })
      if (directory) await rm(directory, { recursive: true, force: true })
    }
  }
}
