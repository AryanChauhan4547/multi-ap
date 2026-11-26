import 'server-only'
import { spawn } from 'node:child_process'
import { access, mkdtemp, readFile, rm } from 'node:fs/promises'
import { constants } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { AudioProvider } from './types'

const python = join(process.cwd(), '.local/z-image-venv/bin/python')
const worker = join(process.cwd(), 'scripts/generate-local-music.py')
let generating = false

export async function isLocalMusicReady() {
  try {
    await Promise.all([
      access(python, constants.X_OK),
      access(worker, constants.R_OK),
      access(join(process.cwd(), '.local/media/musicgen-ready'), constants.R_OK),
    ])
    return true
  } catch {
    return false
  }
}

export const localMusicProvider: AudioProvider = {
  key: 'local-musicgen',
  name: 'Local MusicGen',
  async generateAudio(request, signal) {
    if (generating) throw new Error('MusicGen is busy. Try again after the current generation finishes.')
    const seconds = request.duration ?? 5
    if (seconds < 5 || seconds > 30 || (request.format && request.format !== 'wav') || request.vocals || request.lyrics) {
      throw new Error('Local MusicGen supports instrumental WAV clips from 5 to 30 seconds.')
    }
    generating = true
    let directory: string | undefined
    try {
      directory = await mkdtemp(join(tmpdir(), 'omniai-music-'))
      const file = join(directory, 'clip.wav')
      const prompt = [request.prompt, request.genre, request.mood, 'instrumental, no vocals'].filter(Boolean).join(', ')
      await new Promise<void>((resolve, reject) => {
        const process = spawn(python, [worker, file, String(seconds)], {
          stdio: ['pipe', 'ignore', 'ignore'],
          signal: AbortSignal.any([signal, AbortSignal.timeout(10 * 60_000)]),
        })
        process.stdin.on('error', () => undefined)
        process.on('error', reject)
        process.on('close', code => code === 0 ? resolve() : reject(new Error('Local MusicGen could not generate this clip.')))
        process.stdin.end(prompt)
      })
      const bytes = await readFile(file)
      if (bytes.length <= 44 || bytes.toString('ascii', 8, 12) !== 'WAVE') throw new Error('MusicGen returned no playable WAV.')
      const sampleRate = bytes.readUInt32LE(24)
      return {
        urls: [`data:audio/wav;base64,${bytes.toString('base64')}`],
        metadata: { duration: (bytes.length - 44) / (sampleRate * 2), format: 'wav', size: String(bytes.length), sampleRate, bitrate: sampleRate * 16 },
      }
    } finally {
      try {
        if (directory) await rm(directory, { recursive: true, force: true })
      } finally {
        generating = false
      }
    }
  },
}
