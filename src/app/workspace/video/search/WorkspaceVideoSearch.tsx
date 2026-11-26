import { hasPlatformAccess, isOwnerAccount } from '@/lib/access-control'
import type { getCurrentUser } from '@/lib/current-user'
import { GET as searchEporner } from '@/app/api/media/eporner/route'
import { GET as searchFanza } from '@/app/api/media/fanza/route'
import { GET as searchDuga } from '@/app/api/media/duga/route'
import type { Video } from './AdultVideoSearch'
import VideoSearchStudioClient from './VideoSearchStudioClient'

export default async function WorkspaceVideoSearch({ user, query, pageParam, sortParam, mediaTab }: { query?: string | string[]; pageParam?: string | string[]; sortParam?: string | string[]; mediaTab?: boolean; user: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>> }) {
  const isAdmin = isOwnerAccount(user) || user.role === 'ADMIN'
  const hasAccess = hasPlatformAccess(user)

  const fanzaConfigured = Boolean(process.env.FANZA_API_ID?.trim() && process.env.FANZA_AFFILIATE_ID?.trim())

  const dugaAgentId = process.env.DUGA_AGENT_ID?.trim()
  const dugaCreditUrl = process.env.DUGA_APP_ID?.trim() && dugaAgentId
    ? 'https://click.duga.jp/aff/api/' + encodeURIComponent(dugaAgentId) + '-01'
    : undefined

  const term = typeof query === 'string' ? query.trim().slice(0, 120) : ''
  const requestedPage = typeof pageParam === 'string' ? Number(pageParam) : 1
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 && requestedPage < Math.floor(Number.MAX_SAFE_INTEGER / 50) ? requestedPage : 1
  const sort = sortParam === 'rating' || sortParam === 'newest' ? sortParam : 'views'
  const sources = [
    { name: 'Eporner', search: searchEporner },
    ...(fanzaConfigured ? [{ name: 'FANZA', search: searchFanza }] : []),
    ...(dugaCreditUrl ? [{ name: 'DUGA', search: searchDuga }] : []),
  ]
  const results: Video[] = []
  const unavailable: string[] = []
  let hasMore = false
  if (term && isAdmin && hasAccess && user.ageConsentGiven) {
    const request = new Request('http://localhost/?' + new URLSearchParams({ q: term, page: String(page), sort }))
    const responses = await Promise.allSettled(sources.map(async ({ name, search }) => {
      const response = await search(request)
      if (!response.ok) throw new Error('Provider unavailable')
      const { items, hasMore } = await response.json() as { items: Omit<Video, 'source'>[]; hasMore?: boolean }
      return { items: items.map(item => ({ ...item, source: name })), hasMore }
    }))
    const ranked = responses.flatMap((response, index) => {
      if (response.status === 'fulfilled') {
        hasMore ||= response.value.hasMore === true
        return response.value.items.map((video, rank) => ({ video, rank }))
      }
      unavailable.push(sources[index].name)
      return []
    })
    results.push(...ranked.sort((a, b) => a.rank - b.rank).map(({ video }) => video))
  }

  return <VideoSearchStudioClient key={JSON.stringify([term, page, user.id])} initialQuery={term} page={page} sort={sort} hasMore={hasMore} mediaTab={mediaTab} historyKey={'omni-video-history:' + user.id} results={results} unavailable={unavailable}
    dugaCreditUrl={isAdmin && hasAccess ? dugaCreditUrl : undefined}
    showAdultSources={isAdmin} hasAccess={hasAccess} ageConfirmed={user.ageConsentGiven} />
}
