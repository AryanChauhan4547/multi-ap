import { getCurrentUser } from '@/lib/current-user'
import { hasPlatformAccess, isOwnerAccount, hasFeatureEntitlement } from '@/lib/access-control'
import { redirect } from 'next/navigation'
import { getPrisma } from '@/lib/prisma'
import { isImageProviderConfigured } from '@/lib/image-providers'
import { isModelEntitled } from '@/lib/access-control'
import ImageStudioClient from '@/app/workspace/image/ImageStudioClient'

export const dynamic = 'force-dynamic'

export default async function ImageGenPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/auth/signin?callbackUrl=/workspace/media')

  const canImage = isOwnerAccount(user) || (hasPlatformAccess(user) && hasFeatureEntitlement(user.subscriptions[0]?.plan.featureEntitlements, 'image'))

  const imageModels = canImage ? await getPrisma().aIModel.findMany({
    where: { status: 'OPERATIONAL', provider: { status: 'OPERATIONAL' }, capabilities: { path: ['imageGeneration'], equals: true } },
    select: { id: true, displayName: true, providerModelId: true, capabilities: true, provider: { select: { key: true, name: true, costCurrency: true } } },
  }) : []

  const filterConfigured = async (models: typeof imageModels) => {
    const available = await Promise.all(models.map(async model =>
      await isImageProviderConfigured(model.provider.key) && (isOwnerAccount(user) || isModelEntitled(user.subscriptions[0]?.plan.featureEntitlements, `${model.provider.key}:${model.providerModelId}`)) ? model : null))
    return available.filter((m): m is NonNullable<typeof m> => m !== null)
  }

  const initialModels = await filterConfigured(imageModels)

  return <ImageStudioClient initialModels={initialModels} canImage={canImage} />
}