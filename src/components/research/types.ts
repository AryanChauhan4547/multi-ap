import type { ResearchSource } from '@/lib/research-search'
import type { SourceCategory } from '@/lib/source-connectors'

export type WorkspaceMode = 'research' | 'search'
export type ResearchDepth = 'quick' | 'standard' | 'deep' | 'exhaustive'
export type OnlineResultCategory = 'all' | 'web' | 'images' | 'videos' | 'news' | 'academic' | 'documents'
export type WorkspaceTab = 'report' | 'sources' | 'images' | 'data' | 'activity' | 'browser' | 'snapshots'

export interface SideImageItem {
  id: string
  title: string
  url: string
  fullUrl: string
  thumbUrl: string
  source: string
  domain: string
  width: number
  height: number
}

export interface ResearchFinding {
  iteration: number
  query: string
  response: string
  subQuestions: string[]
}

export interface ResearchState {
  phase: 'idle' | 'planning' | 'running' | 'complete' | 'error'
  currentIteration: number
  totalIterations: number
  message: string
  findings: ResearchFinding[]
  finalReport: string
  error: string | null
}

export interface ProviderDiagnostic {
  id: string
  name: string
  status: 'success' | 'empty' | 'error' | 'awaiting_credentials'
  elapsedMs: number | null
  resultCount: number
  cacheStatus?: 'hit' | 'miss'
}

export interface PlanObjective {
  id: string
  text: string
}

export const DEPTH_OPTIONS: Array<{
  value: ResearchDepth
  label: string
  shortLabel: string
  description: string
}> = [
  { value: 'quick', label: 'Quick (2 iterations)', shortLabel: 'Quick', description: 'Fast overview · 2 rounds' },
  { value: 'standard', label: 'Standard (3 iterations)', shortLabel: 'Standard', description: 'Balanced depth · 3 rounds' },
  { value: 'deep', label: 'Deep (4 iterations)', shortLabel: 'Deep', description: 'Comprehensive · 4 rounds' },
  { value: 'exhaustive', label: 'Exhaustive (up to 6 iterations)', shortLabel: 'Exhaustive', description: 'Wider query expansion · up to 6 rounds' },
]

export const SOURCE_FILTERS: Array<{
  id: SourceCategory
  label: string
  detail: string
}> = [
  { id: 'web', label: 'Web', detail: 'General web search indexes' },
  { id: 'encyclopedia', label: 'Wikipedia', detail: 'Encyclopedia reference articles' },
  { id: 'knowledge-graph', label: 'Wikidata', detail: 'Structured knowledge graph entities' },
  { id: 'academic', label: 'Academic (OpenAlex / Crossref)', detail: 'Peer-reviewed papers & DOIs' },
  { id: 'biomedical', label: 'Biomedical (PubMed / PMC)', detail: 'Biomedical & clinical literature' },
  { id: 'preprints', label: 'arXiv', detail: 'Physics, CS & math preprints' },
  { id: 'news', label: 'Tech News', detail: 'Recent technology & industry news' },
  { id: 'media', label: 'Wikimedia Media', detail: 'Open-license images & illustrations' },
  { id: 'video', label: 'General Videos (YouTube)', detail: 'Public YouTube metadata (separate from protected catalog)' },
  { id: 'books', label: 'Books', detail: 'Open books & monographs' },
  { id: 'archive', label: 'Archive', detail: 'Internet Archive & historical documents' },
  { id: 'domain-index', label: 'Domain Audit Pool', detail: 'Curated user-selected & audited domains' },
]

export const SOURCE_CATEGORY_GROUPS: Array<{
  label: string
  ids: SourceCategory[]
}> = [
  { label: 'Web & reference', ids: ['web', 'encyclopedia', 'knowledge-graph'] },
  { label: 'Academic & scientific', ids: ['academic', 'biomedical', 'preprints'] },
  { label: 'News', ids: ['news'] },
  { label: 'Images', ids: ['media'] },
  { label: 'General-purpose videos', ids: ['video'] },
  { label: 'Documents', ids: ['books', 'archive'] },
  { label: 'User-selected websites', ids: ['domain-index'] },
]

export const parseDomainInput = (value: string) =>
  [...new Set(value.split(/[\n,]+/).map((domain) => domain.trim().toLowerCase()).filter(Boolean))]

export function isDocumentSource(source: ResearchSource): boolean {
  if (['books', 'archive', 'preprints', 'biomedical'].includes(source.category ?? '')) return true
  try {
    return /\.(pdf|docx?|pptx?|xlsx?)(?:$|[?#])/i.test(new URL(source.url).pathname + new URL(source.url).search)
  } catch {
    return /\.(pdf|docx?|pptx?|xlsx?)(?:$|[?#])/i.test(source.url)
  }
}

export function matchesOnlineCategory(
  source: ResearchSource,
  category: Exclude<OnlineResultCategory, 'all' | 'images'>,
): boolean {
  if (category === 'videos') return source.category === 'video'
  if (category === 'news') return source.category === 'news'
  if (category === 'academic') return ['academic', 'biomedical', 'preprints'].includes(source.category ?? '')
  if (category === 'documents') return isDocumentSource(source)
  if (category === 'web') {
    return (
      !['video', 'news', 'academic', 'biomedical', 'preprints', 'books', 'archive'].includes(source.category ?? '') &&
      !isDocumentSource(source)
    )
  }
  return true
}

export function getDocumentExtension(url: string): string {
  const match = url.match(/\.(pdf|docx?|pptx?|xlsx?)(?:$|[?#])/i)
  return match ? match[1].toUpperCase() : 'DOC'
}

export function getHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}
