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
  if (providerKey === 'perplexity') {
    return Response.json({ error: 'Perplexity does not currently publish a model discovery endpoint for this API. Enter an API-supported model ID manually, then run a real generation test.' }, { status: 501 })
  }
  if (!(await isTextProviderConfigured(providerKey))) {
    return Response.json({ error: `${provider.toUpperCase()} credentials are not configured on this server.` }, { status: 503 })
  }
  if (!(await consumeRateLimit(`admin-provider-model-list-${providerKey}`, user.id, 20, 3600))) {
    return Response.json({ error: 'Provider model discovery limit reached.' }, { status: 429 })
  }
  try {
    return Response.json(await listProviderModels(providerKey, request.signal, await getProviderApiKey(providerKey)), {
      headers: { 'cache-control': 'no-store' },
    })
  } catch {
    return Response.json({ error: 'Could not retrieve models from the provider. Check the configured credential and try again.' }, { status: 502 })
  }
}
