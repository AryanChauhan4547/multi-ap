import { getPrisma } from '@/lib/prisma'
import { isImageProviderConfigured } from '@/lib/image-providers'
import { isModelEntitled } from '@/lib/access-control'
import MediaStudioClient from './MediaStudioClient'
import { redirect } from 'next/navigation'
import { hasFeatureEntitlement, hasPlatformAccess, isOwnerAccount } from '@/lib/access-control'
import { getCurrentUser } from '@/lib/current-user'

export const dynamic = 'force-dynamic'

export default async function MediaPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/auth/signin?callbackUrl=/workspace/media')

  const canVideo = isOwnerAccount(user) || (hasPlatformAccess(user) && hasFeatureEntitlement(user.subscriptions[0]?.plan.featureEntitlements, 'video'))
  const canAudio = isOwnerAccount(user) || (hasPlatformAccess(user) && hasFeatureEntitlement(user.subscriptions[0]?.plan.featureEntitlements, 'audio'))
  const canAnimation = isOwnerAccount(user) || (hasPlatformAccess(user) && hasFeatureEntitlement(user.subscriptions[0]?.plan.featureEntitlements, 'animation'))
  const canImage = isOwnerAccount(user) || (hasPlatformAccess(user) && hasFeatureEntitlement(user.subscriptions[0]?.plan.featureEntitlements, 'image'))

  // Load models for each type
  const [videoModels, audioModels, animationModels, imageModels] = await Promise.all([
    canVideo ? getPrisma().aIModel.findMany({
      where: { status: 'OPERATIONAL', provider: { status: 'OPERATIONAL' }, capabilities: { path: ['videoGeneration'], equals: true } },
      select: { id: true, displayName: true, providerModelId: true, capabilities: true, provider: { select: { key: true, name: true, costCurrency: true } } },
    }) : Promise.resolve([]),
    canAudio ? getPrisma().aIModel.findMany({
      where: { status: 'OPERATIONAL', provider: { status: 'OPERATIONAL' }, capabilities: { path: ['audioGeneration'], equals: true } },
      select: { id: true, displayName: true, providerModelId: true, capabilities: true, provider: { select: { key: true, name: true, costCurrency: true } } },
    }) : Promise.resolve([]),
    canAnimation ? getPrisma().aIModel.findMany({
      where: { status: 'OPERATIONAL', provider: { status: 'OPERATIONAL' }, capabilities: { path: ['animationGeneration'], equals: true } },
      select: { id: true, displayName: true, providerModelId: true, capabilities: true, provider: { select: { key: true, name: true, costCurrency: true } } },
    }) : Promise.resolve([]),
    canImage ? getPrisma().aIModel.findMany({
      where: { status: 'OPERATIONAL', provider: { status: 'OPERATIONAL' }, capabilities: { path: ['imageGeneration'], equals: true } },
      select: { id: true, displayName: true, providerModelId: true, capabilities: true, provider: { select: { key: true, name: true, costCurrency: true } } },
    }) : Promise.resolve([]),
  ])

  const filterConfigured = async (models: typeof videoModels) => {
    const available = await Promise.all(models.map(async model =>
      await isImageProviderConfigured(model.provider.key) && (isOwnerAccount(user) || isModelEntitled(user.subscriptions[0]?.plan.featureEntitlements, `${model.provider.key}:${model.providerModelId}`)) ? model : null))
    return available.filter((m): m is NonNullable<typeof m> => m !== null)
  }

  const initialModels = {
    video: await filterConfigured(videoModels),
    audio: await filterConfigured(audioModels),
    animation: await filterConfigured(animationModels),
    image: await filterConfigured(imageModels),
  }

  return <MediaStudioClient initialModels={initialModels} canVideo={canVideo} canAudio={canAudio} canAnimation={canAnimation} canImage={canImage} />
}