import { getCurrentUser } from '@/lib/current-user'
import { hasPlatformAccess, isOwnerAccount } from '@/lib/access-control'
import { redirect } from 'next/navigation'
import { VideoSearchClient } from './VideoSearchClient'

export const dynamic = 'force-dynamic'

export default async function VideoSearchPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/auth/signin?callbackUrl=/workspace/media/video-search')

  return <VideoSearchClient viewer={{ name: user.name, email: user.email, role: user.role, isOwner: isOwnerAccount(user) }} />
}