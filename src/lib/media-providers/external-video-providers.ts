export type ProviderIntegrationType = 'api' | 'search' | 'authorized_playback' | 'link_only'

export type LinkOnlyVideoProvider = {
  id: string
  name: string
  websiteUrl: string
  searchUrlPattern?: string
  category: string
  regionAvailability: string
  integrationType: 'link_only'
  availabilityStatus: 'reachable' | 'region_dependent'
  attribution: string | null
  verifiedOn: string
  /** Exact hosts observed serving the provider homepage during verification. */
  allowedHosts: readonly string[]
}

/**
 * Official homepages were opened on 2026-11-29. Search URL patterns are only
 * present where the homepage's own GET form action and query-field name were
 * confirmed. These records never represent OmniAI search results or playback.
 */
export const linkOnlyVideoProviders: readonly LinkOnlyVideoProvider[] = [
  {
    id: 'pornhub', name: 'Pornhub', websiteUrl: 'https://www.pornhub.com/',
    category: 'Adult video platform', regionAvailability: 'Region and age restrictions are controlled by the provider and local law.',
    integrationType: 'link_only', availabilityStatus: 'region_dependent', attribution: null,
    verifiedOn: '2026-11-29', allowedHosts: ['www.pornhub.com'],
  },
  {
    id: 'xvideos', name: 'XVideos', websiteUrl: 'https://www.xvideos.com/',
    searchUrlPattern: 'https://www.xvideos.com/?k={query}', category: 'Adult video platform',
    regionAvailability: 'Region and age restrictions are controlled by the provider and local law.',
    integrationType: 'link_only', availabilityStatus: 'reachable', attribution: null,
    verifiedOn: '2026-11-29', allowedHosts: ['www.xvideos.com'],
  },
  {
    id: 'redtube', name: 'RedTube', websiteUrl: 'https://www.redtube.com/',
    category: 'Adult video platform', regionAvailability: 'Provider displayed an age-law access restriction in one observed US state; availability varies by region.',
    integrationType: 'link_only', availabilityStatus: 'region_dependent', attribution: null,
    verifiedOn: '2026-11-29', allowedHosts: ['www.redtube.com'],
  },
  {
    id: 'youporn', name: 'YouPorn', websiteUrl: 'https://www.youporn.com/',
    searchUrlPattern: 'https://www.youporn.com/search/?query={query}', category: 'Adult video platform',
    regionAvailability: 'Region and age restrictions are controlled by the provider and local law.',
    integrationType: 'link_only', availabilityStatus: 'region_dependent', attribution: null,
    verifiedOn: '2026-11-29', allowedHosts: ['www.youporn.com'],
  },
  {
    id: 'tube8', name: 'Tube8', websiteUrl: 'https://www.tube8.com/',
    searchUrlPattern: 'https://www.tube8.es/searches.html?q={query}', category: 'Adult video platform',
    regionAvailability: 'Homepage redirected to a localized regional domain during verification; provider controls local availability and age checks.',
    integrationType: 'link_only', availabilityStatus: 'region_dependent', attribution: null,
    verifiedOn: '2026-11-29', allowedHosts: ['www.tube8.com', 'www.tube8.es'],
  },
  {
    id: 'tnaflix', name: 'TNAFlix', websiteUrl: 'https://www.tnaflix.com/',
    searchUrlPattern: 'https://www.tnaflix.com/search?what={query}', category: 'Adult video platform',
    regionAvailability: 'Region and age restrictions are controlled by the provider and local law.',
    integrationType: 'link_only', availabilityStatus: 'reachable', attribution: null,
    verifiedOn: '2026-11-29', allowedHosts: ['www.tnaflix.com'],
  },
  {
    id: 'xnxx', name: 'XNXX', websiteUrl: 'https://www.xnxx.com/',
    searchUrlPattern: 'https://www.xnxx.com/?k={query}', category: 'Adult video platform',
    regionAvailability: 'Region and age restrictions are controlled by the provider and local law.',
    integrationType: 'link_only', availabilityStatus: 'reachable', attribution: null,
    verifiedOn: '2026-11-29', allowedHosts: ['www.xnxx.com'],
  },
  {
    id: 'drtuber', name: 'DrTuber', websiteUrl: 'https://www.drtuber.com/',
    searchUrlPattern: 'https://www.drtuber.desi/search?search_query={query}&search_type=videos', category: 'Adult video platform',
    regionAvailability: 'Homepage redirected to the provider-branded .desi domain during verification; region availability remains provider-controlled.',
    integrationType: 'link_only', availabilityStatus: 'region_dependent', attribution: null,
    verifiedOn: '2026-11-29', allowedHosts: ['www.drtuber.com', 'www.drtuber.desi'],
  },
  {
    id: 'beeg', name: 'Beeg', websiteUrl: 'https://beeg.com/',
    category: 'Adult video platform', regionAvailability: 'Region and age restrictions are controlled by the provider and local law.',
    integrationType: 'link_only', availabilityStatus: 'reachable', attribution: null,
    verifiedOn: '2026-11-29', allowedHosts: ['beeg.com'],
  },
  {
    id: 'porn-com', name: 'Porn.com', websiteUrl: 'https://www.porn.com/',
    category: 'Adult video platform', regionAvailability: 'Region and age restrictions are controlled by the provider and local law.',
    integrationType: 'link_only', availabilityStatus: 'reachable', attribution: null,
    verifiedOn: '2026-11-29', allowedHosts: ['www.porn.com'],
  },
  {
    id: 'brazzers', name: 'Brazzers', websiteUrl: 'https://www.brazzers.com/',
    category: 'Adult studio', regionAvailability: 'Subscription, age, and regional restrictions are controlled by the provider.',
    integrationType: 'link_only', availabilityStatus: 'reachable', attribution: null,
    verifiedOn: '2026-11-29', allowedHosts: ['www.brazzers.com'],
  },
  {
    id: 'reality-kings', name: 'Reality Kings', websiteUrl: 'https://www.realitykings.com/',
    category: 'Adult studio', regionAvailability: 'Subscription, age, and regional restrictions are controlled by the provider.',
    integrationType: 'link_only', availabilityStatus: 'reachable', attribution: null,
    verifiedOn: '2026-11-29', allowedHosts: ['www.realitykings.com'],
  },
  {
    id: 'digital-playground', name: 'Digital Playground', websiteUrl: 'https://www.digitalplayground.com/',
    category: 'Adult studio', regionAvailability: 'Subscription, age, and regional restrictions are controlled by the provider.',
    integrationType: 'link_only', availabilityStatus: 'reachable', attribution: null,
    verifiedOn: '2026-11-29', allowedHosts: ['www.digitalplayground.com'],
  },
  {
    id: 'evil-angel', name: 'Evil Angel', websiteUrl: 'https://www.evilangel.com/',
    category: 'Adult studio', regionAvailability: 'Subscription, age, and regional restrictions are controlled by the provider.',
    integrationType: 'link_only', availabilityStatus: 'reachable', attribution: null,
    verifiedOn: '2026-11-29', allowedHosts: ['www.evilangel.com'],
  },
  {
    id: 'wicked-pictures', name: 'Wicked Pictures', websiteUrl: 'https://www.wicked.com/',
    category: 'Adult studio', regionAvailability: 'Subscription, age, and regional restrictions are controlled by the provider.',
    integrationType: 'link_only', availabilityStatus: 'reachable', attribution: null,
    verifiedOn: '2026-11-29', allowedHosts: ['www.wicked.com'],
  },
  {
    id: 'adult-time', name: 'Adult Time', websiteUrl: 'https://www.adulttime.com/',
    category: 'Adult studio', regionAvailability: 'Subscription, age, and regional restrictions are controlled by the provider.',
    integrationType: 'link_only', availabilityStatus: 'reachable', attribution: null,
    verifiedOn: '2026-11-29', allowedHosts: ['www.adulttime.com'],
  },
  {
    id: 'pure-taboo', name: 'Pure Taboo', websiteUrl: 'https://www.puretaboo.com/',
    category: 'Adult studio', regionAvailability: 'Subscription, age, and regional restrictions are controlled by the provider.',
    integrationType: 'link_only', availabilityStatus: 'reachable', attribution: null,
    verifiedOn: '2026-11-29', allowedHosts: ['www.puretaboo.com'],
  },
  {
    id: 'teamskeet', name: 'TeamSkeet', websiteUrl: 'https://www.teamskeet.com/',
    category: 'Adult studio', regionAvailability: 'Subscription, age, and regional restrictions are controlled by the provider.',
    integrationType: 'link_only', availabilityStatus: 'reachable', attribution: null,
    verifiedOn: '2026-11-29', allowedHosts: ['www.teamskeet.com'],
  },
  {
    id: 'bangbros', name: 'BangBros', websiteUrl: 'https://bangbros.com/',
    category: 'Adult studio', regionAvailability: 'Subscription, age, and regional restrictions are controlled by the provider.',
    integrationType: 'link_only', availabilityStatus: 'reachable', attribution: null,
    verifiedOn: '2026-11-29', allowedHosts: ['bangbros.com'],
  },
  {
    id: 'mofos', name: 'Mofos', websiteUrl: 'https://www.mofos.com/',
    category: 'Adult studio', regionAvailability: 'Subscription, age, and regional restrictions are controlled by the provider.',
    integrationType: 'link_only', availabilityStatus: 'reachable', attribution: null,
    verifiedOn: '2026-11-29', allowedHosts: ['www.mofos.com'],
  },
  {
    id: '21naturals', name: '21Naturals', websiteUrl: 'https://www.21naturals.com/',
    category: 'Adult studio', regionAvailability: 'Subscription, age, and regional restrictions are controlled by the provider.',
    integrationType: 'link_only', availabilityStatus: 'reachable', attribution: null,
    verifiedOn: '2026-11-29', allowedHosts: ['www.21naturals.com'],
  },
]

export function validateProviderUrl(provider: LinkOnlyVideoProvider, rawUrl: string): string | null {
  try {
    const url = new URL(rawUrl)
    if (url.protocol !== 'https:' || url.username || url.password || !provider.allowedHosts.includes(url.hostname)) return null
    return url.href
  } catch {
    return null
  }
}

export function providerSearchUrl(provider: LinkOnlyVideoProvider, query: string): string | null {
  if (!provider.searchUrlPattern || !query.trim() || query.length > 120) return null
  const candidate = provider.searchUrlPattern.replace('{query}', encodeURIComponent(query.trim()))
  return validateProviderUrl(provider, candidate)
}
