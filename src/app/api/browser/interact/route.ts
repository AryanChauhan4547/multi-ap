import { NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { getBrowserSessionManager } from '@/lib/browser-session-manager'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const interactSchema = z.object({
  tabId: z.string().min(1).max(128),
  action: z.discriminatedUnion('type', [
    z.object({
      type: z.literal('click'),
      x: z.number().min(0).max(2000),
      y: z.number().min(0).max(2000),
      button: z.enum(['left', 'right']).optional(),
    }),
    z.object({ type: z.literal('dblclick'), x: z.number().min(0).max(2000), y: z.number().min(0).max(2000) }),
    z.object({ type: z.literal('move'), x: z.number().min(0).max(2000), y: z.number().min(0).max(2000) }),
    z.object({
      type: z.literal('wheel'),
      deltaX: z.number().min(-4000).max(4000),
      deltaY: z.number().min(-4000).max(4000),
      x: z.number().min(0).max(2000).optional(),
      y: z.number().min(0).max(2000).optional(),
    }),
    z.object({ type: z.literal('type'), text: z.string().min(1).max(500) }),
    z.object({ type: z.literal('press'), key: z.string().min(1).max(64) }),
    z.object({ type: z.literal('back') }),
    z.object({ type: z.literal('forward') }),
    z.object({ type: z.literal('reload') }),
    z.object({ type: z.literal('stop') }),
    z.object({ type: z.literal('zoom'), zoom: z.number().min(0.5).max(1.75) }),
    z.object({ type: z.literal('mute'), muted: z.boolean() }),
  ]),
})

export async function POST(request: Request) {
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })

  const body = await readBoundedJsonRequest(request, 8192)
  if (!body.ok) return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 })

  const parsed = interactSchema.safeParse(body.value)
  if (!parsed.success) return NextResponse.json({ error: 'Invalid interaction payload.' }, { status: 400 })

  const manager = getBrowserSessionManager()
  const isHighFreqInput =
    parsed.data.action.type === 'wheel' ||
    parsed.data.action.type === 'move' ||
    parsed.data.action.type === 'type' ||
    parsed.data.action.type === 'press'

  let userId: string | null = null
  if (isHighFreqInput) {
    // Fast-path: verify signed Auth.js JWT + active session ownership without redundant DB roundtrip per scroll/move tick
    const session = await auth()
    if (session?.user?.id && manager.hasActiveUserTab(session.user.id, parsed.data.tabId)) {
      userId = session.user.id
    }
  }
  if (!userId) {
    const user = await getCurrentUser()
    if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
    userId = user.id
  }

  try {
    const tab = await manager.interact(userId, parsed.data.tabId, parsed.data.action)
    if (isHighFreqInput) {
      return NextResponse.json({ ok: true })
    }
    return NextResponse.json({ tab })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Browser interaction failed.' },
      { status: 400 },
    )
  }
}
