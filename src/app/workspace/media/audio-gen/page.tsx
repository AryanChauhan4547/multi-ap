import { getCurrentUser } from '@/lib/current-user'
import { hasPlatformAccess, isOwnerAccount, hasAudioEntitlement, isAudioModelEntitled } from '@/lib/access-control'
import { redirect } from 'next/navigation'
import { getPrisma } from '@/lib/prisma'
import { isImageProviderConfigured } from '@/lib/image-providers'
import { isModelEntitled } from '@/lib/access-control'
import { AudioStudioClient } from './AudioStudioClient'

export const dynamic = 'force-dynamic'

export default async function AudioGenPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/auth/signin?callbackUrl=/workspace/media')

  const canAudio = isOwnerAccount(user) || (hasPlatformAccess(user) && hasAudioEntitlement(user.subscriptions[0]?.plan.featureEntitlements))

  const audioModels = canAudio ? await getPrisma().aIModel.findMany({
    where: { status: 'OPERATIONAL', provider: { status: 'OPERATIONAL' }, capabilities: { path: ['audioGeneration'], equals: true } },
    select: { id: true, displayName: true, providerModelId: true, capabilities: true, provider: { select: { key: true, name: true, costCurrency: true } } },
  }) : []

  const filterConfigured = async (models: typeof audioModels) => {
    const available = await Promise.all(models.map(async model =>
      await isImageProviderConfigured(model.provider.key) && (isOwnerAccount(user) || isAudioModelEntitled(user.subscriptions[0]?.plan.featureEntitlements, `${model.provider.key}:${model.providerModelId}`)) ? model : null))
    return available.filter((m): m is NonNullable<typeof m> => m !== null)
  }

  const initialModels = await filterConfigured(audioModels)

  return <AudioStudioClient initialModels={initialModels} canAudio={canAudio} viewer={{ name: user.name, email: user.email, role: user.role, isOwner: isOwnerAccount(user) }} />
}