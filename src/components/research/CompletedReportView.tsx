'use client'

import { useEffect, useRef, useState, type FormEvent, type RefObject } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { usePresenceState } from '@/lib/motion/presence'
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  X,
} from 'lucide-react'
import ChatMarkdown from '@/components/chat-markdown'
import { BookFlip } from '@/components/motion/effects/BookFlip'
import { PaperFoldTransition } from '@/components/motion/transitions/PaperFoldTransition'
import type { ResearchSource } from '@/lib/research-search'
import type { ContextualMediaSection } from '@/lib/research-contextual-media'
import { extractReportCitationPassages } from '@/lib/research-claim-links'
import type { CitationAudit } from '@/lib/research-citations'
import { DEPTH_OPTIONS, getHostname, type ResearchDepth, type ResearchState, type WorkspaceTab } from './types'

interface CompletedReportViewProps {
  topic: string
  depth: ResearchDepth
  modelLabel: string
  state: ResearchState
  sources: ResearchSource[]
  reportSections: Array<{ heading: string | null; markdown: string }>
  contextualMediaByHeading: Map<string, ContextualMediaSection>
  contextualMediaLoading: boolean
  contextualMediaCount: number
  brokenContextualMedia: Record<string, boolean>
  onBrokenContextualMedia: (source: string) => void
  citationAudit: CitationAudit
  reportRef: RefObject<HTMLDivElement | null>
  copied: boolean
  historyStatus: 'saving' | 'saved' | 'error' | null
  onCopy: () => void
  onExport: (format: 'md' | 'json' | 'csv' | 'docx' | 'pdf') => void
  onNewResearch: () => void
  onFollowUp: (query: string) => void
  onOpenTab: (tab: WorkspaceTab, imageQuery?: string) => void
}

export function CompletedReportView({
  topic,
  depth,
  modelLabel,
  state,
  sources,
  reportSections,
  contextualMediaByHeading,
  contextualMediaLoading,
  contextualMediaCount,
  brokenContextualMedia,
  onBrokenContextualMedia,
  citationAudit,
  reportRef,
  copied,
  historyStatus,
  onCopy,
  onExport,
  onNewResearch,
  onFollowUp,
  onOpenTab,
}: CompletedReportViewProps) {
  const { effectiveQuality } = useMotion()
  const isStatic = effectiveQuality === 'static'

  const [outlineOpen, setOutlineOpen] = useState(true)
  const [selectedSource, setSelectedSource] = useState<ResearchSource | null>(null)
  const [lastSelectedSource, setLastSelectedSource] = useState<ResearchSource | null>(null)
  const [followUpInput, setFollowUpInput] = useState('')
  const [presentationMode, setPresentationMode] = useState(false)
  const [exportMenuOpen, setExportMenuOpen] = useState(false)
  const exportMenuRef = useRef<HTMLDivElement>(null)

  const drawerPresence = usePresenceState(Boolean(selectedSource), 210)
  const exportPresence = usePresenceState(exportMenuOpen, 180)
  const displayedSource = selectedSource ?? lastSelectedSource

  useEffect(() => {
    if (!exportMenuOpen) return
    const handleOutside = (event: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(event.target as Node)) {
        setExportMenuOpen(false)
      }
    }
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setExportMenuOpen(false)
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleKey)
    }
  }, [exportMenuOpen])

  const selectSource = (source: ResearchSource | null) => {
    if (source) setLastSelectedSource(source)
    setSelectedSource(source)
  }

  const headings = reportSections.filter((s) => s.heading)
  const passages = displayedSource
    ? extractReportCitationPassages(state.finalReport, [displayedSource])
    : []

  const suggestedFollowUps = state.findings.flatMap((f) => f.subQuestions).slice(0, 4)

  const handleFollowUpSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!followUpInput.trim()) return
    onFollowUp(followUpInput.trim())
    setFollowUpInput('')
  }

  return (
    <div className="mx-auto w-full max-w-[1380px] flex-1 px-4 py-6 sm:px-6">
      <div
        className={`grid items-start gap-6 ${
          outlineOpen && drawerPresence.rendered
            ? 'xl:grid-cols-[220px_minmax(0,1fr)_340px] lg:grid-cols-[200px_minmax(0,1fr)]'
            : outlineOpen
              ? 'lg:grid-cols-[220px_minmax(0,1fr)]'
              : drawerPresence.rendered
                ? 'lg:grid-cols-[minmax(0,1fr)_340px]'
                : 'grid-cols-1'
        }`}
      >
        {/* LEFT: Collapsible Outline & Navigation */}
        {outlineOpen ? (
          <aside className="hidden lg:sticky lg:top-20 lg:block lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto lg:pr-2">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ds-ink-3)]">
                Outline
              </span>
              <button
                type="button"
                onClick={() => setOutlineOpen(false)}
                title="Distraction-free reading mode"
                aria-label="Collapse outline"
                className="rounded-md p-1 text-[var(--ds-ink-3)] hover:bg-[var(--ds-hover)] hover:text-[var(--ds-ink)]"
              >
                <PanelLeftClose className="h-3.5 w-3.5" />
              </button>
            </div>

            {headings.length > 0 && (
              <ol className="space-y-1 border-b border-[var(--ds-line)] pb-4">
                {reportSections.map((section, idx) =>
                  section.heading ? (
                    <li key={idx}>
                      <a
                        href={`#report-section-${idx}`}
                        className="block rounded-md px-2 py-1.5 text-xs leading-4 text-[var(--ds-ink-2)] transition-colors hover:bg-[var(--ds-hover)] hover:text-[var(--ds-ink)]"
                      >
                        {section.heading}
                      </a>
                    </li>
                  ) : null,
                )}
              </ol>
            )}

            <div className="mt-4 space-y-1">
              <p className="px-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--ds-ink-3)]">
                Views
              </p>
              <button
                type="button"
                onClick={() => onOpenTab('sources')}
                className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-xs text-[var(--ds-ink-2)] hover:bg-[var(--ds-hover)] hover:text-[var(--ds-ink)]"
              >
                <span>All Sources</span>
                <span className="font-mono text-[11px] text-[var(--ds-ink-3)]">{sources.length}</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenTab('images', topic)}
                className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-xs text-[var(--ds-ink-2)] hover:bg-[var(--ds-hover)] hover:text-[var(--ds-ink)]"
              >
                <span>Media &amp; Images</span>
                <span className="font-mono text-[11px] text-[var(--ds-ink-3)]">{contextualMediaCount}</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenTab('data')}
                className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-xs text-[var(--ds-ink-2)] hover:bg-[var(--ds-hover)] hover:text-[var(--ds-ink)]"
              >
                <span>Data &amp; Timeline</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenTab('activity')}
                className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-xs text-[var(--ds-ink-2)] hover:bg-[var(--ds-hover)] hover:text-[var(--ds-ink)]"
              >
                <span>Research Activity</span>
              </button>
            </div>
          </aside>
        ) : (
          <div className="hidden lg:block lg:fixed lg:left-6 lg:top-20 lg:z-20">
            <button
              type="button"
              onClick={() => setOutlineOpen(true)}
              title="Show document outline"
              aria-label="Expand outline"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel)] text-[var(--ds-ink-2)] hover:text-[var(--ds-ink)]"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* CENTER: Editorial Report Document */}
        <article className="mx-auto w-full max-w-[740px] min-w-0">
          {/* Report Header */}
          <header className="border-b border-[var(--ds-line)] pb-5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ds-ink-3)]">
              <div className="flex flex-wrap items-center gap-2">
                <span>{DEPTH_OPTIONS.find((o) => o.value === depth)?.shortLabel}</span>
                <span>·</span>
                <span>{modelLabel}</span>
                <span>·</span>
                <span>
                  <span className="font-mono tabular-nums">{sources.length}</span> sources
                </span>
                {historyStatus === 'saved' && <span>· Saved</span>}
              </div>

              <div className="flex items-center gap-1.5">
                {reportSections.length > 1 && (
                  <button
                    type="button"
                    data-motion-id="MOTION-000167"
                    onClick={() => setPresentationMode((p) => !p)}
                    aria-pressed={presentationMode}
                    title="Optional Book Flip presentation mode (never replaces standard reading)"
                    className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-all duration-150 ease-[cubic-bezier(0.34,1.56,0.64,1)] active:scale-[0.95] motion-reduce:transform-none ${
                      presentationMode
                        ? 'border-[var(--ds-accent)] bg-[var(--ds-active)] text-[var(--ds-ink)]'
                        : 'border-[var(--ds-line)] bg-[var(--ds-panel)] text-[var(--ds-ink-2)] hover:text-[var(--ds-ink)]'
                    }`}
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    <span>{presentationMode ? 'Standard View' : 'Book Mode'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onCopy}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel)] px-2.5 text-xs font-medium text-[var(--ds-ink-2)] transition-transform duration-150 hover:text-[var(--ds-ink)] active:scale-[0.96] motion-reduce:transform-none"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-[var(--ds-success)]" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
                <div ref={exportMenuRef} data-motion-id="MOTION-000169" className="relative">
                  <button
                    type="button"
                    onClick={() => setExportMenuOpen((o) => !o)}
                    aria-expanded={exportMenuOpen}
                    aria-haspopup="menu"
                    className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel)] px-2.5 text-xs font-medium text-[var(--ds-ink-2)] transition-all duration-150 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:text-[var(--ds-ink)] active:scale-[0.96] motion-reduce:transform-none"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Export</span>
                    <ChevronDown
                      className={`h-3 w-3 transition-transform duration-200 ${exportMenuOpen ? 'rotate-180' : ''}`}
                    />
                  </button>
                  {exportPresence.rendered && (
                    <div
                      role="menu"
                      aria-label="Report export formats"
                      className={`origin-top-right absolute right-0 z-30 mt-1.5 w-48 rounded-xl border border-[var(--ds-line-strong)] bg-[var(--ds-panel)] p-1 shadow-xl transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                        exportPresence.phase === 'entered'
                          ? 'translate-y-0 scale-100 opacity-100'
                          : 'pointer-events-none -translate-y-1.5 scale-95 opacity-0'
                      }`}
                    >
                      {([
                        ['md', 'Markdown (.md)'],
                        ['docx', 'Word (.docx)'],
                        ['pdf', 'Print / Save PDF'],
                        ['csv', 'Sources (.csv)'],
                        ['json', 'Bundle (.json)'],
                      ] as const).map(([format, label], idx) => (
                        <button
                          key={format}
                          type="button"
                          role="menuitem"
                          style={!isStatic ? { animationDelay: `${idx * 25}ms` } : undefined}
                          onClick={() => {
                            setExportMenuOpen(false)
                            onExport(format)
                          }}
                          className={`block w-full rounded-lg px-3 py-2 text-left text-xs text-[var(--ds-ink)] transition-colors hover:bg-[var(--ds-hover)] ${
                            !isStatic ? 'omni-card-stagger' : ''
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={onNewResearch}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--ds-accent)] px-3 text-xs font-semibold text-white hover:bg-[var(--ds-accent-hover)]"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>New</span>
                </button>
              </div>
            </div>

            <h1 className="mt-3 text-2xl font-semibold leading-tight tracking-tight text-[var(--ds-ink)] sm:text-[28px]">
              {topic || 'Research Report'}
            </h1>
          </header>

          {/* Report Body + Contextual Images (or Optional BookFlip Presentation) */}
          <PaperFoldTransition open={presentationMode || reportSections.length > 0}>
          <div
            ref={reportRef}
            key={presentationMode ? 'report-book-mode' : 'report-document-mode'}
            data-motion-id="MOTION-000167"
            className={`py-6 text-[var(--ds-ink)] [&_table]:my-4 [&_table]:w-full [&_table]:border-collapse [&_th]:border [&_th]:border-[var(--ds-line)] [&_th]:bg-[var(--ds-panel)] [&_th]:px-3 [&_th]:py-2 [&_th]:text-left [&_th]:text-xs [&_th]:font-semibold [&_td]:border [&_td]:border-[var(--ds-line)] [&_td]:px-3 [&_td]:py-2 [&_td]:text-xs ${
              !isStatic ? 'omni-tab-enter' : ''
            }`}
          >
            {presentationMode && reportSections.length > 1 ? (
              <BookFlip
                pages={reportSections.map((section, index) => ({
                  id: `report-page-${index}`,
                  label: `Section ${index + 1}`,
                  title: section.heading ?? (topic || 'Overview'),
                  content: <ChatMarkdown content={section.markdown} />,
                }))}
              />
            ) : (
            <div className="space-y-8">
              {reportSections.map((section, index) => {
                const contextual = section.heading
                  ? contextualMediaByHeading.get(section.heading.toLocaleLowerCase())
                  : undefined
                return (
                  <section
                    key={`${section.heading ?? 'lead'}-${index}`}
                    id={`report-section-${index}`}
                    className="scroll-mt-24 space-y-4"
                  >
                    <ChatMarkdown content={section.markdown} />

                    {section.heading && (contextual || contextualMediaLoading) && (
                      <div className="space-y-3 rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-4">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-medium text-[var(--ds-ink-2)]">
                            Visual context · {section.heading}
                          </p>
                          <button
                            type="button"
                            onClick={() => onOpenTab('images', contextual?.query ?? `${topic} ${section.heading}`)}
                            className="text-xs font-medium text-[var(--ds-accent)] hover:underline"
                          >
                            More images
                          </button>
                        </div>
                        {contextualMediaLoading && !contextual && (
                          <p role="status" className="text-xs text-[var(--ds-ink-3)]">
                            Retrieving attributed images…
                          </p>
                        )}
                        {contextual && (
                          <div className="grid gap-3 sm:grid-cols-2">
                            {contextual.media.slice(0, 2).map((item) =>
                              brokenContextualMedia[item.source] ? null : (
                                <figure
                                  key={item.source}
                                  className="overflow-hidden rounded-lg border border-[var(--ds-line)] bg-[var(--ds-bg)]"
                                >
                                  <a
                                    href={item.source}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="block aspect-video bg-[var(--ds-panel-elevated)]"
                                  >
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                      src={item.url}
                                      alt={item.title}
                                      loading="lazy"
                                      referrerPolicy="no-referrer"
                                      onError={() => onBrokenContextualMedia(item.source)}
                                      className="h-full w-full object-contain"
                                    />
                                  </a>
                                  <figcaption className="space-y-0.5 border-t border-[var(--ds-line)] px-3 py-2 text-[11px]">
                                    <p className="line-clamp-1 font-medium text-[var(--ds-ink)]">{item.title}</p>
                                    <p className="text-[var(--ds-ink-3)]">
                                      {item.sourceLabel}
                                      {item.license ? ` · ${item.license}` : ''}
                                    </p>
                                  </figcaption>
                                </figure>
                              ),
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </section>
                )
              })}
            </div>
            )}
          </div>
          </PaperFoldTransition>

          {/* Citation Integrity & Clickable Citations */}
          <div className="space-y-3 border-t border-[var(--ds-line)] pt-5">
            <div
              role="status"
              aria-live="polite"
              className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                citationAudit.unknownReferences.length
                  ? 'border-amber-500/30 bg-amber-500/10 text-amber-400'
                  : 'border-[var(--ds-line)] bg-[var(--ds-panel)] text-[var(--ds-ink-2)]'
              }`}
            >
              <span className="font-semibold text-[var(--ds-ink)]">Citation check: </span>
              {citationAudit.linkedReferences.length} linked to retrieved records
              {citationAudit.unknownReferences.length > 0 && (
                <span>
                  {' '}
                  · {citationAudit.unknownReferences.length} unresolved:{' '}
                  {citationAudit.unknownReferences.map((id) => `[${id}]`).join(', ')}
                </span>
              )}
              <span className="text-[var(--ds-ink-3)]"> · Verifies label integrity only, not factual accuracy.</span>
            </div>

            {sources.length > 0 && (
              <div>
                <p className="mb-2 text-xs font-medium text-[var(--ds-ink-3)]">
                  Click any citation to inspect source &amp; passage context
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {sources.map((s) => {
                    const isSelected = selectedSource?.id === s.id
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => selectSource(isSelected ? null : s)}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs transition-all duration-150 active:scale-[0.96] motion-reduce:transform-none ${
                          isSelected
                            ? 'border-[var(--ds-accent)] bg-[var(--ds-accent-soft)] text-[var(--ds-accent)]'
                            : 'border-[var(--ds-line)] bg-[var(--ds-panel)] text-[var(--ds-ink-2)] hover:border-[var(--ds-line-strong)] hover:text-[var(--ds-ink)]'
                        }`}
                      >
                        <span className="font-mono font-semibold">[{s.id}]</span>
                        <span className="max-w-[180px] truncate">{getHostname(s.url)}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Follow-up Research Composer */}
          <section className="mt-8 border-t border-[var(--ds-line)] pt-6" aria-label="Follow-up research">
            <h3 className="text-sm font-semibold text-[var(--ds-ink)]">Ask a follow-up</h3>
            {suggestedFollowUps.length > 0 && (
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {suggestedFollowUps.map((sq, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => onFollowUp(sq)}
                    className="rounded-full border border-[var(--ds-line)] bg-[var(--ds-panel)] px-3 py-1 text-xs text-[var(--ds-ink-2)] hover:border-[var(--ds-accent)] hover:text-[var(--ds-ink)]"
                  >
                    {sq}
                  </button>
                ))}
              </div>
            )}
            <form onSubmit={handleFollowUpSubmit} className="mt-3 flex gap-2">
              <input
                type="text"
                value={followUpInput}
                onChange={(e) => setFollowUpInput(e.target.value)}
                placeholder="Investigate a follow-up angle from this report…"
                aria-label="Follow-up research question"
                className="h-10 flex-1 rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] px-3.5 text-sm text-[var(--ds-ink)] placeholder:text-[var(--ds-ink-3)] focus:border-[var(--ds-accent)] focus:outline-none"
              />
              <button
                type="submit"
                disabled={!followUpInput.trim()}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[var(--ds-accent)] px-4 text-xs font-semibold text-white hover:bg-[var(--ds-accent-hover)] disabled:opacity-45"
              >
                <span>Follow up</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </form>
          </section>
        </article>

        {/* RIGHT: On-Demand Contextual Source Inspector */}
        {drawerPresence.rendered && displayedSource && (
          <aside
            aria-label="Contextual Source Inspector"
            data-motion-id="MOTION-000168"
            className={`rounded-2xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-4 transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto ${
              drawerPresence.phase === 'entered'
                ? 'translate-x-0 scale-100 opacity-100'
                : 'pointer-events-none translate-x-4 scale-[0.98] opacity-0'
            }`}
          >
            <div className="flex items-start justify-between gap-2 border-b border-[var(--ds-line)] pb-3">
              <div>
                <span className="font-mono text-xs font-semibold text-[var(--ds-accent)]">
                  Source [{displayedSource.id}]
                </span>
                <h3 className="mt-1 text-sm font-semibold leading-snug text-[var(--ds-ink)]">
                  {displayedSource.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => selectSource(null)}
                aria-label="Close source inspector"
                className="rounded-md p-1 text-[var(--ds-ink-3)] hover:bg-[var(--ds-hover)] hover:text-[var(--ds-ink)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 space-y-2 text-xs text-[var(--ds-ink-2)]">
              <p>
                <span className="text-[var(--ds-ink-3)]">Origin: </span>
                {displayedSource.origin}
              </p>
              {displayedSource.publishedAt && (
                <p>
                  <span className="text-[var(--ds-ink-3)]">Published: </span>
                  {displayedSource.publishedAt}
                </p>
              )}
              {displayedSource.authors && displayedSource.authors.length > 0 && (
                <p>
                  <span className="text-[var(--ds-ink-3)]">Authors: </span>
                  {displayedSource.authors.slice(0, 4).join(', ')}
                </p>
              )}
              {displayedSource.doi && (
                <p className="font-mono text-[11px]">
                  <span className="font-sans text-[var(--ds-ink-3)]">DOI: </span>
                  {displayedSource.doi}
                </p>
              )}
              <a
                href={displayedSource.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-[var(--ds-accent)] hover:underline"
              >
                <span>Open original record</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>

            {passages.length > 0 && (
              <div className="mt-4 border-t border-[var(--ds-line)] pt-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ds-ink-3)]">
                  Cited in report
                </p>
                <ul className="mt-2 space-y-2">
                  {passages.slice(0, 3).map((p, idx) => (
                    <li
                      key={idx}
                      className="rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-elevated)] p-2.5 text-xs leading-5 text-[var(--ds-ink-2)]"
                    >
                      {p.text
                        .replace(/\|\s*-{3,}\s*/g, '')
                        .replace(/\|\s*/g, ' · ')
                        .replace(/^\s*·\s*|\s*·\s*$/g, '')
                        .replace(/\s{2,}/g, ' ')
                        .trim()}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="mt-4 border-t border-[var(--ds-line)] pt-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ds-ink-3)]">
                Retrieved Excerpt
              </p>
              <p className="mt-1.5 whitespace-pre-wrap text-xs leading-5 text-[var(--ds-ink-2)]">
                {displayedSource.text || 'No excerpt text provided by connector.'}
              </p>
            </div>
          </aside>
        )}
      </div>
    </div>
  )
}
