import { getCurrentUser } from '@/lib/current-user'
import { hasPlatformAccess, isOwnerAccount, hasAnimationEntitlement, isAnimationModelEntitled } from '@/lib/access-control'
import { redirect } from 'next/navigation'
import { getPrisma } from '@/lib/prisma'
import { isImageProviderConfigured } from '@/lib/image-providers'
import { isModelEntitled } from '@/lib/access-control'
import { AnimationStudioClient } from './AnimationStudioClient'

export const dynamic = 'force-dynamic'

export default async function AnimationGenPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/auth/signin?callbackUrl=/workspace/media')

  const canAnimation = isOwnerAccount(user) || (hasPlatformAccess(user) && hasAnimationEntitlement(user.subscriptions[0]?.plan.featureEntitlements))

  const animationModels = canAnimation ? await getPrisma().aIModel.findMany({
    where: { status: 'OPERATIONAL', provider: { status: 'OPERATIONAL' }, capabilities: { path: ['animationGeneration'], equals: true } },
    select: { id: true, displayName: true, providerModelId: true, capabilities: true, provider: { select: { key: true, name: true, costCurrency: true } } },
  }) : []

  const filterConfigured = async (models: typeof animationModels) => {
    const available = await Promise.all(models.map(async model =>
      await isImageProviderConfigured(model.provider.key) && (isOwnerAccount(user) || isAnimationModelEntitled(user.subscriptions[0]?.plan.featureEntitlements, `${model.provider.key}:${model.providerModelId}`)) ? model : null))
    return available.filter((m): m is NonNullable<typeof m> => m !== null)
  }

  const initialModels = await filterConfigured(animationModels)

  return <AnimationStudioClient initialModels={initialModels} canAnimation={canAnimation} viewer={{ name: user.name, email: user.email, role: user.role, isOwner: isOwnerAccount(user) }} />
}