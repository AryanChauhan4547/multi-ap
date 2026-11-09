import { verifyProviderModel } from '@/lib/providers/verify-model'
import { TEXT_PROVIDER_KEYS } from '@/lib/providers/types'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: Request, context: { params: Promise<{ provider: string }> }) {
  const { provider } = await context.params
  if (!(TEXT_PROVIDER_KEYS as readonly string[]).includes(provider)) {
    return Response.json({ error: 'Provider verification is not supported.' }, { status: 404 })
  }
  return verifyProviderModel(request, provider as typeof TEXT_PROVIDER_KEYS[number])
}
