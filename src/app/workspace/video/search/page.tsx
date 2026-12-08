import type { AdultSearchParams } from '@/lib/media-providers/adult-search-options'
import { getCurrentUser } from '@/lib/current-user'
import { hasPlatformAccess } from '@/lib/access-control'
import WorkspaceVideoSearch from './WorkspaceVideoSearch'
import { redirect } from 'next/navigation'

export const dynamic = 'force-dynamic'

export default async function VideoSearchPage({ searchParams }: { searchParams: Promise<AdultSearchParams> }) {
  const user = await getCurrentUser()
  if (!user) redirect('/auth/signin?callbackUrl=/workspace/video/search')
  if (!hasPlatformAccess(user)) redirect('/pricing?feature=video')

  const params = await searchParams
  return <WorkspaceVideoSearch user={user} params={params} />
}
