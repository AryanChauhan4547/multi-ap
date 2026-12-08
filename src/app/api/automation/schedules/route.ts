import { randomBytes, randomUUID } from 'node:crypto'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/current-user'
import { hasPlatformAccess } from '@/lib/access-control'
import { isTrustedSameOrigin, isTrustedSameOriginRead } from '@/lib/http-security'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { getPrisma } from '@/lib/prisma'
import { assertSafePublicHttpsUrl } from '@/lib/url-safety'
import {
  executeAutomationTask,
  listAutomationTasks,
  nextScheduleIso,
  saveAutomationTasks,
  webhookLookupKey,
  type AutomationTaskRecord,
} from '@/lib/automation-engine'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const createSchema = z.object({
  action: z.literal('create'),
  kind: z.enum(['research_briefing', 'recurring_task', 'website_monitor', 'webhook_trigger']),
  title: z.string().trim().min(2).max(120),
  target: z.string().trim().min(2).max(500),
  cadence: z.enum(['manual', 'daily', 'weekly']).default('manual'),
  maxRetries: z.number().int().min(0).max(5).default(2),
  authorized: z.literal(true),
})

const mutateSchema = z.discriminatedUnion('action', [
  createSchema,
  z.object({
    action: z.enum(['pause', 'resume', 'cancel', 'run_now']),
    id: z.string().min(1).max(80),
  }),
  z.object({
    action: z.literal('edit'),
    id: z.string().min(1).max(80),
    title: z.string().trim().min(2).max(120),
    cadence: z.enum(['manual', 'daily', 'weekly']),
  }),
  z.object({
    action: z.literal('tick_due'),
  }),
])

export async function GET(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOriginRead(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  return NextResponse.json({ tasks: await listAutomationTasks(user.id) }, { headers: { 'cache-control': 'no-store' } })
}

export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!hasPlatformAccess(user)) return NextResponse.json({ error: 'Platform access required.' }, { status: 402 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })

  const body = await readBoundedJsonRequest(request, 8192)
  if (!body.ok) return NextResponse.json({ error: 'Invalid automation payload.' }, { status: 400 })
  const parsed = mutateSchema.safeParse(body.value)
  if (!parsed.success) return NextResponse.json({ error: 'Invalid automation schedule request.' }, { status: 400 })

  const tasks = await listAutomationTasks(user.id)
  if (parsed.data.action === 'create') {
    if (parsed.data.kind === 'website_monitor') {
      try {
        await assertSafePublicHttpsUrl(parsed.data.target)
      } catch (err) {
        return NextResponse.json({ error: err instanceof Error ? err.message : 'Website monitor requires a safe public HTTPS URL.' }, { status: 400 })
      }
    }
    const id = randomUUID()
    const webhookSecret = parsed.data.kind === 'webhook_trigger' ? randomBytes(24).toString('hex') : undefined
    const created: AutomationTaskRecord = {
      id,
      kind: parsed.data.kind,
      title: parsed.data.title,
      target: parsed.data.target,
      cadence: parsed.data.cadence,
      status: 'active',
      authorized: true,
      webhookSecret,
      nextRunAt: nextScheduleIso(parsed.data.cadence),
      failureCount: 0,
      maxRetries: parsed.data.maxRetries,
      runHistory: [],
      createdAt: new Date().toISOString(),
    }
    const next = [created, ...tasks]
    await saveAutomationTasks(user.id, next)
    if (webhookSecret) {
      await getPrisma().systemSetting.upsert({
        where: { key: webhookLookupKey(id) },
        create: { key: webhookLookupKey(id), value: { userId: user.id, secret: webhookSecret } as unknown as object },
        update: { value: { userId: user.id, secret: webhookSecret } as unknown as object },
      })
    }
    return NextResponse.json({ tasks: next, created })
  }

  if (parsed.data.action === 'tick_due') {
    const now = Date.now()
    const nextList: AutomationTaskRecord[] = []
    let ranCount = 0
    for (const task of tasks) {
      if (task.status === 'active' && task.authorized && task.nextRunAt && new Date(task.nextRunAt).getTime() <= now) {
        nextList.push(await executeAutomationTask(task))
        ranCount++
      } else {
        nextList.push(task)
      }
    }
    if (ranCount > 0) await saveAutomationTasks(user.id, nextList)
    return NextResponse.json({ tasks: nextList, ranCount })
  }

  const targetId = parsed.data.id
  const idx = tasks.findIndex((t) => t.id === targetId)
  if (idx < 0) return NextResponse.json({ error: 'Automation task not found.' }, { status: 404 })

  let updatedTask = tasks[idx]
  if (parsed.data.action === 'pause') updatedTask = { ...updatedTask, status: 'paused' }
  else if (parsed.data.action === 'resume') updatedTask = { ...updatedTask, status: 'active', nextRunAt: nextScheduleIso(updatedTask.cadence) }
  else if (parsed.data.action === 'cancel') updatedTask = { ...updatedTask, status: 'canceled', nextRunAt: undefined }
  else if (parsed.data.action === 'edit') updatedTask = { ...updatedTask, title: parsed.data.title, cadence: parsed.data.cadence, nextRunAt: nextScheduleIso(parsed.data.cadence) }
  else if (parsed.data.action === 'run_now') updatedTask = await executeAutomationTask(updatedTask)

  const next = [...tasks]
  next[idx] = updatedTask
  await saveAutomationTasks(user.id, next)
  return NextResponse.json({ tasks: next, task: updatedTask })
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  const id = new URL(request.url).searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'Task ID required.' }, { status: 400 })
  const tasks = await listAutomationTasks(user.id)
  const next = tasks.filter((t) => t.id !== id)
  await saveAutomationTasks(user.id, next)
  await getPrisma().systemSetting.deleteMany({ where: { key: webhookLookupKey(id) } })
  return NextResponse.json({ tasks: next })
}
