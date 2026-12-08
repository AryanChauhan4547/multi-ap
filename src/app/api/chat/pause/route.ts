import { z } from 'zod'
import { getCurrentUser } from '@/lib/current-user'
import { getPrisma } from '@/lib/prisma'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { consumeRateLimit } from '@/lib/rate-limit'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { requestGenerationPause } from '@/lib/pause-generation'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user) return Response.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOrigin(request)) return Response.json({ error: 'Request origin rejected.' }, { status: 403 })
  const rl = await consumeRateLimit('chat-pause', user.id, 120, 3600)
  const rlStatus = typeof rl === 'boolean' ? (rl ? 'ok' : 'limited') : rl.status
  if (rlStatus === 'limited') return Response.json({ error: 'Too many pause requests.' }, { status: 429 })
  if (rlStatus === 'unavailable') return Response.json({ error: 'Rate limiting unavailable.' }, { status: 503 })
  const body = await readBoundedJsonRequest(request, 2048)
  const parsed = body.ok ? z.object({ requestId: z.string().uuid() }).strict().safeParse(body.value) : null
  if (!parsed?.success) return Response.json({ error: 'Provide a valid request ID.' }, { status: 400 })
  if (!await requestGenerationPause(getPrisma(), user.id, parsed.data.requestId)) return Response.json({ error: 'This request has finished or is not yours.' }, { status: 409 })
  return Response.json({ status: 'pause_requested' }, { headers: { 'cache-control': 'no-store' } })
}
