import type { AdultSearchParams } from '@/lib/media-providers/adult-search-options'
import { redirect } from 'next/navigation'
import { hasAdultVideoAccess, isOwnerAccount } from '@/lib/access-control'
import { getCurrentUser } from '@/lib/current-user'
import { hasImageAccess, loadConfiguredImageModels } from '@/app/workspace/image/load-image-models'
import WorkspaceVideoSearch from '../video/search/WorkspaceVideoSearch'
import MediaStudioClient from './MediaStudioClient'

export const dynamic = 'force-dynamic'

export default async function MediaPage({
  searchParams,
}: {
  searchParams: Promise<AdultSearchParams & { tab?: string | string[] }>
}) {
  const params = await searchParams
  const { tab } = params
  if (tab === 'prompt-gen') redirect('/workspace/workflows?tab=prompt-builder')

  const activeTab =
    tab === 'video-search' || tab === 'image-gen' || tab === 'image-search'
      ? tab
      : 'image-gen'

  const user = await getCurrentUser()
  if (!user) {
    redirect('/auth/signin?callbackUrl=' + encodeURIComponent('/workspace/media?tab=' + activeTab))
  }

  const canImage = hasImageAccess(user)
  const canVideoSearch = hasAdultVideoAccess(user)
  // Keep the search tab reachable even before setup so the panel can explain which CSE ID is needed.
  const canImageSearch = true

  const initialModels = {
    image: canImage && activeTab === 'image-gen' ? await loadConfiguredImageModels(user) : [],
  }

  return (
    <MediaStudioClient
      activeTab={activeTab}
      videoSearch={
        activeTab === 'video-search' ? (
          <WorkspaceVideoSearch user={user} params={params} mediaTab />
        ) : null
      }
      initialModels={initialModels}
      canImage={canImage}
      canImageSearch={canImageSearch}
      canVideoSearch={canVideoSearch}
    />
  )
}
