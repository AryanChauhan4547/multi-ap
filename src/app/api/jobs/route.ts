import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOrigin, isTrustedSameOriginRead } from '@/lib/http-security'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { getPrisma } from '@/lib/prisma'
import { createBackgroundJob, listUserJobs, updateBackgroundJob } from '@/lib/job-queue'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const actionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('cancel'), jobId: z.string().uuid() }),
  z.object({ action: z.literal('retry'), jobId: z.string().uuid() }),
  z.object({ action: z.literal('enqueue'), kind: z.enum(['image', 'video', 'animation', 'audio', 'research', 'indexing', 'workflow']), title: z.string().trim().min(1).max(140) }),
])

export async function GET(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOriginRead(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  const jobs = await listUserJobs(getPrisma(), user.id)
  return NextResponse.json({ jobs }, { headers: { 'cache-control': 'no-store' } })
}

export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })

  const body = await readBoundedJsonRequest(request, 4096)
  if (!body.ok) return NextResponse.json({ error: 'Invalid job payload.' }, { status: 400 })
  const parsed = actionSchema.safeParse(body.value)
  if (!parsed.success) return NextResponse.json({ error: 'Invalid job action.' }, { status: 400 })

  const db = getPrisma()
  if (parsed.data.action === 'enqueue') {
    const job = await createBackgroundJob(db, user.id, parsed.data.kind, parsed.data.title)
    return NextResponse.json({ job })
  }
  if (parsed.data.action === 'cancel') {
    const job = await updateBackgroundJob(db, user.id, parsed.data.jobId, { status: 'canceled' })
    if (!job) return NextResponse.json({ error: 'Job not found.' }, { status: 404 })
    return NextResponse.json({ job })
  }
  const retryId = parsed.data.jobId
  const existing = (await listUserJobs(db, user.id)).find((j) => j.id === retryId)
  if (!existing) return NextResponse.json({ error: 'Job not found.' }, { status: 404 })
  const job = await updateBackgroundJob(db, user.id, retryId, {
    status: 'queued',
    progress: 0,
    attempts: existing.attempts + 1,
    error: undefined,
  })
  return NextResponse.json({ job })
}
