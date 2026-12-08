import { timingSafeEqual } from 'node:crypto'
import { NextResponse } from 'next/server'
import {
  retryFailedJobs,
  runContinuousIngestionCycle,
  runDailyRefreshJob,
  syncMonitoredCreator,
} from '@/lib/image-engine/ingestion-worker'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function verifyCronSecret(request: Request): boolean {
  const expected = process.env.CRON_SECRET?.trim()
  if (!expected) return false
  const authHeader = request.headers.get('authorization') ?? ''
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : ''
  const a = Buffer.from(token)
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}

export async function GET(request: Request) {
  if (!verifyCronSecret(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { searchParams } = new URL(request.url)
  const mode = (searchParams.get('mode') ?? 'daily').toLowerCase()

  try {
    if (mode === 'continuous') {
      const ingest = await runContinuousIngestionCycle()
      const retries = await retryFailedJobs()
      return NextResponse.json({ ok: true, mode, ingest, retries })
    }
    if (mode === 'creators') {
      const slug = searchParams.get('slug')?.trim()
      if (!slug) {
        return NextResponse.json({ error: 'slug query parameter is required for creators mode.' }, { status: 400 })
      }
      const creator = await syncMonitoredCreator(slug)
      return NextResponse.json({ ok: true, mode, creator })
    }

    const daily = await runDailyRefreshJob()
    return NextResponse.json({ ok: true, mode: 'daily', daily })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Cron image refresh failed.'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
