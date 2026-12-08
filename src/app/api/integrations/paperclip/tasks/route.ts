import { randomUUID } from 'node:crypto'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/current-user'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { hasPaperclipScope, paperclipEnabledForUser, withPaperclipClient } from '@/lib/paperclip-integration'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const createTaskSchema = z.object({
  requestId: z.string().uuid().optional(),
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().min(1).max(20_000),
  assigneeAgentId: z.string().uuid(),
}).strict()

export async function GET(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!await paperclipEnabledForUser(user.id, user.role)) return NextResponse.json({ error: 'Paperclip integration is disabled.' }, { status: 404 })
  const taskId = new URL(request.url).searchParams.get('taskId')
  const query = new URL(request.url).searchParams.get('query')?.trim().slice(0, 300) || undefined
  try {
    const result = await withPaperclipClient(user.id, async (client, connection) => {
      await client.discover()
      if (taskId) {
        if (taskId.length > 200) throw new Error('A valid taskId is required.')
        return client.callTool('paperclip_read_task', { companyId: connection.companyId, taskId })
      }
      return client.callTool('paperclip_search_tasks', { companyId: connection.companyId, ...(query ? { query } : {}), limit: 30, offset: 0 })
    })
    return taskId ? NextResponse.json({ result }) : NextResponse.json({ result, tasks: (result as { tasks?: unknown[] })?.tasks ?? [] })
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Could not read Paperclip task.' }, { status: 502 })
  }
}

export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!await paperclipEnabledForUser(user.id, user.role)) return NextResponse.json({ error: 'Paperclip integration is disabled.' }, { status: 404 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  const body = await readBoundedJsonRequest(request, 24_000)
  if (!body.ok) return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 })
  const parsed = createTaskSchema.safeParse(body.value)
  if (!parsed.success) return NextResponse.json({ error: 'Provide a task title, description, and Paperclip agent ID.' }, { status: 400 })

  try {
    const result = await withPaperclipClient(user.id, async (client, connection) => {
      if (!hasPaperclipScope(connection.scope, 'paperclip:write')) throw new Error('Task creation requires a Paperclip connection authorized for paperclip:write. Reconnect with task access first.')
      await client.discover()
      const listing = await client.callTool<{ agents: Array<{ id: string; status: string }> }>('paperclip_list_agents', { companyId: connection.companyId })
      const agent = listing.agents?.find((item) => item.id === parsed.data.assigneeAgentId)
      if (!agent) throw new Error('Select an agent from the connected Paperclip company.')
      const task = await client.callTool('paperclip_create_task', {
        companyId: connection.companyId,
        requestId: parsed.data.requestId || randomUUID(),
        title: parsed.data.title,
        description: parsed.data.description,
        assigneeAgentId: agent.id,
      })
      return task
    })
    return NextResponse.json({ result }, { status: 201 })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not create Paperclip task.'
    return NextResponse.json({ error: message }, { status: 502 })
  }
}
