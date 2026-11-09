import { NextResponse } from 'next/server'
import { isChatModelEntitled, isOwnerAccount } from '@/lib/access-control'
import { getCurrentUser } from '@/lib/current-user'
import { getPrisma } from '@/lib/prisma'
import { isTextProviderConfigured } from '@/lib/providers'
import { supportsTextStreaming } from '@/lib/model-capabilities'
import { isAllowedChatModel } from '@/lib/flagship-models'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET() {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })

  const models = await getPrisma().aIModel.findMany({
    where: { status: 'OPERATIONAL', provider: { status: 'OPERATIONAL' } },
    orderBy: [{ provider: { name: 'asc' } }, { displayName: 'asc' }],
    select: {
      id: true,
      providerModelId: true,
      displayName: true,
      contextWindow: true,
      maxOutputTokens: true,
      capabilities: true,
      inputPricePerMTok: true,
      outputPricePerMTok: true,
      status: true,
      lastVerifiedAt: true,
      provider: { select: { key: true, name: true, costCurrency: true, status: true } },
    },
  })

  const configuredProviderKeys = new Set((await Promise.all(
    [...new Set(models.map((model) => model.provider.key))].map(async (key) => await isTextProviderConfigured(key) ? key : null),
  )).filter((key): key is string => key !== null))
  const configuredModels = models.filter((model) => isAllowedChatModel(model.provider.key, model.providerModelId) && configuredProviderKeys.has(model.provider.key) && supportsTextStreaming(model.capabilities))

  if (isOwnerAccount(user)) return NextResponse.json({ models: configuredModels })

  const subscription = user.subscriptions[0]
  if (!subscription) return NextResponse.json({ error: 'An active subscription or trial is required.' }, { status: 402 })
  return NextResponse.json({
    models: configuredModels.filter((model) => isChatModelEntitled(subscription.plan.featureEntitlements, `${model.provider.key}:${model.providerModelId}`)),
  })
}
