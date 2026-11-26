import { getCurrentUser } from '@/lib/current-user'
import { hasPlatformAccess } from '@/lib/access-control'
import WorkspaceVideoSearch from './WorkspaceVideoSearch'
import { redirect } from 'next/navigation'

export const dynamic = 'force-dynamic'

export default async function VideoSearchPage({ searchParams }: { searchParams: Promise<{ q?: string | string[]; page?: string | string[]; sort?: string | string[] }> }) {
  const user = await getCurrentUser()
  if (!user) redirect('/auth/signin?callbackUrl=/workspace/video/search')
  if (!hasPlatformAccess(user)) redirect('/pricing?feature=video')

  const { q, page, sort } = await searchParams
  return <WorkspaceVideoSearch user={user} query={q} pageParam={page} sortParam={sort} />
}
