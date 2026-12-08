import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'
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

const exportSchema = z.object({
  title: z.string().trim().min(1).max(80).default('OmniAI Motion'),
  preset: z.enum(['fade-slide', 'pulse-glow', 'orbit-spin']).default('pulse-glow'),
  format: z.enum(['gif', 'webp']).default('gif'),
  accentHex: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#38BDF8'),
  fps: z.number().int().min(6).max(24).default(12),
}).strict()

function buildSvgFrame(title: string, preset: string, accent: string, t: number): string {
  const safeTitle = title.replace(/[<>&"']/g, '')
  const angle = Math.round(t * 360)
  const scale = preset === 'pulse-glow' ? (0.88 + 0.16 * Math.sin(t * Math.PI * 2)).toFixed(3) : '1'
  const dx = preset === 'fade-slide' ? Math.round((t - 0.5) * 80) : 0
  const opacity = preset === 'fade-slide' ? (0.35 + 0.65 * Math.sin(t * Math.PI)).toFixed(2) : '1'
  const cx = 160 + dx
  const cy = 90
  const orbX = Math.round(160 + Math.cos(t * Math.PI * 2) * 52)
  const orbY = Math.round(90 + Math.sin(t * Math.PI * 2) * 28)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180" viewBox="0 0 320 180">
  <rect width="320" height="180" fill="#0F172A"/>
  <g transform="translate(${cx},${cy}) scale(${scale}) rotate(${preset === 'orbit-spin' ? angle : 0})" opacity="${opacity}">
    <circle cx="0" cy="0" r="34" fill="none" stroke="${accent}" stroke-width="4"/>
    <circle cx="0" cy="0" r="12" fill="${accent}"/>
  </g>
  ${preset === 'orbit-spin' ? `<circle cx="${orbX}" cy="${orbY}" r="6" fill="#F8FAFC"/>` : ''}
  <text x="160" y="156" text-anchor="middle" fill="#E2E8F0" font-family="sans-serif" font-size="14" font-weight="600">${safeTitle}</text>
</svg>`
}

export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!hasPlatformAccess(user)) return NextResponse.json({ error: 'An active subscription or trial is required.' }, { status: 402 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })

  const rl = (await consumeRateLimit('animation-export', user.id, 20, 3600)) as { status: string } | boolean
  if ((typeof rl === 'boolean' ? !rl : rl.status !== 'ok')) {
    const limited = (typeof rl === 'boolean' ? !rl : rl.status === 'limited')
    return NextResponse.json({ error: limited ? 'Animation export limit reached.' : 'Rate limiting unavailable.' }, { status: limited ? 429 : 503 })
  }

  const body = await readBoundedJsonRequest(request, 8000)
  if (!body.ok) return NextResponse.json({ error: 'Invalid animation payload.' }, { status: 400 })
  const parsed = exportSchema.safeParse(body.value)
  if (!parsed.success) return NextResponse.json({ error: 'Invalid animation export parameters.' }, { status: 400 })

  if (!(await findFfmpegPath())) {
    return NextResponse.json({ error: 'FFmpeg binary is required for GIF/WebP rendering.' }, { status: 503 })
  }

  let dir: string | undefined
  try {
    dir = await mkdtemp(join(tmpdir(), 'omniai-anim-'))
    const frameCount = parsed.data.fps
    for (let i = 0; i < frameCount; i++) {
      const svg = buildSvgFrame(parsed.data.title, parsed.data.preset, parsed.data.accentHex, i / frameCount)
      const png = await sharp(Buffer.from(svg)).png().toBuffer()
      await writeFile(join(dir, `frame_${String(i).padStart(3, '0')}.png`), png)
    }
    const ext = parsed.data.format
    const outPath = join(dir, `motion.${ext}`)
    await runFfmpeg([
      '-y', '-framerate', String(parsed.data.fps),
      '-i', join(dir, 'frame_%03d.png'),
      ...(ext === 'webp' ? ['-loop', '0', '-lossless', '0', '-q:v', '80'] : ['-loop', '0']),
      outPath,
    ])
    const bytes = await readFile(outPath)
    return NextResponse.json({
      url: `data:image/${ext};base64,${bytes.toString('base64')}`,
      format: ext,
      size: bytes.length,
      frames: frameCount,
    })
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Animation export failed.' }, { status: 422 })
  } finally {
    if (dir) await rm(dir, { recursive: true, force: true }).catch(() => {})
  }
}
