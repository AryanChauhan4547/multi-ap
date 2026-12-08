import { execFile } from 'node:child_process'
import { access, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { constants } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/current-user'
import { hasPlatformAccess } from '@/lib/access-control'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { consumeRateLimit } from '@/lib/rate-limit'
import { findFfmpegPath, runFfmpeg } from '@/lib/ffmpeg'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const execFileAsync = promisify(execFile)

const ALLOWED_VOICES = ['Samantha', 'Lekha', 'Aman', 'Tara', 'Rishi', 'Daniel', 'Alex', 'Karen', 'Moira', 'Tessa'] as const

const audioToolSchema = z.discriminatedUnion('mode', [
  z.object({
    mode: z.literal('tts'),
    text: z.string().trim().min(1).max(3000),
    voice: z.enum(ALLOWED_VOICES).default('Samantha'),
    rate: z.number().int().min(100).max(300).default(175),
  }),
  z.object({
    mode: z.literal('denoise'),
    audioDataUrl: z.string().min(30).max(12_000_000),
  }),
])

export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!hasPlatformAccess(user)) return NextResponse.json({ error: 'An active subscription or trial is required.' }, { status: 402 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })

  const rl = (await consumeRateLimit('audio-tools', user.id, 30, 3600)) as { status: string } | boolean
  if ((typeof rl === 'boolean' ? !rl : rl.status !== 'ok')) {
    const limited = (typeof rl === 'boolean' ? !rl : rl.status === 'limited')
    return NextResponse.json({ error: limited ? 'Audio tool rate limit reached.' : 'Rate limiting unavailable.' }, { status: limited ? 429 : 503 })
  }

  const body = await readBoundedJsonRequest(request, 14_000_000)
  if (!body.ok) return NextResponse.json({ error: 'Invalid audio request.' }, { status: 400 })
  const parsed = audioToolSchema.safeParse(body.value)
  if (!parsed.success) return NextResponse.json({ error: 'Invalid TTS/audio parameters.' }, { status: 400 })

  if (!(await findFfmpegPath())) {
    return NextResponse.json({ error: 'FFmpeg binary is required for audio encoding.' }, { status: 503 })
  }

  let dir: string | undefined
  try {
    dir = await mkdtemp(join(tmpdir(), 'omniai-audio-'))
    if (parsed.data.mode === 'tts') {
      try {
        await access('/usr/bin/say', constants.X_OK)
      } catch {
        return NextResponse.json({ error: 'Local macOS Speech Synthesizer (/usr/bin/say) is unavailable on this host.' }, { status: 503 })
      }
      const aiffPath = join(dir, 'speech.aiff')
      const wavPath = join(dir, 'speech.wav')
      await execFileAsync('/usr/bin/say', [
        '-v', parsed.data.voice,
        '-r', String(parsed.data.rate),
        '-o', aiffPath,
        '--',
        parsed.data.text,
      ], { timeout: 30_000 })
      await runFfmpeg(['-y', '-i', aiffPath, '-ar', '24000', '-ac', '1', wavPath])
      const bytes = await readFile(wavPath)
      const sampleRate = bytes.readUInt32LE(24) || 24000
      return NextResponse.json({
        url: `data:audio/wav;base64,${bytes.toString('base64')}`,
        voice: parsed.data.voice,
        format: 'wav',
        size: bytes.length,
        durationSeconds: Number(((bytes.length - 44) / (sampleRate * 2)).toFixed(2)),
      })
    }

    // denoise + highpass/lowpass speech clarity filter via FFmpeg
    const match = /^data:audio\/(wav|x-wav|mpeg|mp3|flac);base64,([A-Za-z0-9+/=]+)$/i.exec(parsed.data.audioDataUrl.trim())
    if (!match) return NextResponse.json({ error: 'Valid WAV/MP3/FLAC data URL required.' }, { status: 400 })
    const inPath = join(dir, `in.${match[1] === 'mpeg' ? 'mp3' : match[1]}`)
    const outPath = join(dir, 'clean.wav')
    await writeFile(inPath, Buffer.from(match[2], 'base64'))
    await runFfmpeg(['-y', '-i', inPath, '-af', 'highpass=f=80,lowpass=f=7500,afftdn=nf=-25', outPath])
    const bytes = await readFile(outPath)
    return NextResponse.json({
      url: `data:audio/wav;base64,${bytes.toString('base64')}`,
      format: 'wav',
      size: bytes.length,
    })
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Audio processing failed.' }, { status: 422 })
  } finally {
    if (dir) await rm(dir, { recursive: true, force: true }).catch(() => {})
  }
}
