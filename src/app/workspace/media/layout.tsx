import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/lib/current-user'
import { isOwnerAccount } from '@/lib/access-control'
import { hasImageAccess } from '@/app/workspace/image/load-image-models'
import { MediaStudioClientProvider } from './MediaStudioProvider'

export const dynamic = 'force-dynamic'

export default async function MediaLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser()
  if (!user) redirect('/auth/signin?callbackUrl=/workspace/media')

  const canImage = hasImageAccess(user)

  return (
    <MediaStudioClientProvider
      initialCanAudio={false}
      initialCanAnimation={false}
      initialCanImage={canImage}
      viewer={{
        name: user.name,
        email: user.email,
        role: user.role,
        isOwner: isOwnerAccount(user),
      }}
    >
      {children}
    </MediaStudioClientProvider>
  )
}
