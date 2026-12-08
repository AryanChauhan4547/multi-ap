import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOrigin, isTrustedSameOriginRead } from '@/lib/http-security'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { getPrisma } from '@/lib/prisma'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export interface AgentPermissionPolicy {
  allowWebSearch: boolean
  allowBrowserAgent: boolean
  allowCodeSandbox: boolean
  allowKnowledgeRead: boolean
  requireApprovalForExternal: boolean
  updatedAt: string
}

const DEFAULT_POLICY: AgentPermissionPolicy = {
  allowWebSearch: true,
  allowBrowserAgent: true,
  allowCodeSandbox: true,
  allowKnowledgeRead: true,
  requireApprovalForExternal: true,
  updatedAt: new Date(0).toISOString(),
}

const schema = z.object({
  allowWebSearch: z.boolean(),
  allowBrowserAgent: z.boolean(),
  allowCodeSandbox: z.boolean(),
  allowKnowledgeRead: z.boolean(),
  requireApprovalForExternal: z.boolean(),
}).strict()

function keyFor(userId: string) {
  return `agent-permissions:user:${userId}`
}

export async function GET(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOriginRead(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  const row = await getPrisma().systemSetting.findUnique({ where: { key: keyFor(user.id) }, select: { value: true } })
  const policy = row?.value && typeof row.value === 'object' ? { ...DEFAULT_POLICY, ...(row.value as object) } : DEFAULT_POLICY
  return NextResponse.json({ policy }, { headers: { 'cache-control': 'no-store' } })
}

export async function PUT(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })

  const body = await readBoundedJsonRequest(request, 4096)
  if (!body.ok) return NextResponse.json({ error: 'Invalid permission payload.' }, { status: 400 })
  const parsed = schema.safeParse(body.value)
  if (!parsed.success) return NextResponse.json({ error: 'Invalid agent permission settings.' }, { status: 400 })

  const next: AgentPermissionPolicy = {
    ...parsed.data,
    updatedAt: new Date().toISOString(),
  }
  await getPrisma().systemSetting.upsert({
    where: { key: keyFor(user.id) },
    create: { key: keyFor(user.id), value: next as unknown as object },
    update: { value: next as unknown as object },
  })
  return NextResponse.json({ policy: next })
}
