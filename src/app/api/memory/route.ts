import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { getPrisma } from '@/lib/prisma'
import {
  addUserMemory,
  deleteUserMemory,
  readUserMemoryStore,
  setMemoryEnabled,
  updateUserMemory,
} from '@/lib/ai-memory'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const postSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('toggle'), enabled: z.boolean() }),
  z.object({
    action: z.literal('add'),
    content: z.string().trim().min(1).max(500),
    category: z.enum(['preference', 'fact', 'project']).default('fact'),
    projectId: z.string().max(64).nullable().optional(),
  }),
])

const patchSchema = z.object({
  id: z.string().min(1).max(64),
  content: z.string().trim().min(1).max(500),
  category: z.enum(['preference', 'fact', 'project']).optional(),
})

const deleteSchema = z.object({
  id: z.string().min(1).max(64).optional(),
  clearAll: z.boolean().optional(),
})

export async function GET() {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  const store = await readUserMemoryStore(getPrisma(), user.id)
  return NextResponse.json(store, { headers: { 'cache-control': 'no-store' } })
}

export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })

  const body = await readBoundedJsonRequest(request, 8192)
  if (!body.ok) return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 })

  const parsed = postSchema.safeParse(body.value)
  if (!parsed.success) return NextResponse.json({ error: 'Invalid memory request.' }, { status: 400 })

  try {
    const db = getPrisma()
    if (parsed.data.action === 'toggle') {
      const store = await setMemoryEnabled(db, user.id, parsed.data.enabled)
      return NextResponse.json(store)
    }
    const store = await addUserMemory(
      db,
      user.id,
      parsed.data.content,
      parsed.data.category,
      parsed.data.projectId ?? null,
    )
    return NextResponse.json(store)
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unable to update memory.' },
      { status: 400 },
    )
  }
}

export async function PATCH(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })

  const body = await readBoundedJsonRequest(request, 4096)
  if (!body.ok) return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 })

  const parsed = patchSchema.safeParse(body.value)
  if (!parsed.success) return NextResponse.json({ error: 'Invalid memory update.' }, { status: 400 })

  try {
    const store = await updateUserMemory(
      getPrisma(),
      user.id,
      parsed.data.id,
      parsed.data.content,
      parsed.data.category,
    )
    return NextResponse.json(store)
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Memory not found.' },
      { status: 404 },
    )
  }
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })

  const body = await readBoundedJsonRequest(request, 2048)
  if (!body.ok) return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 })

  const parsed = deleteSchema.safeParse(body.value)
  if (!parsed.success) return NextResponse.json({ error: 'Invalid delete request.' }, { status: 400 })

  const store = await deleteUserMemory(getPrisma(), user.id, parsed.data.id, parsed.data.clearAll === true)
  return NextResponse.json(store)
}
