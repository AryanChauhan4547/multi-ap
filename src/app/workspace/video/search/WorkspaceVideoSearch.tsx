import { hasPlatformAccess, isOwnerAccount } from '@/lib/access-control'
import type { getCurrentUser } from '@/lib/current-user'
import type { AdultSearchParams } from '@/lib/media-providers/adult-search-options'
import { searchAdultCatalog } from '@/lib/media-providers/adult-search'
import VideoSearchStudioClient from './VideoSearchStudioClient'

export default async function WorkspaceVideoSearch({ user, params, mediaTab }: { params: AdultSearchParams; mediaTab?: boolean; user: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>> }) {
  const isAdmin = isOwnerAccount(user) || user.role === 'ADMIN'
  const hasAccess = hasPlatformAccess(user)
  const allowed = isAdmin && hasAccess && user.ageConsentGiven
  const { term, page, sort, results, unavailable, providerStatuses, hasMore } = await searchAdultCatalog(allowed ? params : {})
  return <VideoSearchStudioClient key={JSON.stringify([term, page, sort, user.id])} initialQuery={term} page={page} sort={sort} hasMore={hasMore} mediaTab={mediaTab} results={results} unavailable={unavailable} providerStatuses={providerStatuses}
    showAdultSources={isAdmin} hasAccess={hasAccess} ageConfirmed={user.ageConsentGiven} />
}
