import { createHmac, timingSafeEqual } from 'node:crypto'
import { NextResponse } from 'next/server'
import { readBoundedRequestBody } from '@/lib/bounded-json-request'
import { getPrisma } from '@/lib/prisma'
import {
  executeAutomationTask,
  listAutomationTasks,
  saveAutomationTasks,
  webhookLookupKey,
} from '@/lib/automation-engine'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: Request, context: { params: Promise<{ taskId: string }> }) {
  const { taskId } = await context.params
  if (!/^[A-Za-z0-9_-]{8,80}$/.test(taskId)) {
    return NextResponse.json({ error: 'Invalid webhook task identifier.' }, { status: 400 })
  }

  const row = await getPrisma().systemSetting.findUnique({ where: { key: webhookLookupKey(taskId) }, select: { value: true } })
  const meta = (row?.value ?? null) as { userId?: string; secret?: string } | null
  if (!meta?.userId || !meta.secret) {
    return NextResponse.json({ error: 'Webhook trigger not found.' }, { status: 404 })
  }

  const body = await readBoundedRequestBody(request, 64_000)
  if (!body.ok) {
    return body.reason === 'too_large'
      ? NextResponse.json({ error: 'Webhook payload is too large.' }, { status: 413 })
      : NextResponse.json({ error: 'Unable to read webhook payload.' }, { status: 400 })
  }
  const sigHeader = request.headers.get('x-omni-webhook-signature') ?? ''
  const expected = createHmac('sha256', meta.secret).update(body.value).digest('hex')
  const a = Buffer.from(sigHeader.trim(), 'utf8')
  const b = Buffer.from(expected, 'utf8')
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return NextResponse.json({ error: 'Invalid webhook HMAC signature.' }, { status: 401 })
  }

  const tasks = await listAutomationTasks(meta.userId)
  const idx = tasks.findIndex((t) => t.id === taskId && t.status === 'active' && t.authorized)
  if (idx < 0) {
    return NextResponse.json({ error: 'Automation task is paused, canceled, or unavailable.' }, { status: 409 })
  }

  const executed = await executeAutomationTask(tasks[idx])
  const next = [...tasks]
  next[idx] = executed
  await saveAutomationTasks(meta.userId, next)
  return NextResponse.json({ ok: true, taskId, lastRunAt: executed.lastRunAt, summary: executed.runHistory[0]?.summary })
}
