export interface CitationSource {
  id: number
}

export interface CitationAudit {
  linkedReferences: number[]
  unknownReferences: number[]
  uncitedSources: number[]
}

/** Checks numbered report references against the source records actually retrieved. */
export function auditCitationReferences(report: string, sources: CitationSource[]): CitationAudit {
  const known = new Set(sources.map((source) => source.id))
  const mentioned = new Set<number>()
  for (const match of report.matchAll(/\[(\d+)\]/g)) {
    const id = Number(match[1])
    if (Number.isSafeInteger(id) && id > 0) mentioned.add(id)
  }

  const linkedReferences = [...mentioned].filter((id) => known.has(id)).sort((a, b) => a - b)
  const unknownReferences = [...mentioned].filter((id) => !known.has(id)).sort((a, b) => a - b)
  const uncitedSources = [...known].filter((id) => !mentioned.has(id)).sort((a, b) => a - b)
  return { linkedReferences, unknownReferences, uncitedSources }
}
