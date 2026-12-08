export interface ResearchSourceFilterInput {
  fromYear?: number
  toYear?: number
  includeDomains?: string[]
  excludeDomains?: string[]
  /** Passed to Brave only; other connectors do not implement locale targeting. */
  language?: string
  /** Passed to Brave only; other connectors do not implement country targeting. */
  country?: string
}

interface FilterableResearchSource {
  url: string
  publishedAt?: string
}

function matchesDomain(hostname: string, domain: string) {
  return hostname === domain || hostname.endsWith(`.${domain}`)
}

/** Applies source-domain and publication-year limits to normalized source results. */
export function applyResearchSourceFilters<T extends FilterableResearchSource>(
  sources: T[],
  filters: ResearchSourceFilterInput = {},
): T[] {
  const includeDomains = (filters.includeDomains ?? []).map((domain) => domain.trim().toLowerCase()).filter(Boolean)
  const excludeDomains = (filters.excludeDomains ?? []).map((domain) => domain.trim().toLowerCase()).filter(Boolean)
  return sources.filter((source) => {
    let hostname: string
    try {
      hostname = new URL(source.url).hostname.toLowerCase().replace(/^www\./, '')
    } catch {
      return false
    }
    if (includeDomains.length && !includeDomains.some((domain) => matchesDomain(hostname, domain))) return false
    if (excludeDomains.some((domain) => matchesDomain(hostname, domain))) return false

    if (filters.fromYear !== undefined || filters.toYear !== undefined) {
      const yearMatch = source.publishedAt?.match(/\b(\d{4})\b/)
      const year = yearMatch ? Number(yearMatch[1]) : NaN
      if (!Number.isInteger(year)) return false
      if (filters.fromYear !== undefined && year < filters.fromYear) return false
      if (filters.toYear !== undefined && year > filters.toYear) return false
    }
    return true
  })
}
