import { isOwnerAccount } from '@/lib/access-control'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOriginRead } from '@/lib/http-security'
import { consumeRateLimit } from '@/lib/rate-limit'
import { listProviderModels } from '@/lib/providers/list-models'
import { isTextProviderConfigured } from '@/lib/providers'
import { TEXT_PROVIDER_KEYS } from '@/lib/providers/types'
import { getProviderApiKey } from '@/lib/providers/credentials'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request, context: { params: Promise<{ provider: string }> }) {
  const { provider } = await context.params
  if (!(TEXT_PROVIDER_KEYS as readonly string[]).includes(provider)) {
    return Response.json({ error: 'Provider model discovery is not supported.' }, { status: 404 })
  }
  const user = await getCurrentUser()
  if (!user) return Response.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isOwnerAccount(user)) return Response.json({ error: 'Owner access required.' }, { status: 403 })
  if (!isTrustedSameOriginRead(request)) return Response.json({ error: 'Request origin rejected.' }, { status: 403 })
  const providerKey = provider as typeof TEXT_PROVIDER_KEYS[number]
  if (!(await isTextProviderConfigured(providerKey))) {
    return Response.json({ error: `${provider.toUpperCase()} credentials are not configured on this server.` }, { status: 503 })
  }
  const rl = (await consumeRateLimit(`admin-provider-model-list-${providerKey}`, user.id, 20, 3600)) as { status: string } | boolean
  if ((typeof rl === 'boolean' ? !rl : rl.status !== 'ok')) {
    const limited = (typeof rl === 'boolean' ? !rl : rl.status === 'limited')
    return Response.json({ error: limited ? 'Provider model discovery limit reached.' : 'Rate limiting unavailable.' }, { status: limited ? 429 : 503 })
  }
  try {
    return Response.json(await listProviderModels(providerKey, request.signal, await getProviderApiKey(providerKey)), {
      headers: { 'cache-control': 'no-store' },
    })
  } catch {
    return Response.json({ error: 'Could not retrieve models from the provider. Check the configured credential and try again.' }, { status: 502 })
  }
}
