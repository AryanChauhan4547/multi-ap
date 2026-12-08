'use client'

import { useState, useRef, useEffect, useSyncExternalStore, FormEvent, useMemo } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import {
  ArrowLeft,
  Bookmark,
  Compass,
  Eye,
  FileText,
  Globe,
  GraduationCap,
  Image as ImageIcon,
  Sparkles,
} from 'lucide-react'

import { consumeMediaStream } from '@/lib/media-stream'
import ChatMarkdown from '@/components/chat-markdown'
import type { ResearchMedia } from '@/lib/research-media'
import type { ResearchSource } from '@/lib/research-search'
import type { SourceCategory } from '@/lib/source-connectors'
import { auditCitationReferences } from '@/lib/research-citations'
import { researchDocx, researchMarkdown, researchSourcesCsv } from '@/lib/research-exports'
import { getResearchPlanLimit } from '@/lib/research-plan'
import {
  dedupeContextualMediaSections,
  extractContextualImageQueries,
  splitResearchReportSections,
  type ContextualMediaSection,
} from '@/lib/research-contextual-media'
import type {
  QuestionBriefingPack,
  QuestionIntelMode,
  ScopeSuggestion,
} from '@/lib/research-question-intel'
import { ResearchEvidencePanel, type SnapshotItem } from '@/components/ResearchEvidencePanel'
import { ResearchMediaExplorer } from '@/components/ResearchMediaExplorer'

import { ResearchHomeView } from './research/ResearchHomeView'
import { ResearchPlanningView } from './research/ResearchPlanningView'
import { ActiveResearchView } from './research/ActiveResearchView'
import { CompletedReportView } from './research/CompletedReportView'
import { InAppBrowserView } from './research/InAppBrowserView'
import {
  getHostname,
  parseDomainInput,
  type OnlineResultCategory,
  type ProviderDiagnostic,
  type ResearchDepth,
  type ResearchState,
  type SideImageItem,
  type WorkspaceMode,
  type WorkspaceTab,
} from './research/types'

const ImageSearchGallery = dynamic(
  () => import('@/components/media/ImageSearchGallery').then((mod) => mod.ImageSearchGallery),
  { ssr: false },
)

const subscribeToHydration = () => () => {}
const clientSnapshot = () => true
const serverSnapshot = () => false

function buildDeterministicObjectives(subject: string, depth: ResearchDepth): string[] {
  const conciseSubject =
    subject
      .replace(/^what does current evidence show about\s+/i, '')
      .replace(/^what is the impact of\s+/i, '')
      .replace(/^how does\s+/i, '')
      .split(/[,;:]/, 1)[0]
      .replace(/[?.!]+$/, '')
      .trim() || subject

  return [
    `Establish the scope and key concepts in ${conciseSubject}`,
    `Compare recent findings and authoritative sources about ${conciseSubject}`,
    `Identify disagreements, evidence limitations, and unresolved questions about ${conciseSubject}`,
    `Summarize practical implications and areas for further research about ${conciseSubject}`,
    `Check primary sources and distinguish measured results from interpretation about ${conciseSubject}`,
  ].slice(0, getResearchPlanLimit(depth))
}

export function ResearchWorkspace() {
  const isHydrated = useSyncExternalStore(subscribeToHydration, clientSnapshot, serverSnapshot)
  const [mode, setMode] = useState<WorkspaceMode>('research')
  const [browserInitialUrl, setBrowserInitialUrl] = useState<string | undefined>(undefined)

  const [models, setModels] = useState<Array<{ id: string; displayName: string; provider: { name: string } }>>([])
  const [sources, setSources] = useState<ResearchSource[]>([])
  const sourcesRef = useRef<ResearchSource[]>([])
  const [historyStatus, setHistoryStatus] = useState<'saving' | 'saved' | 'error' | null>(null)
  const [historyRefreshToken, setHistoryRefreshToken] = useState(0)
  const [recentSnapshots, setRecentSnapshots] = useState<SnapshotItem[]>([])
  const [providerDiagnostics, setProviderDiagnostics] = useState<ProviderDiagnostic[]>([])
  const [onlinePage, setOnlinePage] = useState(0)
  const [onlineResultCategory, setOnlineResultCategory] = useState<OnlineResultCategory>('all')
  const [onlineHasMore, setOnlineHasMore] = useState(false)
  const [loadingMoreOnline, setLoadingMoreOnline] = useState(false)

  const [media, setMedia] = useState<ResearchMedia[]>([])
  const [mediaProviders, setMediaProviders] = useState<{
    openverse: boolean
    wikimedia: boolean
    nasa: boolean
    met: boolean
    artic: boolean
    googleImages: boolean
    braveImages: boolean
    pinterest: boolean
    externalGoogleImages: boolean
    externalPinterest: boolean
    embeddedGoogleImages: boolean
  } | null>(null)
  const [loadingMoreMedia, setLoadingMoreMedia] = useState(false)
  const [mediaSearchError, setMediaSearchError] = useState('')
  const [mediaOffset, setMediaOffset] = useState(0)
  const [hasMoreMedia, setHasMoreMedia] = useState(true)

  const [topic, setTopic] = useState('')
  const [depth, setDepth] = useState<ResearchDepth>('standard')
  const [modelId, setModelId] = useState('')
  const [selectedCategories, setSelectedCategories] = useState<SourceCategory[]>([])
  const [includeVisuals, setIncludeVisuals] = useState(true)
  const [attachedFileName, setAttachedFileName] = useState('')
  const [attachedFileContext, setAttachedFileContext] = useState('')
  const [pastedLinks, setPastedLinks] = useState<string[]>([])

  // Improve Question Strategist state
  const [intelOpen, setIntelOpen] = useState(false)
  const [intelMode, setIntelMode] = useState<QuestionIntelMode>('clarity')
  const [intelPack, setIntelPack] = useState<QuestionBriefingPack | null>(null)
  const [intelLoading, setIntelLoading] = useState(false)
  const [intelError, setIntelError] = useState('')

  // Planning state
  const [planObjectives, setPlanObjectives] = useState<string[]>([])
  const [planOrigin, setPlanOrigin] = useState<'ai' | 'deterministic' | 'custom'>('deterministic')
  const [planGenerating, setPlanGenerating] = useState(false)
  const [planMessage, setPlanMessage] = useState('')
  const [planError, setPlanError] = useState('')

  // Advanced filters
  const [fromYear, setFromYear] = useState('')
  const [toYear, setToYear] = useState('')
  const [includeDomains, setIncludeDomains] = useState('')
  const [excludeDomains, setExcludeDomains] = useState('')
  const [searchLanguage, setSearchLanguage] = useState('')
  const [searchCountry, setSearchCountry] = useState('')

  // Legacy URL Browser Inspector utility
  const [browserUrl, setBrowserUrl] = useState('')
  const [browserAuthorized, setBrowserAuthorized] = useState(false)
  const [browserLoading, setBrowserLoading] = useState(false)
  const [browserError, setBrowserError] = useState('')
  const [browserScreenshot, setBrowserScreenshot] = useState('')
  const [browserResult, setBrowserResult] = useState<{
    url: string
    title: string
    excerpt: string
    runtime?: string
    fallbackReason?: string
    fetchedAt?: string
  } | null>(null)
  const [lastCheckedAt, setLastCheckedAt] = useState('')

  // Side images for Online Search & Active Research
  const [sideImages, setSideImages] = useState<SideImageItem[]>([])
  const [sideImagePage, setSideImagePage] = useState(1)
  const [sideImagesHasMore, setSideImagesHasMore] = useState(false)
  const [sideImagesLoading, setSideImagesLoading] = useState(false)
  const [sideImagesLoadingMore, setSideImagesLoadingMore] = useState(false)
  const [sideImagesQuery, setSideImagesQuery] = useState('')
  const [brokenOnlineImages, setBrokenOnlineImages] = useState<Record<string, boolean>>({})
  const sideImagesAbortRef = useRef<AbortController | null>(null)

  // Contextual report images
  const [contextualMediaSections, setContextualMediaSections] = useState<ContextualMediaSection[]>([])
  const [contextualMediaLoading, setContextualMediaLoading] = useState(false)
  const [brokenContextualMedia, setBrokenContextualMedia] = useState<Record<string, boolean>>({})
  const [imageExplorerQuery, setImageExplorerQuery] = useState('')

  const [state, setState] = useState<ResearchState>({
    phase: 'idle',
    currentIteration: 0,
    totalIterations: 0,
    message: '',
    findings: [],
    finalReport: '',
    error: null,
  })
  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>('report')
  const [utilityView, setUtilityView] = useState<'none' | 'browser' | 'snapshots'>('none')
  const [browserActivated, setBrowserActivated] = useState(false)

  useEffect(() => {
    if (mode === 'search') setBrowserActivated(true)
  }, [mode])
  const [copied, setCopied] = useState(false)
  const eventSourceRef = useRef<AbortController | null>(null)
  const reportRef = useRef<HTMLDivElement>(null)

  const reportSections = useMemo(() => splitResearchReportSections(state.finalReport), [state.finalReport])
  const citationAudit = useMemo(() => auditCitationReferences(state.finalReport, sources), [state.finalReport, sources])

  const researchTimeline = useMemo(
    () =>
      sources
        .map((source) => ({ source, date: source.publishedAt ? new Date(source.publishedAt) : null }))
        .filter((item): item is { source: ResearchSource; date: Date } => Boolean(item.date && Number.isFinite(item.date.getTime())))
        .sort((a, b) => a.date.getTime() - b.date.getTime())
        .slice(0, 60),
    [sources],
  )

  const publicationsByYear = useMemo(() => {
    const grouped = new Map<string, ResearchSource[]>()
    for (const { source, date } of researchTimeline) {
      const year = String(date.getUTCFullYear())
      grouped.set(year, [...(grouped.get(year) ?? []), source])
    }
    return [...grouped.entries()].map(([year, rows]) => ({ year, count: rows.length, sources: rows })).slice(-12)
  }, [researchTimeline])

  const contextualMediaByHeading = useMemo(
    () => new Map(contextualMediaSections.map((section) => [section.heading.toLocaleLowerCase(), section])),
    [contextualMediaSections],
  )

  const contextualMediaCount = useMemo(
    () => contextualMediaSections.reduce((sum, s) => sum + s.media.length, 0),
    [contextualMediaSections],
  )

  useEffect(() => {
    const abort = new AbortController()
    fetch('/api/models', { signal: abort.signal })
      .then((r) => r.json())
      .then((data) => setModels(data.models ?? []))
      .catch(() => {})
    fetch('/api/research/snapshots', { cache: 'no-store', signal: abort.signal })
      .then((r) => (r.ok ? r.json() : { snapshots: [] }))
      .then((data) => {
        if (Array.isArray(data.snapshots)) setRecentSnapshots(data.snapshots)
      })
      .catch(() => {})
    return () => {
      abort.abort()
      eventSourceRef.current?.abort()
      sideImagesAbortRef.current?.abort()
    }
  }, [historyRefreshToken])

  useEffect(() => {
    if (!includeVisuals || mode !== 'research' || state.phase !== 'complete' || !state.finalReport) {
      setContextualMediaSections([])
      setContextualMediaLoading(false)
      return
    }

    const queries = extractContextualImageQueries(state.finalReport, topic)
    if (!queries.length) {
      setContextualMediaSections([])
      setContextualMediaLoading(false)
      return
    }

    const controller = new AbortController()
    setContextualMediaLoading(true)
    setContextualMediaSections([])
    setBrokenContextualMedia({})

    void Promise.all(
      queries.map(async ({ heading, query }) => {
        try {
          const params = new URLSearchParams({
            q: query,
            expandedQueries: query,
            kind: 'image',
            limit: '4',
          })
          const response = await fetch(`/api/research/media?${params.toString()}`, { signal: controller.signal })
          if (!response.ok) return { heading, query, media: [] as ResearchMedia[] }
          const data = (await response.json()) as { media?: ResearchMedia[] }
          return { heading, query, media: Array.isArray(data.media) ? data.media : [] }
        } catch {
          return { heading, query, media: [] as ResearchMedia[] }
        }
      }),
    )
      .then((sections) => {
        if (!controller.signal.aborted) setContextualMediaSections(dedupeContextualMediaSections(sections))
      })
      .finally(() => {
        if (!controller.signal.aborted) setContextualMediaLoading(false)
      })

    return () => controller.abort()
  }, [includeVisuals, mode, state.phase, state.finalReport, topic])

  const resetFilters = () => {
    setFromYear('')
    setToYear('')
    setIncludeDomains('')
    setExcludeDomains('')
    setSearchLanguage('')
    setSearchCountry('')
  }

  const filterSummary = [
    fromYear || toYear ? `Years: ${fromYear || 'any'}–${toYear || 'any'}` : '',
    includeDomains.trim() ? `Include: ${includeDomains.trim()}` : '',
    excludeDomains.trim() ? `Exclude: ${excludeDomains.trim()}` : '',
    searchLanguage ? `Lang: ${searchLanguage}` : '',
    searchCountry ? `Region: ${searchCountry}` : '',
  ]
    .filter(Boolean)
    .join(' · ')

  const toggleCategory = (cat: SourceCategory) => {
    setSelectedCategories((prev) => (prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]))
  }

  const handleAttachFile = (file: File) => {
    const reader = new FileReader()
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result.slice(0, 1500) : ''
      setAttachedFileName(file.name)
      setAttachedFileContext(text)
    }
    reader.readAsText(file)
  }

  const openImproveQuestion = async (requestedMode?: QuestionIntelMode) => {
    const clean = topic.trim()
    if (!clean) return
    const nextMode = requestedMode ?? intelMode
    setIntelMode(nextMode)
    setIntelOpen(true)
    setIntelLoading(true)
    setIntelError('')

    try {
      const res = await fetch('/api/research/improve-question', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          question: clean,
          mode: nextMode,
          modelId: modelId || undefined,
        }),
      })
      const data = (await res.json()) as QuestionBriefingPack & { error?: string }
      if (!res.ok) throw new Error(data.error || 'Could not analyze research question.')
      setIntelPack(data)
    } catch (err) {
      setIntelError(err instanceof Error ? err.message : 'Question analysis failed.')
    } finally {
      setIntelLoading(false)
    }
  }

  const applyScopeSuggestion = (scope: ScopeSuggestion) => {
    if (scope.fromYear) setFromYear(scope.fromYear)
    if (scope.toYear) setToYear(scope.toYear)
    if (scope.includeDomains) setIncludeDomains(scope.includeDomains)
    if (scope.categories) setSelectedCategories(scope.categories)
  }

  const generateResearchPlan = async () => {
    const subject = topic.trim()
    if (!subject || planGenerating) return
    setPlanGenerating(true)
    setPlanMessage('')
    setPlanError('')
    try {
      const res = await fetch('/api/research/improve-question', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          question: subject,
          mode: 'full-plan',
          modelId: modelId || undefined,
        }),
      })
      const pack = (await res.json()) as QuestionBriefingPack & { error?: string }
      if (!res.ok) throw new Error(pack.error || 'Could not draft objectives.')
      const limit = getResearchPlanLimit(depth)
      setPlanObjectives(pack.objectives.slice(0, limit))
      setPlanOrigin(pack.provenance)
      setPlanMessage(
        pack.provenance === 'ai'
          ? 'Objectives generated with the configured text model.'
          : 'Plan drafted with the deterministic research strategist. Edit any objective below.',
      )
    } catch (error) {
      setPlanObjectives(buildDeterministicObjectives(subject, depth))
      setPlanOrigin('deterministic')
      setPlanError(error instanceof Error ? error.message : 'Could not generate objectives; using deterministic template.')
    } finally {
      setPlanGenerating(false)
    }
  }

  const enterPlanning = () => {
    const clean = topic.trim()
    if (!clean) return
    setUtilityView('none')
    setIntelOpen(false)
    if (planObjectives.length === 0) {
      setPlanObjectives(buildDeterministicObjectives(clean, depth))
      setPlanOrigin('deterministic')
    }
    setState((prev) => ({ ...prev, phase: 'planning', error: null }))
    void generateResearchPlan()
  }

  const buildResearchRequestBody = (requestPage = 0, overrideTopic?: string, overrideMode?: 'research' | 'search') => {
    const activeMode = overrideMode ?? mode
    const baseTopic = (overrideTopic ?? topic).trim()
    const linksNote = pastedLinks.length > 0 ? `\n\nReference links: ${pastedLinks.join(', ')}` : ''
    const fileNote = attachedFileContext ? `\n\nContext (${attachedFileName}): ${attachedFileContext.slice(0, 600)}` : ''
    const effectiveTopic = `${baseTopic}${fileNote}${linksNote}`

    const cleanObjectives = [...new Set(planObjectives.map((item) => item.trim()).filter(Boolean))].slice(
      0,
      getResearchPlanLimit(depth),
    )

    return {
      topic: effectiveTopic,
      modelId: modelId || undefined,
      depth,
      mode: activeMode,
      ...(activeMode === 'search' && requestPage > 0 ? { page: requestPage } : {}),
      ...(activeMode === 'research' && cleanObjectives.length > 0 ? { planItems: cleanObjectives } : {}),
      ...(selectedCategories.length > 0 ? { categories: selectedCategories } : {}),
      ...(fromYear || toYear || includeDomains.trim() || excludeDomains.trim() || searchLanguage || searchCountry
        ? {
            filters: {
              ...(fromYear ? { fromYear: Number(fromYear) } : {}),
              ...(toYear ? { toYear: Number(toYear) } : {}),
              ...(includeDomains.trim() ? { includeDomains: parseDomainInput(includeDomains) } : {}),
              ...(excludeDomains.trim() ? { excludeDomains: parseDomainInput(excludeDomains) } : {}),
              ...(searchLanguage ? { language: searchLanguage } : {}),
              ...(searchCountry ? { country: searchCountry } : {}),
            },
          }
        : {}),
    }
  }

  const fetchSideImages = async (query: string, pageNum: number, append: boolean) => {
    const cleanQ = query.trim()
    if (!cleanQ) return
    if (!append) {
      sideImagesAbortRef.current?.abort()
      const ctrl = new AbortController()
      sideImagesAbortRef.current = ctrl
      setSideImagesLoading(true)
      setSideImagesQuery(cleanQ)
      setSideImagePage(1)
    } else {
      setSideImagesLoadingMore(true)
    }

    try {
      const res = await fetch(
        `/api/media/image-search?q=${encodeURIComponent(cleanQ)}&page=${pageNum}&freshness=all`,
        { signal: sideImagesAbortRef.current?.signal },
      )
      const data = (await res.json().catch(() => ({}))) as {
        images?: SideImageItem[]
        page?: number
        hasMore?: boolean
      }
      if (!res.ok) return
      const incoming = Array.isArray(data.images) ? data.images : []
      setSideImages((prev) => {
        if (!append) return incoming
        const seen = new Set(prev.map((img) => img.fullUrl || img.url || img.id))
        const next = incoming.filter((img) => {
          const key = img.fullUrl || img.url || img.id
          if (!key || seen.has(key)) return false
          seen.add(key)
          return true
        })
        return [...prev, ...next]
      })
      setSideImagePage(data.page ?? pageNum)
      setSideImagesHasMore(Boolean(data.hasMore))
    } catch {
      // ignore
    } finally {
      setSideImagesLoading(false)
      setSideImagesLoadingMore(false)
    }
  }

  const handleStreamEvent = (data: Record<string, unknown>, activeMode: 'research' | 'search' = mode === 'search' ? 'search' : 'research') => {
    if (data.type === 'media' && Array.isArray(data.media)) {
      setMedia(data.media as ResearchMedia[])
      setMediaOffset(3)
      setHasMoreMedia(data.media.length > 0)
      if (data.providers && typeof data.providers === 'object') {
        setMediaProviders(data.providers as typeof mediaProviders)
      }
    }
    if (data.type === 'providerDiagnostics' && Array.isArray(data.providers)) {
      setProviderDiagnostics(data.providers as ProviderDiagnostic[])
      if (Number.isInteger(data.page)) setOnlinePage(Number(data.page))
    }
    if (Array.isArray(data.sources)) {
      const incoming = data.sources as ResearchSource[]
      if (activeMode === 'search' && Number(data.page) > 0) {
        const merged = new Map(sourcesRef.current.map((source) => [source.url, source]))
        for (const source of incoming) if (!merged.has(source.url)) merged.set(source.url, source)
        sourcesRef.current = [...merged.values()].map((source, index) => ({ ...source, id: index + 1 }))
        setSources(sourcesRef.current)
      } else {
        sourcesRef.current = incoming
        setSources(sourcesRef.current)
      }
      if (activeMode === 'search' && typeof data.hasMore === 'boolean') setOnlineHasMore(data.hasMore)
      if (activeMode === 'search' && Number.isInteger(data.page)) setOnlinePage(Number(data.page))
    }

    setState((prev) => {
      switch (data.type) {
        case 'phase':
          return {
            ...prev,
            currentIteration: Number(data.iteration ?? prev.currentIteration),
            totalIterations: Number(data.totalIterations ?? prev.totalIterations),
            message: String(data.message ?? prev.message),
          }
        case 'finding':
          return {
            ...prev,
            findings: [
              ...prev.findings,
              {
                iteration: Number(data.iteration ?? prev.findings.length + 1),
                query: String(data.query ?? ''),
                response: String(data.response ?? ''),
                subQuestions: Array.isArray(data.subQuestions) ? (data.subQuestions as string[]) : [],
              },
            ],
          }
        case 'complete':
          eventSourceRef.current = null
          return {
            ...prev,
            phase: 'complete',
            currentIteration: Number(data.iterations ?? prev.currentIteration),
            totalIterations: Number(data.iterations ?? prev.totalIterations),
            message: 'Research complete.',
            findings: Array.isArray(data.findings) ? (data.findings as ResearchState['findings']) : prev.findings,
            finalReport: String(data.report ?? ''),
          }
        case 'error':
          eventSourceRef.current = null
          return {
            ...prev,
            phase: 'error',
            error: String(data.message ?? 'Research failed'),
          }
        default:
          return prev
      }
    })

    if (data.type === 'complete') {
      setHistoryStatus('saving')
      const historySources = sourcesRef.current.slice(0, 30).map((source) => ({
        ...source,
        text: source.text.slice(0, 1800),
      }))
      void fetch('/api/research/snapshots', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          topic: topic.trim() || 'Untitled Research Run',
          mode: activeMode,
          depth,
          sources: historySources,
          finalReport: String(data.report ?? '').slice(0, 35_000),
          modelLabel: modelId || 'Evidence-Direct synthesis',
        }),
      })
        .then((response) => {
          if (!response.ok) throw new Error('Could not save research history.')
          setHistoryStatus('saved')
          setHistoryRefreshToken((value) => value + 1)
        })
        .catch(() => setHistoryStatus('error'))
      setLastCheckedAt(new Date().toLocaleTimeString())
    }
  }

  const executeResearchOrSearch = async (targetMode: 'research' | 'search' = mode === 'search' ? 'search' : 'research', overrideTopic?: string) => {
    const trimmedTopic = (overrideTopic ?? topic).trim()
    if (!trimmedTopic) return

    eventSourceRef.current?.abort()
    setUtilityView('none')
    setIntelOpen(false)
    setMode(targetMode)
    setState({
      phase: 'running',
      currentIteration: 0,
      totalIterations: 0,
      message: targetMode === 'search' ? 'Searching online sources…' : 'Starting research…',
      findings: [],
      finalReport: '',
      error: null,
    })
    setWorkspaceTab(targetMode === 'search' ? 'sources' : 'report')

    const abort = new AbortController()
    eventSourceRef.current = abort
    setSources([])
    sourcesRef.current = []
    setHistoryStatus(null)
    setProviderDiagnostics([])
    setOnlinePage(0)
    setOnlineResultCategory('all')
    setOnlineHasMore(false)
    setMediaSearchError('')
    setMedia([])
    setContextualMediaSections([])
    setMediaOffset(0)
    setSideImages([])
    if (targetMode === 'search' || includeVisuals) {
      void fetchSideImages(trimmedTopic, 1, false)
    }

    try {
      const response = await fetch('/api/research', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(buildResearchRequestBody(0, trimmedTopic, targetMode)),
        signal: abort.signal,
      })
      if (!response.ok) {
        const err = await response.json().catch(() => ({ error: 'Request failed' }))
        throw new Error(err.error || 'Request failed')
      }
      await consumeMediaStream(response, (evt) => handleStreamEvent(evt, targetMode))
    } catch (error) {
      if (abort.signal.aborted) return
      setState((prev) => ({
        ...prev,
        phase: 'error',
        error: error instanceof Error ? error.message : 'Failed to start research',
      }))
    }
  }

  const handleDirectSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    void executeResearchOrSearch(mode === 'search' ? 'search' : 'research')
  }

  const abortResearch = () => {
    eventSourceRef.current?.abort()
    eventSourceRef.current = null
    setState((prev) => ({ ...prev, phase: 'idle', message: 'Research cancelled.' }))
  }

  const loadMoreOnlineResults = async () => {
    if (mode !== 'search' || !onlineHasMore || loadingMoreOnline || !topic.trim()) return
    const nextPage = onlinePage + 1
    setLoadingMoreOnline(true)
    const abort = new AbortController()
    eventSourceRef.current = abort
    try {
      const response = await fetch('/api/research', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(buildResearchRequestBody(nextPage, undefined, 'search')),
        signal: abort.signal,
      })
      if (!response.ok) {
        const error = await response.json().catch(() => ({ error: 'More results could not be loaded.' }))
        throw new Error(error.error || 'More results could not be loaded.')
      }
      await consumeMediaStream(response, (evt) => handleStreamEvent(evt, 'search'))
    } catch (error) {
      if (!abort.signal.aborted) {
        setMediaSearchError(error instanceof Error ? error.message : 'More results could not be loaded.')
      }
    } finally {
      setLoadingMoreOnline(false)
    }
  }

  const loadMoreResearchMedia = async (kind: 'all' | 'image' | 'video') => {
    if (!topic.trim() || !hasMoreMedia || loadingMoreMedia) return
    setLoadingMoreMedia(true)
    setMediaSearchError('')
    try {
      const params = new URLSearchParams({
        q: topic.trim(),
        kind,
        limit: '16',
        offset: String(mediaOffset),
      })
      const response = await fetch(`/api/research/media?${params.toString()}`)
      const data = (await response.json().catch(() => ({}))) as {
        error?: string
        media?: ResearchMedia[]
        nextOffset?: number
        hasMore?: boolean
        providers?: typeof mediaProviders
      }
      if (!response.ok) throw new Error(data.error || 'More media could not be loaded.')
      const incoming = Array.isArray(data.media) ? data.media : []
      setMedia((previous) => {
        const seen = new Set(previous.map((item) => item.source || item.id))
        return [
          ...previous,
          ...incoming.filter((item) => {
            const key = item.source || item.id
            if (!key || seen.has(key)) return false
            seen.add(key)
            return true
          }),
        ]
      })
      setMediaOffset(data.nextOffset ?? mediaOffset + 3)
      setHasMoreMedia(Boolean(data.hasMore))
      if (data.providers) setMediaProviders(data.providers)
    } catch (error) {
      setMediaSearchError(error instanceof Error ? error.message : 'More media could not be loaded.')
    } finally {
      setLoadingMoreMedia(false)
    }
  }

  const inspectUrlWithBrowser = async () => {
    if (!browserUrl.trim() || !browserAuthorized || browserLoading) return
    setBrowserLoading(true)
    setBrowserError('')
    setBrowserResult(null)
    try {
      const res = await fetch('/api/agent/browser', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ url: browserUrl.trim(), authorized: true, captureScreenshot: true }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Browser inspection failed.')
      setBrowserScreenshot(typeof data.screenshotDataUrl === 'string' ? data.screenshotDataUrl : '')
      setBrowserResult({
        url: data.url,
        title: data.title || data.url,
        excerpt: data.excerpt || '',
        runtime: data.runtime,
        fallbackReason: data.fallbackReason,
        fetchedAt: data.fetchedAt,
      })
      setSources((prev) => {
        if (prev.some((s) => s.url === data.url)) return prev
        return [
          ...prev,
          {
            id: prev.length + 1,
            title: data.title || data.url,
            url: data.url,
            text: data.excerpt || '',
            origin: `${data.runtime || 'Browser Agent'} (untrusted webpage evidence)`,
            publishedAt: data.fetchedAt?.slice(0, 10),
          },
        ]
      })
      setLastCheckedAt(new Date().toLocaleTimeString())
      setBrowserUrl('')
    } catch (err) {
      setBrowserError(err instanceof Error ? err.message : 'Browser inspection failed.')
    } finally {
      setBrowserLoading(false)
    }
  }

  const startNewResearch = () => {
    sideImagesAbortRef.current?.abort()
    eventSourceRef.current?.abort()
    setMedia([])
    setSideImages([])
    setSources([])
    sourcesRef.current = []
    setPlanObjectives([])
    setUtilityView('none')
    setState({
      phase: 'idle',
      currentIteration: 0,
      totalIterations: 0,
      message: '',
      findings: [],
      finalReport: '',
      error: null,
    })
    setTopic('')
    setWorkspaceTab('report')
  }

  const prepareFollowUp = (query: string) => {
    const nextTopic = query.trim().slice(0, 500)
    if (!nextTopic) return
    setMode('research')
    setUtilityView('none')
    setTopic(nextTopic)
    setPlanObjectives(buildDeterministicObjectives(nextTopic, depth))
    setPlanOrigin('deterministic')
    setState({
      phase: 'planning',
      currentIteration: 0,
      totalIterations: 0,
      message: '',
      findings: [],
      finalReport: '',
      error: null,
    })
    void generateResearchPlan()
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const openInAppBrowser = (url: string) => {
    setUtilityView('none')
    setBrowserInitialUrl(url)
    setMode('search')
  }

  const restoreSnapshot = (snap: SnapshotItem) => {
    setUtilityView('none')
    setMode(snap.mode)
    setTopic(snap.topic)
    setSources(snap.sources)
    sourcesRef.current = snap.sources
    setState({
      phase: 'complete',
      currentIteration: 1,
      totalIterations: 1,
      message: `Restored snapshot from ${new Date(snap.createdAt).toLocaleString()}`,
      findings: [],
      finalReport: snap.finalReport,
      error: null,
    })
    setWorkspaceTab(snap.mode === 'search' ? 'sources' : 'report')
  }

  const copyReport = async () => {
    if (state.finalReport) {
      await navigator.clipboard.writeText(state.finalReport)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }

  const exportReport = (format: 'md' | 'json' | 'csv' | 'docx' | 'pdf' = 'md') => {
    if (!state.finalReport) return
    const bundle = {
      topic,
      report: state.finalReport,
      sources,
      audit: citationAudit,
      images: contextualMediaSections.flatMap((section) =>
        section.media.map((item) => ({
          title: item.title,
          source: item.source,
          url: item.url,
          fullUrl: item.fullUrl,
          license: item.license,
        })),
      ),
      exportedAt: new Date().toISOString(),
    }
    if (format === 'pdf') {
      const popup = window.open('', '_blank')
      if (!popup) return
      popup.opener = null
      const reportHtml =
        reportRef.current?.innerHTML ?? `<pre>${state.finalReport.replaceAll('&', '&amp;').replaceAll('<', '&lt;')}</pre>`
      const safeTitle = topic.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
      const refs = sources
        .map(
          (source) =>
            `<li>[${source.id}] ${source.authors?.join(', ') ?? ''} ${source.title} (${source.origin}) <a href="${source.url}">${source.url}</a>${source.doi ? ` DOI: ${source.doi}` : ''}</li>`,
        )
        .join('')
      popup.document.write(
        `<!doctype html><html><head><meta charset="utf-8"><title>${safeTitle}</title><style>body{font:12pt/1.6 Georgia,serif;color:#171717;max-width:850px;margin:48px auto;padding:0 28px}h1,h2,h3{font-family:Arial,sans-serif;line-height:1.25}p{margin:.6em 0}a{color:#1457a6;overflow-wrap:anywhere}img{max-width:100%;height:auto}table{border-collapse:collapse;width:100%;font-size:10pt}th,td{border:1px solid #bbb;padding:6px;text-align:left}blockquote{border-left:3px solid #999;padding-left:14px;color:#444}@media print{body{margin:0;max-width:none;padding:0}a{color:inherit;text-decoration:none}img{break-inside:avoid}tr{break-inside:avoid}}</style></head><body><h1>${safeTitle}</h1>${reportHtml}<h2>References</h2><ol>${refs}</ol><p><small>Citation check verifies reference-label integrity only, not factual claim accuracy.</small></p><script>window.onload=()=>window.print()</script></body></html>`,
      )
      popup.document.close()
      return
    }
    const data =
      format === 'md'
        ? researchMarkdown(bundle)
        : format === 'csv'
          ? researchSourcesCsv(sources)
          : format === 'docx'
            ? researchDocx(bundle)
            : new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json;charset=utf-8' })
    const blob =
      data instanceof Blob
        ? data
        : new Blob([data], { type: format === 'csv' ? 'text/csv;charset=utf-8' : 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `research-report-${Date.now()}.${format}`
    a.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  const activeModelName =
    models.find((m) => m.id === modelId)?.displayName || (models.length ? 'Auto model' : 'Evidence-Direct')

  return (
    <div
      className="flex min-h-screen flex-col bg-[var(--ds-bg)] text-[var(--ds-ink)]"
      data-section={mode === 'search' ? 'online-search' : 'research'}
    >
      {/* Clean Minimal Header */}
      <header className="sticky top-0 z-20 flex-shrink-0 border-b border-[var(--ds-line)] bg-[var(--ds-bg)]">
        <div className="mx-auto flex h-14 max-w-[1380px] items-center justify-between gap-2 px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <Link
              href="/workspace"
              className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-[var(--ds-ink-2)] transition-colors hover:bg-[var(--ds-hover)] hover:text-[var(--ds-ink)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Overview</span>
            </Link>
            <span className="hidden h-4 w-px bg-[var(--ds-line)] lg:block" aria-hidden="true" />
            <div className="hidden items-center gap-2 lg:flex">
              <GraduationCap className="h-4 w-4 text-[var(--ds-research)]" aria-hidden="true" />
              <h1 className="whitespace-nowrap text-sm font-semibold tracking-tight text-[var(--ds-ink)]">
                {mode === 'research' ? 'Deep Research' : 'Online Search'}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* 3-Mode Switcher: Deep Research | Online Search | Browser */}
            <div
              role="group"
              aria-label="Research mode"
              className="inline-flex items-center rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-0.5"
            >
              <button
                type="button"
                disabled={!isHydrated}
                aria-pressed={mode === 'research'}
                onClick={() => {
                  setMode('research')
                  setUtilityView('none')
                  if (state.phase === 'complete' && !state.finalReport) {
                    setState((prev) => ({ ...prev, phase: 'idle' }))
                  }
                }}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                  mode === 'research'
                    ? 'bg-[var(--ds-panel-elevated)] text-[var(--ds-ink)]'
                    : 'text-[var(--ds-ink-2)] hover:text-[var(--ds-ink)]'
                }`}
              >
                <Sparkles
                  className={`h-3 w-3 shrink-0 ${mode === 'research' ? 'text-[var(--ds-research)]' : 'text-[var(--ds-ink-3)]'}`}
                  aria-hidden="true"
                />
                <span>Deep Research</span>
              </button>
              <button
                type="button"
                disabled={!isHydrated}
                aria-pressed={mode === 'search'}
                onClick={() => {
                  setMode('search')
                  setUtilityView('none')
                  if (state.phase === 'planning') {
                    setState((prev) => ({ ...prev, phase: 'idle' }))
                  }
                }}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                  mode === 'search'
                    ? 'bg-[var(--ds-panel-elevated)] text-[var(--ds-ink)]'
                    : 'text-[var(--ds-ink-2)] hover:text-[var(--ds-ink)]'
                }`}
              >
                <Globe
                  className={`h-3 w-3 shrink-0 ${mode === 'search' ? 'text-[var(--ds-accent)]' : 'text-[var(--ds-ink-3)]'}`}
                  aria-hidden="true"
                />
                <span>Online Search</span>
              </button>
            </div>

            <button
              data-motion-id="MOTION-000288"
              type="button"
              onClick={() => setUtilityView((v) => (v === 'snapshots' ? 'none' : 'snapshots'))}
              title="Saved snapshots & watchlists"
              aria-label="History and watchlists"
              aria-pressed={utilityView === 'snapshots'}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2 text-xs font-medium transition-[transform,colors,background-color,border-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 active:scale-[0.97] xl:px-2.5 ${
                utilityView === 'snapshots'
                  ? 'border-[var(--ds-accent)] bg-[var(--ds-accent-soft)] text-[var(--ds-accent)]'
                  : 'border-[var(--ds-line)] bg-[var(--ds-panel)] text-[var(--ds-ink-2)] hover:text-[var(--ds-ink)]'
              }`}
            >
              <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden xl:inline">History</span>
            </button>

            <button
              type="button"
              onClick={() => setUtilityView((v) => (v === 'browser' ? 'none' : 'browser'))}
              title="Public URL Snapshot Inspector"
              aria-label="URL Inspector"
              aria-pressed={utilityView === 'browser'}
              className={`hidden h-8 items-center gap-1.5 rounded-lg border px-2 text-xs font-medium transition-colors sm:inline-flex xl:px-2.5 ${
                utilityView === 'browser'
                  ? 'border-[var(--ds-accent)] bg-[var(--ds-accent-soft)] text-[var(--ds-accent)]'
                  : 'border-[var(--ds-line)] bg-[var(--ds-panel)] text-[var(--ds-ink-2)] hover:text-[var(--ds-ink)]'
              }`}
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden xl:inline">Inspector</span>
            </button>
          </div>
        </div>
      </header>

      {/* Utility Views */}
      {utilityView === 'snapshots' && (
        <div className="omni-tab-enter mx-auto w-full max-w-[920px] flex-1 space-y-4 px-4 py-6 sm:px-6">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[var(--ds-ink)]">Saved Snapshots &amp; Watchlists</h2>
            <button
              type="button"
              onClick={() => setUtilityView('none')}
              className="text-xs font-medium text-[var(--ds-accent)] hover:underline"
            >
              Back to workspace
            </button>
          </div>
          <ResearchEvidencePanel
            sectionMode="snapshots-watchlists"
            refreshToken={historyRefreshToken}
            topic={topic}
            sources={sources}
            finalReport={state.finalReport}
            onRestoreSnapshot={restoreSnapshot}
          />
        </div>
      )}

      {utilityView === 'browser' && (
        <div className="omni-tab-enter mx-auto w-full max-w-[920px] flex-1 space-y-4 px-4 py-6 sm:px-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-[var(--ds-ink)]">
                URL Evidence Inspector (Public HTTPS Only)
              </h2>
              <p className="text-xs text-[var(--ds-ink-2)]">
                Capture a quick public webpage snapshot as evidence, or switch to Browser mode for full interactive browsing.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setUtilityView('none')}
              className="text-xs font-medium text-[var(--ds-accent)] hover:underline"
            >
              Back to workspace
            </button>
          </div>

          <div className="space-y-3 rounded-2xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-5">
            {lastCheckedAt && (
              <p className="text-[11px] text-[var(--ds-ink-3)]">Last checked: {lastCheckedAt}</p>
            )}
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="url"
                value={browserUrl}
                onChange={(e) => setBrowserUrl(e.target.value)}
                placeholder="https://en.wikipedia.org/wiki/TypeScript"
                className="h-9 flex-1 rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel-elevated)] px-3 text-xs text-[var(--ds-ink)] focus:border-[var(--ds-accent)] focus:outline-none"
                aria-label="Public HTTPS URL for browser agent"
              />
              <button
                type="button"
                onClick={() => void inspectUrlWithBrowser()}
                disabled={browserLoading || !browserAuthorized || !browserUrl.trim()}
                className="inline-flex h-9 items-center justify-center rounded-xl bg-[var(--ds-accent)] px-4 text-xs font-semibold text-white disabled:opacity-50"
              >
                {browserLoading ? 'Inspecting…' : 'Inspect URL'}
              </button>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[var(--ds-ink-2)]">
              <input
                type="checkbox"
                checked={browserAuthorized}
                onChange={(e) => setBrowserAuthorized(e.target.checked)}
                className="accent-[var(--ds-accent)]"
              />
              <span>I authorize inspecting this public HTTPS URL in an isolated headless browser.</span>
            </label>
            {browserError && <p role="alert" className="text-xs text-rose-500">{browserError}</p>}
            {browserResult && (
              <div className="space-y-2 rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel-elevated)] p-3.5">
                <a
                  href={browserResult.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-semibold text-[var(--ds-accent)] hover:underline"
                >
                  {browserResult.title}
                </a>
                <p className="whitespace-pre-wrap text-xs leading-5 text-[var(--ds-ink-2)]">
                  {browserResult.excerpt}
                </p>
              </div>
            )}
            {browserScreenshot && (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={browserScreenshot}
                alt="Chromium inspected page viewport"
                className="max-h-64 rounded-xl border border-[var(--ds-line)] object-contain"
              />
            )}
          </div>
        </div>
      )}

      {/* Main State-Driven Workspace */}
      {utilityView === 'none' && (
        <div data-motion-id="MOTION-000287" className="omni-tab-enter flex flex-1 flex-col">
          {/* ONLINE SEARCH: SAFARI-STYLE IN-APP BROWSER (kept mounted once activated to preserve session across workspace switching, suspended when hidden) */}
          {browserActivated && (
            <div className={mode === 'search' ? 'flex flex-1 flex-col' : 'hidden'}>
              <InAppBrowserView
                initialUrl={browserInitialUrl}
                suspended={mode !== 'search'}
                onStartDeepResearch={(title, sourceUrl) => {
                  if (sourceUrl && !pastedLinks.includes(sourceUrl)) {
                    setPastedLinks((prev) => [...prev, sourceUrl])
                  }
                  prepareFollowUp(title)
                }}
                onFindRelatedImages={(query) => {
                  setMode('search')
                  setOnlineResultCategory('images')
                  setTopic(query)
                  void executeResearchOrSearch('search', query)
                }}
                onBackToResearch={() => setMode('research')}
              />
            </div>
          )}

          {/* STATE 1: Deep Research Home */}
          {mode === 'research' && (state.phase === 'idle' || state.phase === 'error') && (
            <ResearchHomeView
              mode={mode}
              topic={topic}
              onTopicChange={setTopic}
              depth={depth}
              onDepthChange={setDepth}
              modelId={modelId}
              onModelIdChange={setModelId}
              models={models}
              selectedCategories={selectedCategories}
              onToggleCategory={toggleCategory}
              onSelectAllCategories={() => setSelectedCategories([])}
              onApplyRecommendedSources={(cats) => setSelectedCategories(cats)}
              fromYear={fromYear}
              toYear={toYear}
              includeDomains={includeDomains}
              excludeDomains={excludeDomains}
              searchLanguage={searchLanguage}
              searchCountry={searchCountry}
              includeVisuals={includeVisuals}
              onFromYearChange={setFromYear}
              onToYearChange={setToYear}
              onIncludeDomainsChange={setIncludeDomains}
              onExcludeDomainsChange={setExcludeDomains}
              onLanguageChange={setSearchLanguage}
              onCountryChange={setSearchCountry}
              onIncludeVisualsChange={setIncludeVisuals}
              onResetFilters={resetFilters}
              attachedFileName={attachedFileName}
              onAttachFile={handleAttachFile}
              onRemoveAttachment={() => {
                setAttachedFileName('')
                setAttachedFileContext('')
              }}
              pastedLinks={pastedLinks}
              onAddPastedLink={(url) => setPastedLinks((prev) => (prev.includes(url) ? prev : [...prev, url]))}
              onRemovePastedLink={(url) => setPastedLinks((prev) => prev.filter((u) => u !== url))}
              intelOpen={intelOpen}
              intelPack={intelPack}
              intelLoading={intelLoading}
              intelError={intelError}
              intelMode={intelMode}
              onOpenImproveQuestion={(m) => void openImproveQuestion(m)}
              onCloseImproveQuestion={() => setIntelOpen(false)}
              onApplyObjectivesFromIntel={(objs) => {
                setPlanObjectives(objs)
                setPlanOrigin(intelPack?.provenance ?? 'deterministic')
              }}
              onApplyScopeFromIntel={applyScopeSuggestion}
              onApplyCompletePlanFromIntel={(payload) => {
                setTopic(payload.question)
                setPlanObjectives(payload.objectives)
                setSelectedCategories(payload.categories)
                setPlanOrigin(payload.provenance)
                setIntelOpen(false)
                setState((prev) => ({ ...prev, phase: 'planning', error: null }))
              }}
              onEnterPlanning={enterPlanning}
              onSubmitDirect={handleDirectSubmit}
              recentSnapshots={recentSnapshots}
              onRestoreSnapshot={restoreSnapshot}
              error={state.error}
              isHydrated={isHydrated}
            />
          )}

          {/* STATE 2: Research Planning */}
          {mode === 'research' && state.phase === 'planning' && (
            <ResearchPlanningView
              topic={topic}
              onTopicChange={setTopic}
              objectives={planObjectives}
              onObjectivesChange={(next) => {
                setPlanObjectives(next)
                setPlanOrigin('custom')
              }}
              planOrigin={planOrigin}
              depth={depth}
              onDepthChange={setDepth}
              modelName={activeModelName}
              selectedCategories={selectedCategories}
              includeVisuals={includeVisuals}
              filterSummary={filterSummary}
              isGeneratingPlan={planGenerating}
              planMessage={planMessage}
              planError={planError}
              onRegeneratePlan={() => void generateResearchPlan()}
              onBackToHome={() => setState((prev) => ({ ...prev, phase: 'idle' }))}
              onStartResearch={() => void executeResearchOrSearch('research')}
            />
          )}

          {/* STATE 3: Active Research */}
          {mode === 'research' && state.phase === 'running' && (
            <ActiveResearchView
              topic={topic}
              depth={depth}
              state={state}
              sources={sources}
              media={media}
              sideImagesCount={sideImages.length}
              onCancel={abortResearch}
            />
          )}

          {/* STATE 4A: Completed Deep Research Report + Secondary Views */}
          {mode === 'research' && state.phase === 'complete' && (
            <>
              {workspaceTab === 'report' ? (
                <CompletedReportView
                  topic={topic}
                  depth={depth}
                  modelLabel={activeModelName}
                  state={state}
                  sources={sources}
                  reportSections={reportSections}
                  contextualMediaByHeading={contextualMediaByHeading}
                  contextualMediaLoading={contextualMediaLoading}
                  contextualMediaCount={contextualMediaCount}
                  brokenContextualMedia={brokenContextualMedia}
                  onBrokenContextualMedia={(src) =>
                    setBrokenContextualMedia((prev) => ({ ...prev, [src]: true }))
                  }
                  citationAudit={citationAudit}
                  reportRef={reportRef}
                  copied={copied}
                  historyStatus={historyStatus}
                  onCopy={() => void copyReport()}
                  onExport={exportReport}
                  onNewResearch={startNewResearch}
                  onFollowUp={prepareFollowUp}
                  onOpenTab={(tab, imgQuery) => {
                    if (imgQuery) setImageExplorerQuery(imgQuery)
                    setWorkspaceTab(tab)
                  }}
                />
              ) : (
                <div className="mx-auto w-full max-w-[1160px] flex-1 space-y-5 px-4 py-6 sm:px-6">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--ds-line)] pb-3">
                    <button
                      type="button"
                      onClick={() => setWorkspaceTab('report')}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ds-accent)] hover:underline"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Back to report</span>
                    </button>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          ['report', 'Report', FileText],
                          ['sources', 'Sources', Globe],
                          ['images', 'Images', ImageIcon],
                          ['data', 'Data', GraduationCap],
                          ['activity', 'Activity', Sparkles],
                        ] as const
                      ).map(([id, label]) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setWorkspaceTab(id)}
                          className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
                            workspaceTab === id
                              ? 'bg-[var(--ds-panel-elevated)] text-[var(--ds-ink)]'
                              : 'text-[var(--ds-ink-2)] hover:text-[var(--ds-ink)]'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {workspaceTab === 'sources' && (
                    <section className="space-y-4">
                      <h2 className="text-base font-semibold text-[var(--ds-ink)]">
                        Retrieved Sources ({sources.length})
                      </h2>
                      <ol className="divide-y divide-[var(--ds-line)] rounded-2xl border border-[var(--ds-line)] bg-[var(--ds-panel)] px-5">
                        {sources.map((source) => (
                          <li key={source.id} className="py-4">
                            <div className="flex items-center justify-between gap-2 text-xs text-[var(--ds-ink-3)]">
                              <div className="flex items-center gap-2">
                                <span className="font-mono font-semibold text-[var(--ds-accent)]">[{source.id}]</span>
                                <span>{source.origin}</span>
                                {source.publishedAt && <span>· {source.publishedAt.slice(0, 10)}</span>}
                                <span>· {getHostname(source.url)}</span>
                              </div>
                              <button
                                type="button"
                                onClick={() => openInAppBrowser(source.url)}
                                className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--ds-accent)] hover:underline"
                              >
                                <Compass className="h-3 w-3" />
                                <span>Open in Browser</span>
                              </button>
                            </div>
                            <a
                              href={source.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="mt-1 block text-sm font-semibold text-[var(--ds-ink)] hover:text-[var(--ds-accent)]"
                            >
                              {source.title}
                            </a>
                            <p className="mt-1.5 line-clamp-3 text-xs leading-5 text-[var(--ds-ink-2)]">
                              {source.text}
                            </p>
                          </li>
                        ))}
                      </ol>
                    </section>
                  )}

                  {workspaceTab === 'images' && (
                    <div className="space-y-4">
                      <section className="rounded-2xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-5">
                        <h2 className="mb-1 text-sm font-semibold text-[var(--ds-ink)]">Media Studio Image Search</h2>
                        <p className="mb-3 text-xs text-[var(--ds-ink-2)]">
                          Search the Media Studio image catalog, filters, and saved results.
                        </p>
                        <ImageSearchGallery
                          key={imageExplorerQuery || topic}
                          compact
                          initialQuery={imageExplorerQuery || topic}
                        />
                      </section>
                      <ResearchMediaExplorer
                        topic={topic}
                        media={media}
                        sources={sources.map((source) => ({
                          id: source.id,
                          title: source.title,
                          url: source.url,
                          snippet: source.text.slice(0, 280),
                          sourceName: source.origin,
                          type: source.category,
                        }))}
                        loadingMore={loadingMoreMedia}
                        hasMore={hasMoreMedia}
                        onLoadMore={(kind) => void loadMoreResearchMedia(kind)}
                        onInsertIntoReport={(markdown) =>
                          setState((previous) => ({
                            ...previous,
                            finalReport: `${previous.finalReport}${markdown}`,
                          }))
                        }
                        providers={mediaProviders}
                      />
                    </div>
                  )}

                  {workspaceTab === 'data' && (
                    <section className="space-y-4 rounded-2xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-5">
                      <h2 className="text-base font-semibold text-[var(--ds-ink)]">Data &amp; Publication Timeline</h2>
                      <div className="rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel-elevated)] p-4 text-sm">
                        <ChatMarkdown
                          content={
                            state.finalReport
                              .split('\n')
                              .filter((line) => line.includes('|'))
                              .join('\n') || 'No Markdown table was included in this report.'
                          }
                        />
                      </div>
                      {publicationsByYear.length > 1 && (
                        <div className="rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel-elevated)] p-4">
                          <h3 className="mb-3 text-xs font-semibold text-[var(--ds-ink)]">
                            Retrieved publications by year
                          </h3>
                          <div className="flex h-28 items-end gap-2 overflow-x-auto border-b border-[var(--ds-line)] px-1">
                            {publicationsByYear.map(({ year, count }) => {
                              const maxCount = Math.max(...publicationsByYear.map((item) => item.count))
                              return (
                                <div key={year} className="flex h-full min-w-8 flex-1 flex-col items-center justify-end gap-1">
                                  <span className="font-mono text-[10px] text-[var(--ds-ink-2)]">{count}</span>
                                  <span
                                    className="block w-full max-w-8 rounded-t-sm bg-[var(--ds-research)]"
                                    style={{ height: `${Math.max(8, Math.round((count / maxCount) * 76))}px` }}
                                  />
                                  <span className="font-mono text-[10px] text-[var(--ds-ink-3)]">{year}</span>
                                </div>
                              )
                            })}
                          </div>
                        </div>
                      )}
                    </section>
                  )}

                  {workspaceTab === 'activity' && (
                    <section className="space-y-4 rounded-2xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-5">
                      <h2 className="text-base font-semibold text-[var(--ds-ink)]">Research Activity &amp; Provider Outcomes</h2>
                      {state.findings.length > 0 && (
                        <ol className="space-y-3">
                          {state.findings.map((finding) => (
                            <li key={finding.iteration} className="rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel-elevated)] p-3.5">
                              <p className="text-xs font-semibold text-[var(--ds-ink)]">
                                Round {finding.iteration} · {finding.query}
                              </p>
                              <p className="mt-1 line-clamp-4 text-xs leading-5 text-[var(--ds-ink-2)]">
                                {finding.response}
                              </p>
                            </li>
                          ))}
                        </ol>
                      )}
                      {providerDiagnostics.length > 0 && (
                        <ul className="divide-y divide-[var(--ds-line)]">
                          {providerDiagnostics.map((provider) => (
                            <li key={provider.id} className="flex items-center justify-between py-2 text-xs">
                              <span className="font-medium text-[var(--ds-ink)]">{provider.name}</span>
                              <span className="font-mono text-[var(--ds-ink-2)]">
                                {provider.status.replace('_', ' ')} · {provider.resultCount} results
                                {provider.elapsedMs === null ? '' : ` · ${provider.elapsedMs} ms`}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  )
}
