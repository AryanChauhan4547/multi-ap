import { cookies } from 'next/headers'
import { getPrisma } from '@/lib/prisma'
import { isTrustedSameOriginRead } from '@/lib/http-security'
import { getClientAddress, consumeRateLimit } from '@/lib/rate-limit'
import { findGuestSession, readGuestPolicy } from '@/lib/guest-sessions'
import { isTextProviderConfigured } from '@/lib/providers'
import { supportsTextStreaming } from '@/lib/model-capabilities'
import { isAllowedChatModel, requiresTrainingConsent } from '@/lib/flagship-models'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } })
export async function GET(request: Request) {
  if (!isTrustedSameOriginRead(request)) return json({ error: 'Request origin rejected.' }, 403)
  const identity = getClientAddress(request.headers), secret = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET
  if (!identity || !secret || secret.length < 32) return json({ error: 'Guest access is unavailable.' }, 503)
  const token = (await cookies()).get(process.env.NODE_ENV === 'production' ? '__Host-omniai-guest' : 'omniai-guest')?.value
  if (!token) return json({ error: 'Start a guest session before selecting a model.' }, 401)
  try {
    if (!await consumeRateLimit('guest-models', identity, 60, 60)) return json({ error: 'Guest model request limit reached.' }, 429)
    const db = getPrisma()
    if (!await findGuestSession(db, token, identity, secret)) return json({ error: 'Guest session expired or unavailable.' }, 401)
    const policy = await readGuestPolicy(db)
    const rows = await db.aIModel.findMany({ where: { id: { in: policy.modelIds }, status: 'OPERATIONAL', inputPricePerMTok: { not: null }, outputPricePerMTok: { not: null }, contextWindow: { gte: policy.maxInputTokens + policy.maxOutputTokens }, maxOutputTokens: { gte: policy.maxOutputTokens }, provider: { status: 'OPERATIONAL', costCurrency: 'USD' } }, orderBy: { displayName: 'asc' }, select: { id: true, providerModelId: true, displayName: true, capabilities: true, provider: { select: { key: true, name: true } } } })
    const configured = await Promise.all(rows.map(async (model) => isAllowedChatModel(model.provider.key, model.providerModelId) && !requiresTrainingConsent(model.provider.key, model.providerModelId) && supportsTextStreaming(model.capabilities) && await isTextProviderConfigured(model.provider.key) ? { id: model.id, name: model.displayName, provider: model.provider.name } : null))
    return json({ models: configured.filter((model) => model !== null) })
  } catch { return json({ error: 'Guest models are unavailable.' }, 503) }
}
