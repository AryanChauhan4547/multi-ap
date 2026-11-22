import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/lib/current-user'
import { hasPlatformAccess, isOwnerAccount, hasFeatureEntitlement } from '@/lib/access-control'
import { MediaStudioClientProvider } from './MediaStudioProvider'

export const dynamic = 'force-dynamic'

export default async function MediaLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser()
  if (!user) redirect('/auth/signin?callbackUrl=/workspace/media')

  const canVideo = isOwnerAccount(user) || (hasPlatformAccess(user) && hasFeatureEntitlement(user.subscriptions[0]?.plan.featureEntitlements, 'video'))
  const canAudio = isOwnerAccount(user) || (hasPlatformAccess(user) && hasFeatureEntitlement(user.subscriptions[0]?.plan.featureEntitlements, 'audio'))
  const canAnimation = isOwnerAccount(user) || (hasPlatformAccess(user) && hasFeatureEntitlement(user.subscriptions[0]?.plan.featureEntitlements, 'animation'))
  const canImage = isOwnerAccount(user) || (hasPlatformAccess(user) && hasFeatureEntitlement(user.subscriptions[0]?.plan.featureEntitlements, 'image'))

  return (
    <MediaStudioClientProvider
      initialCanVideo={canVideo}
      initialCanAudio={canAudio}
      initialCanAnimation={canAnimation}
      initialCanImage={canImage}
      viewer={{ name: user.name, email: user.email, role: user.role, isOwner: isOwnerAccount(user) }}
    >
      {children}
    </MediaStudioClientProvider>
  )
}