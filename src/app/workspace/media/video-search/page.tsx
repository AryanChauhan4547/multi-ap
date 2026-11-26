import { getCurrentUser } from '@/lib/current-user'
import { redirect } from 'next/navigation'
import WorkspaceVideoSearch from '../../video/search/WorkspaceVideoSearch'

export const dynamic = 'force-dynamic'

export default async function VideoSearchPage({ searchParams }: { searchParams: Promise<{ q?: string | string[]; page?: string | string[] }> }) {
  const user = await getCurrentUser()
  if (!user) redirect('/auth/signin?callbackUrl=/workspace/media/video-search')

  const { q, page } = await searchParams
  return <WorkspaceVideoSearch user={user} query={q} pageParam={page} />
}
