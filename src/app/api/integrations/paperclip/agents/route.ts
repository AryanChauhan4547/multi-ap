import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/current-user'
import { paperclipEnabledForUser, withPaperclipClient, type PaperclipAgent } from '@/lib/paperclip-integration'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET() {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!await paperclipEnabledForUser(user.id, user.role)) return NextResponse.json({ error: 'Paperclip integration is disabled.' }, { status: 404 })
  try {
    const agents = await withPaperclipClient(user.id, async (client, connection) => {
      await client.discover()
      const result = await client.callTool<{ agents: PaperclipAgent[] }>('paperclip_list_agents', { companyId: connection.companyId })
      if (!Array.isArray(result.agents)) throw new Error('Paperclip agent list has an invalid shape.')
      return result.agents.map((agent) => ({
        id: agent.id,
        name: agent.name,
        role: agent.role,
        title: agent.title,
        status: agent.status,
        capabilities: Array.isArray(agent.capabilities) ? agent.capabilities : [],
      }))
    })
    return NextResponse.json({ agents })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not load Paperclip agents.'
    return NextResponse.json({ error: message }, { status: 502 })
  }
}
