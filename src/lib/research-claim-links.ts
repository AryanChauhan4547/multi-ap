export interface ClaimLinkSource {
  id: number
  title: string
  url: string
  origin: string
  publishedAt?: string
  license?: string
  authors?: string[]
  doi?: string
}

export interface ReportCitationPassage {
  text: string
  references: ClaimLinkSource[]
  unresolvedReferenceIds: number[]
}

export interface SourceMetadataCoverage {
  sourceCount: number
  distinctDomains: number
  withPublicationDate: number
  withAuthors: number
  withDoi: number
  withLicense: number
}

/** Describes available citation metadata only; it is not a source trust or claim support score. */
export function summarizeSourceMetadataCoverage(sources: Array<Pick<ClaimLinkSource, 'url' | 'publishedAt' | 'authors' | 'doi' | 'license'>>): SourceMetadataCoverage {
  const domains = new Set<string>()
  for (const source of sources) {
    try { domains.add(new URL(source.url).hostname.toLowerCase().replace(/^www\./, '')) } catch { /* malformed URLs do not contribute a domain */ }
  }
  return {
    sourceCount: sources.length,
    distinctDomains: domains.size,
    withPublicationDate: sources.filter((source) => Boolean(source.publishedAt && Number.isFinite(Date.parse(source.publishedAt)))).length,
    withAuthors: sources.filter((source) => Boolean(source.authors?.some((author) => author.trim()))).length,
    withDoi: sources.filter((source) => Boolean(source.doi?.trim())).length,
    withLicense: sources.filter((source) => Boolean(source.license?.trim())).length,
  }
}

/** Links report passages to records by their actual IDs; this does not assess evidence quality. */
export function extractReportCitationPassages(
  report: string,
  sources: ClaimLinkSource[],
  limit = 40,
): ReportCitationPassage[] {
  if (!Number.isInteger(limit) || limit < 1) return []

  const sourceById = new Map(sources.map((source) => [source.id, source]))
  const referenceSection = /^#{1,3}\s+(?:references|bibliography|sources)\b/im.exec(report)
  const reportBody = referenceSection ? report.slice(0, referenceSection.index) : report
  const passages: ReportCitationPassage[] = []

  for (const block of reportBody.split(/\n\s*\n/)) {
    const text = block.trim().replace(/^#{1,6}\s+/, '').slice(0, 600)
    if (!text) continue

    const ids = new Set<number>()
    for (const match of text.matchAll(/\[(\d+)\]/g)) {
      const id = Number(match[1])
      if (Number.isSafeInteger(id) && id > 0) ids.add(id)
    }
    if (!ids.size) continue

    const sortedIds = [...ids].sort((a, b) => a - b)
    passages.push({
      text,
      references: sortedIds.flatMap((id) => {
        const source = sourceById.get(id)
        return source ? [source] : []
      }),
      unresolvedReferenceIds: sortedIds.filter((id) => !sourceById.has(id)),
    })
    if (passages.length >= limit) break
  }

  return passages
}
