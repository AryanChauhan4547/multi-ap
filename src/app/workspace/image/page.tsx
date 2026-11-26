import { getPrisma } from '@/lib/prisma'
import { isImageProviderConfigured } from '@/lib/image-providers'
import { isModelEntitled } from '@/lib/access-control'
import ImageStudioClient from './ImageStudioClient'
import { redirect } from 'next/navigation'
import { hasFeatureEntitlement, hasPlatformAccess, isOwnerAccount } from '@/lib/access-control'
import { getCurrentUser } from '@/lib/current-user'

export const dynamic = 'force-dynamic'

export default async function ImagePage() {
  const user = await getCurrentUser()
  if (!user) redirect('/auth/signin?callbackUrl=/workspace/image')

  const canImage = isOwnerAccount(user) || (
    hasPlatformAccess(user) && hasFeatureEntitlement(user.subscriptions[0]?.plan.featureEntitlements, 'image')
  )

  const candidates = canImage ? await getPrisma().aIModel.findMany({
    where: { status: 'OPERATIONAL', provider: { status: 'OPERATIONAL' }, capabilities: { path: ['imageGeneration'], equals: true } },
    select: { id: true, displayName: true, providerModelId: true, capabilities: true, provider: { select: { key: true, name: true, costCurrency: true } } },
  }) : []
  const available = await Promise.all(candidates.map(async model =>
    await isImageProviderConfigured(model.provider.key) && (isOwnerAccount(user) || isModelEntitled(user.subscriptions[0]?.plan.featureEntitlements, `${model.provider.key}:${model.providerModelId}`)) ? model : null))
  const initialModels = available.filter((model): model is NonNullable<typeof model> => model !== null)

  return <ImageStudioClient canImage={canImage} initialModels={initialModels} />
}