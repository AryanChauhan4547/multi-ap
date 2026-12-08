import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { consumeRateLimit } from '@/lib/rate-limit'
import { getBrowserSessionManager } from '@/lib/browser-session-manager'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const navigateSchema = z.object({
  tabId: z.string().min(1).max(128),
  input: z.string().trim().min(1).max(2000),
  searchEngine: z.literal('duckduckgo').optional(),
})

export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })

  const rateLimitResult = await consumeRateLimit('browser-navigate', user.id, 120, 3600)
  if (rateLimitResult.status === 'limited') {
    return NextResponse.json({ error: 'Navigation rate limit reached. Try again later.' }, { status: 429 })
  }

  const body = await readBoundedJsonRequest(request, 8192)
  if (!body.ok) return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 })

  const parsed = navigateSchema.safeParse(body.value)
  if (!parsed.success) return NextResponse.json({ error: 'Invalid navigation payload.' }, { status: 400 })

  try {
    const manager = getBrowserSessionManager()
    const tab = await manager.navigate(
      user.id,
      parsed.data.tabId,
      parsed.data.input,
      parsed.data.searchEngine ?? 'duckduckgo',
    )
    const frame = await manager.captureFrame(user.id, parsed.data.tabId)
    return NextResponse.json({ tab, imageBase64: frame.imageBase64 })
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Navigation blocked or failed.'
    const status = /private|loopback|metadata|https|blocked/i.test(msg) ? 400 : 500
    return NextResponse.json({ error: msg }, { status })
  }
}
