import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/current-user'
import { isOwnerAccount } from '@/lib/access-control'
import { getPrisma } from '@/lib/prisma'
import { readGuestPolicy } from '@/lib/guest-sessions'
import { guestPolicySchema } from '@/lib/guest-policy'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { isRateLimitAllowed } from '@/lib/admin-auth'
import { consumeRateLimit } from '@/lib/rate-limit'
import { validateGuestActivation } from '@/lib/guest-activation'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'cache-control': 'no-store' } })

export async function GET() {
  const user = await getCurrentUser()
  if (!user) return json({ error: 'Authentication required.' }, 401)
  if (!isOwnerAccount(user)) return json({ error: 'Owner access required.' }, 403)
  try { const policy = await readGuestPolicy(getPrisma()); return json({ policy, generationAvailable: policy.enabled }) }
  catch { return json({ error: 'Guest policy could not be loaded.' }, 503) }
}

export async function PUT(request: Request) {
  const user = await getCurrentUser()
  if (!user) return json({ error: 'Authentication required.' }, 401)
  if (!isOwnerAccount(user)) return json({ error: 'Owner access required.' }, 403)
  if (!isTrustedSameOrigin(request)) return json({ error: 'Request origin rejected.' }, 403)
  const rate = isRateLimitAllowed(await consumeRateLimit('admin-guest-policy', user.id, 20, 3600))
  if (rate === 'limited') return json({ error: 'Guest policy update limit reached.' }, 429)
  if (rate === 'unavailable') return json({ error: 'Rate limiting is temporarily unavailable.' }, 503)
  const body = await readBoundedJsonRequest(request, 8192)
  if (!body.ok) return json({ error: 'Invalid guest policy request.' }, body.reason === 'too_large' ? 413 : 400)
  const parsed = guestPolicySchema.safeParse(body.value)
  if (!parsed.success) return json({ error: 'Provide a complete guest policy with bounded usage and spending limits.' }, 400)
  if (parsed.data.enabled) {
    try { await validateGuestActivation(getPrisma(), parsed.data) }
    catch (error) {
      const messages: Record<string, string> = { GUEST_ACTIVATION_INGRESS: 'Configure signed trusted ingress and the authentication secret before enabling Guest Mode.', GUEST_ACTIVATION_MODELS: 'Every selected guest model must be operational, USD-priced, and support the complete input/output allowance.', GUEST_ACTIVATION_CAPABILITIES: 'Every selected guest model must support text streaming and have a configured provider.' }
      return json({ error: error instanceof Error ? messages[error.message] ?? 'Guest activation requirements could not be verified.' : 'Guest activation requirements could not be verified.' }, 409)
    }
  }
  try {
    await getPrisma().$transaction(async (tx) => {
      await tx.guestPolicy.upsert({ where: { id: 'global' }, create: { settings: parsed.data }, update: { settings: parsed.data } })
      await tx.auditLog.create({ data: { actorId: user.id, action: 'GUEST_POLICY_UPDATED', targetType: 'guest_policy', targetId: 'global', metadata: { enabled: parsed.data.enabled, modelCount: parsed.data.modelIds.length } } })
    })
    return json({ policy: parsed.data, generationAvailable: parsed.data.enabled })
  } catch { return json({ error: 'Guest policy could not be saved.' }, 503) }
}
