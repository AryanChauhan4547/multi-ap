import { NextResponse } from 'next/server'
import { z } from 'zod'
import { Composio } from '@composio/core'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOrigin, isTrustedSameOriginRead } from '@/lib/http-security'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { consumeRateLimit, isRateLimitAllowed } from '@/lib/rate-limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const bodySchema = z.object({ action: z.enum(['connect', 'test']) }).strict()
const toolkit = 'apify'

function client() {
  const apiKey = process.env.COMPOSIO_API_KEY?.trim()
  return apiKey ? new Composio({ apiKey }) : null
}

async function sessionFor(userId: string) {
  const composio = client()
  if (!composio) return null
  const session = await composio.sessions.create(`omniai-${userId}`, {
    toolkits: [toolkit],
    manageConnections: true,
  })
  return { session }
}

export async function GET(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOriginRead(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  if (isRateLimitAllowed(await consumeRateLimit('composio-apify-status', user.id, 30, 3600)) !== 'ok') {
    return NextResponse.json({ error: 'Status check limit reached.' }, { status: 429 })
  }
  if (!client()) return NextResponse.json({ configured: false, connected: false })

  try {
    const connected = await sessionFor(user.id)
    const status = await connected!.session.toolkits({ toolkits: [toolkit] })
    return NextResponse.json({
      configured: true,
      connected: status.items.some((item) => item.slug === toolkit && item.connection?.isActive),
    })
  } catch {
    return NextResponse.json({ configured: true, connected: false, statusUnavailable: true })
  }
}

export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  if (isRateLimitAllowed(await consumeRateLimit('composio-apify-action', user.id, 10, 3600)) !== 'ok') {
    return NextResponse.json({ error: 'Integration action limit reached.' }, { status: 429 })
  }
  const body = await readBoundedJsonRequest(request, 1024)
  if (!body.ok) return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
  const parsed = bodySchema.safeParse(body.value)
  if (!parsed.success) return NextResponse.json({ error: 'Unsupported action.' }, { status: 400 })
  const connected = await sessionFor(user.id)
  if (!connected) return NextResponse.json({ error: 'Set COMPOSIO_API_KEY on the server first.' }, { status: 503 })

  try {
    if (parsed.data.action === 'connect') {
      const callbackUrl = new URL('/workspace/settings?composio=connected', request.url).toString()
      const connection = await connected.session.authorize(toolkit, { callbackUrl })
      const redirectUrl = connection.redirectUrl
      if (!redirectUrl) return NextResponse.json({ error: 'Composio did not return an authorization URL.' }, { status: 502 })
      const destination = new URL(redirectUrl)
      if (destination.protocol !== 'https:' || !destination.hostname.endsWith('.composio.dev')) {
        return NextResponse.json({ error: 'Composio returned an unexpected authorization URL.' }, { status: 502 })
      }
      return NextResponse.json({ redirectUrl: destination.toString() })
    }

    const status = await connected.session.toolkits({ toolkits: [toolkit] })
    if (!status.items.some((item) => item.slug === toolkit && item.connection?.isActive)) {
      return NextResponse.json({ error: 'Connect Apify first, then retry the read-only actor list.' }, { status: 409 })
    }

    // Composio's Apify toolkit base URL already includes `/v2`, so the
    // relative path here must be `/actors` (not `/v2/actors`).
    const result = await connected.session.proxyExecute({
      toolkit,
      endpoint: '/actors',
      method: 'GET',
      parameters: [{ in: 'query', name: 'limit', value: 50 }],
    })
    if (result.resultType !== 'completed' || result.status < 200 || result.status >= 300) {
      return NextResponse.json({ error: 'Apify did not return an actor list. Check the connected account and retry.' }, { status: 502 })
    }

    const payload = result.data && typeof result.data === 'object'
      ? result.data as Record<string, unknown>
      : {}
    const envelope = payload.data && typeof payload.data === 'object'
      ? payload.data as Record<string, unknown>
      : payload
    const rows = Array.isArray(envelope.items) ? envelope.items : []
    const actors = (rows ?? []).slice(0, 50).flatMap((entry) => {
      if (!entry || typeof entry !== 'object') return []
      const actor = entry as Record<string, unknown>
      const id = actor.id ?? actor.actorId
      const name = actor.name ?? actor.title
      if (typeof id !== 'string' && typeof name !== 'string') return []
      return [{ ...(typeof id === 'string' ? { id: id.slice(0, 120) } : {}), ...(typeof name === 'string' ? { name: name.slice(0, 160) } : {}) }]
    })
    return NextResponse.json({ success: true, provider: 'Apify', count: actors.length, actors })
  } catch {
    return NextResponse.json({ error: 'Composio could not complete this Apify action. Check the connection and server configuration.' }, { status: 502 })
  }
}
