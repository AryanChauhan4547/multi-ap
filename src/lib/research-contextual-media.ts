import type { ResearchMedia } from './research-media'

export interface ContextualMediaSection {
  heading: string
  query: string
  media: ResearchMedia[]
}

export interface ResearchReportSection {
  heading: string | null
  markdown: string
}

/** Split report Markdown at real H2/H3 headings, leaving fenced code intact. */
export function splitResearchReportSections(report: string): ResearchReportSection[] {
  const sections: ResearchReportSection[] = []
  let heading: string | null = null
  let lines: string[] = []
  let fence: string | null = null

  const flush = () => {
    const markdown = lines.join('\n').trim()
    if (markdown) sections.push({ heading, markdown })
    lines = []
  }

  for (const line of report.split('\n')) {
    const fenceMatch = /^\s*(`{3,}|~{3,})/.exec(line)
    if (fenceMatch) {
      const marker = fenceMatch[1][0]
      if (!fence) fence = marker
      else if (fence === marker) fence = null
      lines.push(line)
      continue
    }

    const match = !fence && /^(#{2,3})\s+(.+?)\s*#*\s*$/.exec(line.trim())
    if (match) {
      flush()
      heading = match[2].replace(/[`*_]/g, '').trim().replace(/\s+/g, ' ')
    }
    lines.push(line)
  }
  flush()
  return sections
}

const GENERIC_HEADINGS = new Set([
  'abstract',
  'background',
  'conclusion',
  'conclusions',
  'executive summary',
  'introduction',
  'limitations',
  'references',
  'summary',
])

export function extractContextualImageQueries(report: string, topic: string, limit = 3): Array<{ heading: string; query: string }> {
  if (!Number.isInteger(limit) || limit < 1) return []
  const baseTopic = topic.trim().replace(/\s+/g, ' ').slice(0, 100)
  if (!baseTopic) return []
  const headings = new Set<string>()
  for (const line of report.split('\n')) {
    const match = /^#{2,3}\s+(.+?)\s*#*\s*$/.exec(line.trim())
    if (!match) continue
    const heading = match[1].replace(/[`*_]/g, '').trim().replace(/\s+/g, ' ').slice(0, 80)
    if (!heading || GENERIC_HEADINGS.has(heading.toLowerCase())) continue
    headings.add(heading)
    if (headings.size >= limit) break
  }
  return [...headings].map((heading) => ({
    heading,
    query: `${baseTopic} ${heading}`.slice(0, 140),
  }))
}

function isSafeHttpsUrl(value: string): boolean {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !url.username && !url.password
  } catch {
    return false
  }
}

/** Keep only real image results with safe preview/source URLs, once per source. */
export function dedupeContextualMediaSections(sections: ContextualMediaSection[]): ContextualMediaSection[] {
  const seen = new Set<string>()
  return sections.map((section) => ({
    ...section,
    media: section.media.filter((item) => {
      if (item.kind !== 'image' || !isSafeHttpsUrl(item.url) || !isSafeHttpsUrl(item.source)) return false
      const key = item.source || item.fullUrl || item.url
      if (seen.has(key)) return false
      seen.add(key)
      return true
    }),
  })).filter((section) => section.media.length > 0)
}
