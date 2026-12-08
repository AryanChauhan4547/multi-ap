import { randomUUID } from 'node:crypto'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { getPrisma } from '@/lib/prisma'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const stepSchema = z.object({
  id: z.string().min(1).max(64),
  title: z.string().trim().min(1).max(100),
  requiresApproval: z.boolean().optional(),
  promptTemplate: z.string().trim().min(1).max(4000),
  nodeType: z.enum(['prompt', 'condition', 'approval', 'dataset']).optional(),
  modelId: z.string().max(128).optional(),
  conditionExpr: z.string().max(500).optional(),
  retryCount: z.number().int().min(0).max(3).optional(),
  x: z.number().finite().optional(),
  y: z.number().finite().optional(),
})

const createSchema = z.object({
  name: z.string().trim().min(1).max(120),
  steps: z.array(stepSchema).min(1).max(6),
}).strict()

function keyFor(userId: string) {
  return `workflows:user:${userId}`
}

export async function GET() {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  const row = await getPrisma().systemSetting.findUnique({ where: { key: keyFor(user.id) }, select: { value: true } })
  const workflows = Array.isArray(row?.value) ? row.value : []
  return NextResponse.json({ workflows })
}

export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })

  const body = await readBoundedJsonRequest(request, 32_000)
  if (!body.ok) return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
  const parsed = createSchema.safeParse(body.value)
  if (!parsed.success) return NextResponse.json({ error: 'Provide a workflow name and 1–6 steps.' }, { status: 400 })

  const key = keyFor(user.id)
  const created = { id: randomUUID(), name: parsed.data.name, steps: parsed.data.steps, createdAt: new Date().toISOString() }
  const workflows = await getPrisma().$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))::text`
    const row = await tx.systemSetting.findUnique({ where: { key }, select: { value: true } })
    const list = Array.isArray(row?.value) ? row.value : []
    if (list.length >= 30) return null
    const updated = [created, ...list]
    await tx.systemSetting.upsert({
      where: { key },
      create: { key, value: updated },
      update: { value: updated },
    })
    return updated
  })
  if (!workflows) return NextResponse.json({ error: 'You have reached the 30 saved workflow limit.' }, { status: 409 })
  return NextResponse.json({ workflows, created })
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })

  const id = new URL(request.url).searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'Workflow ID required.' }, { status: 400 })

  const key = keyFor(user.id)
  const workflows = await getPrisma().$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))::text`
    const row = await tx.systemSetting.findUnique({ where: { key }, select: { value: true } })
    const list = Array.isArray(row?.value) ? row.value : []
    const updated = list.filter((workflow) =>
      !(workflow && typeof workflow === 'object' && 'id' in workflow && workflow.id === id),
    )
    if (updated.length !== list.length) {
      await tx.systemSetting.update({ where: { key }, data: { value: updated } })
    }
    return updated
  })
  return NextResponse.json({ workflows })
}
