import { getCurrentUser } from '@/lib/current-user'
import { hasPlatformAccess, isOwnerAccount, hasFeatureEntitlement } from '@/lib/access-control'
import { redirect } from 'next/navigation'
import { getPrisma } from '@/lib/prisma'
import { isImageProviderConfigured } from '@/lib/image-providers'
import { isModelEntitled } from '@/lib/access-control'
import { VideoStudio } from '@/components/VideoStudio'

export const dynamic = 'force-dynamic'

export default async function VideoGenPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/auth/signin?callbackUrl=/workspace/media')

  const canVideo = isOwnerAccount(user) || (hasPlatformAccess(user) && hasFeatureEntitlement(user.subscriptions[0]?.plan.featureEntitlements, 'video'))

  const videoModels = canVideo ? await getPrisma().aIModel.findMany({
    where: { status: 'OPERATIONAL', provider: { status: 'OPERATIONAL' }, capabilities: { path: ['videoGeneration'], equals: true } },
    select: { id: true, displayName: true, providerModelId: true, capabilities: true, provider: { select: { key: true, name: true, costCurrency: true } } },
  }) : []

  const filterConfigured = async (models: typeof videoModels) => {
    const available = await Promise.all(models.map(async model =>
      await isImageProviderConfigured(model.provider.key) && (isOwnerAccount(user) || isModelEntitled(user.subscriptions[0]?.plan.featureEntitlements, `${model.provider.key}:${model.providerModelId}`)) ? model : null))
    return available.filter((m): m is NonNullable<typeof m> => m !== null)
  }

  const initialModels = await filterConfigured(videoModels)

  return <VideoStudio models={initialModels} />
}