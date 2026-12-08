import { execFile } from 'node:child_process'
import { constants } from 'node:fs'
import { access } from 'node:fs/promises'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { getProjectRoot } from './project-root.ts'

const execFileAsync = promisify(execFile)

export async function findFfmpegPath(): Promise<string | null> {
  const root = getProjectRoot()
  const candidates = [
    join(root, '.local/media/wan-venv/bin/ffmpeg'),
    '/opt/homebrew/bin/ffmpeg',
    '/usr/local/bin/ffmpeg',
    '/usr/bin/ffmpeg',
  ]
  for (const bin of candidates) {
    try {
      await access(bin, constants.X_OK)
      return bin
    } catch {
      // continue checking next path
    }
  }
  return null
}

export async function runFfmpeg(args: string[], timeoutMs = 45_000): Promise<{ stdout: string; stderr: string }> {
  const ffmpeg = await findFfmpegPath()
  if (!ffmpeg) {
    throw new Error('FFmpeg binary is not available on this host.')
  }
  return execFileAsync(ffmpeg, ['-hide_banner', '-loglevel', 'error', ...args], {
    timeout: timeoutMs,
    maxBuffer: 4 * 1024 * 1024,
  })
}
