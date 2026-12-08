import type { AdultSearchParams } from '@/lib/media-providers/adult-search-options'
import { getCurrentUser } from '@/lib/current-user'
import { redirect } from 'next/navigation'
import WorkspaceVideoSearch from '../../video/search/WorkspaceVideoSearch'

export const dynamic = 'force-dynamic'

export default async function VideoSearchPage({ searchParams }: { searchParams: Promise<AdultSearchParams> }) {
  const user = await getCurrentUser()
  if (!user) redirect('/auth/signin?callbackUrl=/workspace/media/video-search')

  const params = await searchParams
  return <WorkspaceVideoSearch user={user} params={params} />
}
