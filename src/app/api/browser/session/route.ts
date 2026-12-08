import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { getBrowserSessionManager } from '@/lib/browser-session-manager'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const sessionActionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('createTab'), url: z.string().max(2000).optional() }),
  z.object({ action: z.literal('closeTab'), tabId: z.string().min(1).max(128) }),
  z.object({ action: z.literal('activateTab'), tabId: z.string().min(1).max(128) }),
  z.object({ action: z.literal('clearData') }),
  z.object({ action: z.literal('setPrivate'), privateMode: z.boolean() }),
])

export async function GET(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })

  const { searchParams } = new URL(request.url)
  const privateMode = searchParams.get('private') === '1'

  try {
    const manager = getBrowserSessionManager()
    const state = await manager.getSessionState(user.id, privateMode)
    return NextResponse.json(state)
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Browser service unavailable.' },
      { status: 503 },
    )
  }
}

export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })

  const body = await readBoundedJsonRequest(request, 8192)
  if (!body.ok) return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 })
  const parsed = sessionActionSchema.safeParse(body.value)
  if (!parsed.success) return NextResponse.json({ error: 'Invalid browser session action.' }, { status: 400 })

  const manager = getBrowserSessionManager()
  try {
    if (parsed.data.action === 'clearData') {
      await manager.clearProfileData(user.id)
      const fresh = await manager.getSessionState(user.id, false)
      return NextResponse.json(fresh)
    }
    if (parsed.data.action === 'setPrivate') {
      const state = await manager.getSessionState(user.id, parsed.data.privateMode)
      return NextResponse.json(state)
    }
    if (parsed.data.action === 'createTab') {
      const tab = await manager.createTab(user.id, parsed.data.url)
      const state = await manager.getSessionState(user.id)
      return NextResponse.json({ ...state, createdTabId: tab.id })
    }
    if (parsed.data.action === 'closeTab') {
      const result = await manager.closeTab(user.id, parsed.data.tabId)
      return NextResponse.json(result)
    }
    const tab = await manager.setActiveTab(user.id, parsed.data.tabId)
    return NextResponse.json({ activeTabId: tab.id, tab })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Browser session action failed.' },
      { status: 400 },
    )
  }
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })

  await getBrowserSessionManager().destroySession(user.id)
  return NextResponse.json({ destroyed: true })
}
