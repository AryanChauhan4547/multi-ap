'use client'

import { lazy, Suspense, useEffect, useRef, useState, type FormEvent } from 'react'
import { InlineAutoEnhance } from '@/components/prompt-intelligence/InlineAutoEnhance'
import {
  ArrowRight,
  ChevronRight,
  Clock,
  FileText,
  Globe,
  Link2,
  Loader2,
  Paperclip,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import type { SourceCategory } from '@/lib/source-connectors'
import type { SnapshotItem } from '@/components/ResearchEvidencePanel'
import type { QuestionBriefingPack, QuestionIntelMode, ScopeSuggestion } from '@/lib/research-question-intel'
import { FiltersPopover, SourcesPopover } from './ResearchPopovers'
import { ImproveQuestionPanel } from './ImproveQuestionPanel'
import { PaperFoldTransition } from '@/components/motion/transitions/PaperFoldTransition'
import { useMotion } from '@/providers/MotionProvider'
import { DEPTH_OPTIONS, type ResearchDepth, type WorkspaceMode } from './types'

const ProceduralInkDiffusion = lazy(() =>
  import('@/components/motion/webgl/ProceduralInkDiffusion').then((m) => ({
    default: m.ProceduralInkDiffusion,
  })),
)

interface ResearchHomeViewProps {
  mode: WorkspaceMode
  topic: string
  onTopicChange: (value: string) => void
  depth: ResearchDepth
  onDepthChange: (depth: ResearchDepth) => void
  modelId: string
  onModelIdChange: (id: string) => void
  models: Array<{ id: string; displayName: string; provider: { name: string } }>
  selectedCategories: SourceCategory[]
  onToggleCategory: (cat: SourceCategory) => void
  onSelectAllCategories: () => void
  onApplyRecommendedSources: (cats: SourceCategory[]) => void
  fromYear: string
  toYear: string
  includeDomains: string
  excludeDomains: string
  searchLanguage: string
  searchCountry: string
  includeVisuals: boolean
  onFromYearChange: (v: string) => void
  onToYearChange: (v: string) => void
  onIncludeDomainsChange: (v: string) => void
  onExcludeDomainsChange: (v: string) => void
  onLanguageChange: (v: string) => void
  onCountryChange: (v: string) => void
  onIncludeVisualsChange: (v: boolean) => void
  onResetFilters: () => void
  attachedFileName: string
  onAttachFile: (file: File) => void
  onRemoveAttachment: () => void
  pastedLinks: string[]
  onAddPastedLink: (url: string) => void
  onRemovePastedLink: (url: string) => void
  // Improve Question strategist props
  intelOpen: boolean
  intelPack: QuestionBriefingPack | null
  intelLoading: boolean
  intelError: string
  intelMode: QuestionIntelMode
  onOpenImproveQuestion: (mode?: QuestionIntelMode) => void
  onCloseImproveQuestion: () => void
  onApplyObjectivesFromIntel: (objectives: string[]) => void
  onApplyScopeFromIntel: (scope: ScopeSuggestion) => void
  onApplyCompletePlanFromIntel: (payload: {
    question: string
    objectives: string[]
    categories: SourceCategory[]
    provenance: 'ai' | 'deterministic'
  }) => void
  onEnterPlanning: () => void
  onSubmitDirect: (e: FormEvent<HTMLFormElement>) => void
  recentSnapshots: SnapshotItem[]
  onRestoreSnapshot: (snap: SnapshotItem) => void
  onDeleteSnapshot?: (id: string) => void
  error: string | null
  isHydrated: boolean
}

const RESEARCH_TEMPLATES: Array<{
  label: string
  prompt: string
  categories: SourceCategory[]
  depth: ResearchDepth
}> = [
  {
    label: 'Literature review',
    prompt: 'What does peer-reviewed evidence establish on GLP-1 receptor agonists for cardiovascular outcomes, including trial limitations?',
    categories: ['biomedical', 'academic', 'preprints'],
    depth: 'deep',
  },
  {
    label: 'Tech investigation',
    prompt: 'Compare retrieval-augmented generation vs long-context fine-tuning for enterprise QA on latency, accuracy, and operational cost.',
    categories: ['academic', 'preprints', 'web'],
    depth: 'standard',
  },
  {
    label: 'Market analysis',
    prompt: 'Analyze enterprise adoption, pricing models, and competitive dynamics in AI code review tools from 2023 to 2026.',
    categories: ['web', 'news', 'academic'],
    depth: 'standard',
  },
  {
    label: 'Policy analysis',
    prompt: 'Compare EU AI Act high-risk compliance obligations against US federal AI governance frameworks for model deployers.',
    categories: ['web', 'news', 'encyclopedia'],
    depth: 'deep',
  },
  {
    label: 'Fact-checking',
    prompt: 'Verify primary resource estimates for breaking 2048-bit RSA with fault-tolerant quantum computers and timeline consensus.',
    categories: ['academic', 'preprints', 'web'],
    depth: 'standard',
  },
]

const SEARCH_SUGGESTIONS = [
  'WebGPU adoption across major browsers 2025',
  'OpenAlex vs Crossref citation metadata coverage',
  'Latest IPCC synthesis report key findings',
  'Rust async runtime benchmarks Tokio vs Smol',
]

export function ResearchHomeView({
  mode,
  topic,
  onTopicChange,
  depth,
  onDepthChange,
  modelId,
  onModelIdChange,
  models,
  selectedCategories,
  onToggleCategory,
  onSelectAllCategories,
  onApplyRecommendedSources,
  fromYear,
  toYear,
  includeDomains,
  excludeDomains,
  searchLanguage,
  searchCountry,
  includeVisuals,
  onFromYearChange,
  onToYearChange,
  onIncludeDomainsChange,
  onExcludeDomainsChange,
  onLanguageChange,
  onCountryChange,
  onIncludeVisualsChange,
  onResetFilters,
  attachedFileName,
  onAttachFile,
  onRemoveAttachment,
  pastedLinks,
  onAddPastedLink,
  onRemovePastedLink,
  intelOpen,
  intelPack,
  intelLoading,
  intelError,
  intelMode,
  onOpenImproveQuestion,
  onCloseImproveQuestion,
  onApplyObjectivesFromIntel,
  onApplyScopeFromIntel,
  onApplyCompletePlanFromIntel,
  onEnterPlanning,
  onSubmitDirect,
  recentSnapshots,
  onRestoreSnapshot,
  onDeleteSnapshot,
  error,
  isHydrated,
}: ResearchHomeViewProps) {
  const { effectiveQuality } = useMotion()
  const isStatic = effectiveQuality === 'static'
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [linkInputOpen, setLinkInputOpen] = useState(false)
  const [linkDraft, setLinkDraft] = useState('')
  const [snapshotsOverride, setSnapshotsOverride] = useState<{
    base: SnapshotItem[]
    list: SnapshotItem[]
  } | null>(null)
  const [deletingSnapshotId, setDeletingSnapshotId] = useState<string | null>(null)
  const [deleteSnapshotError, setDeleteSnapshotError] = useState<string | null>(null)

  const displayedSnapshots =
    snapshotsOverride && snapshotsOverride.base === recentSnapshots ? snapshotsOverride.list : recentSnapshots

  useEffect(() => {
    const abort = new AbortController()
    fetch('/api/research/snapshots', { cache: 'no-store', signal: abort.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { snapshots?: SnapshotItem[] } | null) => {
        if (data && Array.isArray(data.snapshots)) {
          setSnapshotsOverride({ base: recentSnapshots, list: data.snapshots })
        }
      })
      .catch(() => {})
    return () => abort.abort()
  }, [recentSnapshots])

  const handleDeleteSnapshot = async (id: string) => {
    if (deletingSnapshotId) return
    const previous = displayedSnapshots
    setDeleteSnapshotError(null)
    setDeletingSnapshotId(id)
    setSnapshotsOverride({ base: recentSnapshots, list: previous.filter((s) => s.id !== id) })
    try {
      const res = await fetch(`/api/research/snapshots?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      })
      const data = (await res.json().catch(() => ({}))) as { snapshots?: SnapshotItem[]; error?: string }
      if (!res.ok) {
        throw new Error(data.error || 'Failed to delete session.')
      }
      if (Array.isArray(data.snapshots)) {
        setSnapshotsOverride({ base: recentSnapshots, list: data.snapshots })
      }
      onDeleteSnapshot?.(id)
    } catch (err) {
      setSnapshotsOverride({ base: recentSnapshots, list: previous })
      setDeleteSnapshotError(err instanceof Error ? err.message : 'Failed to delete session.')
    } finally {
      setDeletingSnapshotId(null)
    }
  }

  const handleFormSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!topic.trim()) return
    if (mode === 'research') {
      onEnterPlanning()
    } else {
      onSubmitDirect(e)
    }
  }

  const submitLink = () => {
    const clean = linkDraft.trim()
    if (!clean) return
    onAddPastedLink(clean.startsWith('http') ? clean : `https://${clean}`)
    setLinkDraft('')
    setLinkInputOpen(false)
  }

  return (
    <div className="mx-auto flex w-full max-w-[820px] flex-1 flex-col justify-center px-4 py-8 sm:px-6 sm:py-12">
      {/* Editorial Hero Heading */}
      <div className="mb-6 text-center">
        <div
          data-motion-id="MOTION-000233"
          className="mx-auto mb-3 h-16 w-full max-w-[540px] overflow-hidden rounded-xl border border-[var(--ds-line)]/70 bg-[var(--ds-panel)]/55"
        >
          <Suspense
            fallback={
              <div className="flex h-16 w-full items-center justify-center">
                <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--ds-ink-3)]">
                  {mode === 'research' ? 'OmniAI Deep Research' : 'OmniAI Universal Search'}
                </p>
              </div>
            }
          >
            <ProceduralInkDiffusion
              triggerKey={mode}
              className="flex h-16 w-full items-center justify-center rounded-xl"
            >
              <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--ds-ink-3)]">
                {mode === 'research' ? 'OmniAI Deep Research' : 'OmniAI Universal Search'}
              </p>
            </ProceduralInkDiffusion>
          </Suspense>
        </div>
        <h2 className="text-2xl font-semibold tracking-tight text-[var(--ds-ink)] sm:text-[30px]">
          {mode === 'research' ? 'Investigate with primary evidence' : 'Search verified web & academic indexes'}
        </h2>
        <p className="mt-1.5 text-sm text-[var(--ds-ink-2)]">
          {mode === 'research'
            ? 'Frame a sharp question, review your research plan, and synthesize a cited editorial report.'
            : 'Query web, academic papers, news, images, videos, and documents with live provenance.'}
        </p>
      </div>

      {/* Central Composer */}
      <form
        onSubmit={handleFormSubmit}
        data-motion-id="MOTION-000447"
        data-motion-tier="S+"
        className="w-full"
      >
        <div className="rounded-2xl border border-[var(--ds-line)] bg-[var(--ds-panel)] transition-colors focus-within:border-[var(--ds-line-strong)]">
          <div className="px-4 pt-4 pb-2">
            <label htmlFor="topic" className="sr-only">
              {mode === 'research' ? 'Research question' : 'Search query'}
            </label>
            <textarea
              id="topic"
              value={topic}
              onChange={(e) => onTopicChange(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                  e.preventDefault()
                  if (topic.trim()) {
                    if (mode === 'research') onEnterPlanning()
                    else e.currentTarget.form?.requestSubmit()
                  }
                }
              }}
              rows={mode === 'research' ? 3 : 2}
              placeholder={
                mode === 'research'
                  ? 'Enter a research question, hypothesis, or comparison to investigate…'
                  : 'Search across web, academic papers, news, images, videos, and documents…'
              }
              className="w-full resize-none bg-transparent text-[15px] leading-relaxed text-[var(--ds-ink)] placeholder:text-[var(--ds-ink-3)] focus:outline-none"
            />
            <div className="mt-2">
              <InlineAutoEnhance
                value={topic}
                onApply={onTopicChange}
                workspace={mode === 'research' ? 'research' : 'online-search'}
                compact
              />
            </div>

            {/* Attached File or Pasted Links Pills */}
            {(attachedFileName || pastedLinks.length > 0) && (
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                {attachedFileName && (
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-elevated)] px-2.5 py-1 text-xs text-[var(--ds-ink-2)]">
                    <FileText className="h-3.5 w-3.5 text-[var(--ds-accent)]" aria-hidden="true" />
                    <span className="max-w-[200px] truncate">{attachedFileName}</span>
                    <button
                      type="button"
                      onClick={onRemoveAttachment}
                      aria-label="Remove attached file"
                      className="rounded p-0.5 text-[var(--ds-ink-3)] hover:text-[var(--ds-ink)]"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                )}
                {pastedLinks.map((url) => (
                  <span
                    key={url}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-elevated)] px-2.5 py-1 text-xs text-[var(--ds-ink-2)]"
                  >
                    <Link2 className="h-3.5 w-3.5 text-[var(--ds-research)]" aria-hidden="true" />
                    <span className="max-w-[200px] truncate">{url.replace(/^https?:\/\//, '')}</span>
                    <button
                      type="button"
                      onClick={() => onRemovePastedLink(url)}
                      aria-label={`Remove link ${url}`}
                      className="rounded p-0.5 text-[var(--ds-ink-3)] hover:text-[var(--ds-ink)]"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            {/* Inline Link Input */}
            {linkInputOpen && (
              <div className="mt-2.5 flex items-center gap-2 rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel-elevated)] px-3 py-1.5">
                <Link2 className="h-3.5 w-3.5 shrink-0 text-[var(--ds-ink-3)]" aria-hidden="true" />
                <input
                  type="url"
                  value={linkDraft}
                  onChange={(e) => setLinkDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      submitLink()
                    }
                  }}
                  placeholder="Paste a reference URL (e.g. https://arxiv.org/abs/...)"
                  aria-label="Paste website link"
                  className="min-w-0 flex-1 bg-transparent text-xs text-[var(--ds-ink)] placeholder:text-[var(--ds-ink-3)] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={submitLink}
                  className="inline-flex h-6 items-center gap-1 rounded-md bg-[var(--ds-accent)] px-2 text-[11px] font-medium text-white"
                >
                  <Plus className="h-3 w-3" />
                  Add
                </button>
              </div>
            )}
          </div>

          {/* Structured Controls Row */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--ds-line)] px-3 py-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <SourcesPopover
                selectedCategories={selectedCategories}
                onToggleCategory={onToggleCategory}
                onSelectAll={onSelectAllCategories}
              />

              {mode === 'research' && (
                <>
                  <label className="sr-only" htmlFor="research-depth">Research depth</label>
                  <select
                    id="research-depth"
                    value={depth}
                    onChange={(e) => onDepthChange(e.target.value as ResearchDepth)}
                    aria-label="Research depth"
                    className="h-8 rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-elevated)] px-2.5 py-0 text-xs font-medium leading-[30px] text-[var(--ds-ink-2)] transition-colors hover:border-[var(--ds-line-strong)] hover:text-[var(--ds-ink)] focus:border-[var(--ds-accent)] focus:outline-none"
                  >
                    {DEPTH_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.shortLabel}
                      </option>
                    ))}
                  </select>

                  <label className="sr-only" htmlFor="research-model">Model</label>
                  <select
                    id="research-model"
                    value={modelId}
                    onChange={(e) => onModelIdChange(e.target.value)}
                    aria-label="Research model"
                    className="h-8 max-w-[165px] truncate rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-elevated)] px-2.5 py-0 text-xs font-medium leading-[30px] text-[var(--ds-ink-2)] transition-colors hover:border-[var(--ds-line-strong)] hover:text-[var(--ds-ink)] focus:border-[var(--ds-accent)] focus:outline-none"
                  >
                    <option value="">Auto model</option>
                    {models.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.displayName}
                      </option>
                    ))}
                  </select>
                </>
              )}

              <FiltersPopover
                fromYear={fromYear}
                toYear={toYear}
                includeDomains={includeDomains}
                excludeDomains={excludeDomains}
                searchLanguage={searchLanguage}
                searchCountry={searchCountry}
                includeVisuals={includeVisuals}
                showVisualsToggle={mode === 'research'}
                onFromYearChange={onFromYearChange}
                onToYearChange={onToYearChange}
                onIncludeDomainsChange={onIncludeDomainsChange}
                onExcludeDomainsChange={onExcludeDomainsChange}
                onLanguageChange={onLanguageChange}
                onCountryChange={onCountryChange}
                onIncludeVisualsChange={onIncludeVisualsChange}
                onReset={onResetFilters}
              />

              {mode === 'research' && (
                <>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".txt,.md,.csv,.json"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0]
                      if (f) onAttachFile(f)
                      e.target.value = ''
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    title="Attach context file (.txt, .md, .csv, .json)"
                    aria-label="Attach context file"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-elevated)] text-[var(--ds-ink-2)] transition-colors hover:border-[var(--ds-line-strong)] hover:text-[var(--ds-ink)]"
                  >
                    <Paperclip className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setLinkInputOpen((v) => !v)}
                    title="Add reference website link"
                    aria-label="Add reference link"
                    aria-pressed={linkInputOpen}
                    className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${
                      linkInputOpen
                        ? 'border-[var(--ds-accent)] bg-[var(--ds-accent-soft)] text-[var(--ds-accent)]'
                        : 'border-[var(--ds-line)] bg-[var(--ds-panel-elevated)] text-[var(--ds-ink-2)] hover:border-[var(--ds-line-strong)] hover:text-[var(--ds-ink)]'
                    }`}
                  >
                    <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </>
              )}
            </div>

            <div className="ml-auto flex items-center gap-2">
              {mode === 'research' && (
                <button
                  type="button"
                  onClick={() => onOpenImproveQuestion()}
                  disabled={!topic.trim() || intelLoading}
                  aria-pressed={intelOpen}
                  aria-label="Improve question"
                  className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors disabled:opacity-45 ${
                    intelOpen
                      ? 'border-[var(--ds-accent)]/40 bg-[var(--ds-accent-soft)] text-[var(--ds-accent)]'
                      : 'border-[var(--ds-line)] bg-[var(--ds-panel-elevated)] text-[var(--ds-ink-2)] hover:border-[var(--ds-line-strong)] hover:text-[var(--ds-ink)]'
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5 text-[var(--ds-accent)]" aria-hidden="true" />
                  <span className="hidden sm:inline">
                    {intelLoading ? 'Analyzing…' : 'Improve question'}
                  </span>
                </button>
              )}

              <button
                type="submit"
                disabled={!isHydrated || !topic.trim()}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--ds-accent)] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[var(--ds-accent-hover)] disabled:pointer-events-none disabled:opacity-45"
              >
                {mode === 'research' ? (
                  <>
                    <span>Plan Research</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </>
                ) : (
                  <>
                    <Search className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Search</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {error && (
          <div role="alert" className="mt-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-500">
            {error}
          </div>
        )}
      </form>

      {/* Improve Question Strategist Panel */}
      {intelOpen && mode === 'research' && (
        <PaperFoldTransition open={intelOpen}>
          <ImproveQuestionPanel
            pack={intelPack}
            loading={intelLoading}
            error={intelError}
            activeMode={intelMode}
            onSelectMode={(m) => onOpenImproveQuestion(m)}
            onRegenerate={() => onOpenImproveQuestion(intelMode)}
            onClose={onCloseImproveQuestion}
            onReplaceQuestion={(q) => onTopicChange(q)}
            onApplyObjectives={onApplyObjectivesFromIntel}
            onApplySources={onApplyRecommendedSources}
            onApplyScope={onApplyScopeFromIntel}
            onApplyCompletePlan={onApplyCompletePlanFromIntel}
          />
        </PaperFoldTransition>
      )}

      {/* Research Templates or Search Starting Points */}
      <div data-motion-id="MOTION-000234" key={mode} className={`mt-5 ${!isStatic ? 'omni-tab-enter' : ''}`}>
        {mode === 'research' ? (
          <div className="flex flex-wrap items-center justify-center gap-2">
            {RESEARCH_TEMPLATES.map((tpl) => {
              const isSelected = topic === tpl.prompt
              return (
                <button
                  key={tpl.label}
                  type="button"
                  onClick={() => {
                    onTopicChange(tpl.prompt)
                    onApplyRecommendedSources(tpl.categories)
                    onDepthChange(tpl.depth)
                  }}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                    isSelected
                      ? 'border-[var(--ds-accent)]/50 bg-[var(--ds-accent-soft)] text-[var(--ds-accent)] shadow-xs'
                      : 'border-[var(--ds-line)] bg-[var(--ds-panel)] text-[var(--ds-ink-2)] hover:border-[var(--ds-line-strong)] hover:bg-[var(--ds-panel-elevated)] hover:text-[var(--ds-ink)]'
                  } ${
                    !isStatic
                      ? 'transition-[transform,border-color,background-color,color,box-shadow] duration-200 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-0.5 hover:shadow-xs active:scale-[0.97]'
                      : 'transition-colors'
                  }`}
                  title={tpl.prompt}
                >
                  {tpl.label}
                </button>
              )
            })}
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-center gap-2">
            {SEARCH_SUGGESTIONS.map((item) => {
              const isSelected = topic === item
              return (
                <button
                  key={item}
                  type="button"
                  onClick={() => onTopicChange(item)}
                  className={`rounded-lg border px-3 py-1.5 text-xs ${
                    isSelected
                      ? 'border-[var(--ds-accent)]/50 bg-[var(--ds-accent-soft)] text-[var(--ds-accent)] shadow-xs'
                      : 'border-[var(--ds-line)] bg-[var(--ds-panel)] text-[var(--ds-ink-2)] hover:border-[var(--ds-line-strong)] hover:bg-[var(--ds-panel-elevated)] hover:text-[var(--ds-ink)]'
                  } ${
                    !isStatic
                      ? 'transition-[transform,border-color,background-color,color,box-shadow] duration-200 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-0.5 hover:shadow-xs active:scale-[0.97]'
                      : 'transition-colors'
                  }`}
                >
                  {item}
                </button>
              )
            })}
          </div>
        )}
      </div>

      {/* Recent Sessions */}
      {displayedSnapshots.length > 0 && (
        <section className="mt-8 border-t border-[var(--ds-line)] pt-5" aria-label="Recent research">
          <div className="mb-2.5 flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-xs font-medium text-[var(--ds-ink-3)]">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Recent sessions</span>
            </h3>
            {deleteSnapshotError && (
              <span role="alert" className="text-[11px] text-rose-500">
                {deleteSnapshotError}
              </span>
            )}
          </div>
          <div
            data-motion-id="MOTION-000235"
            className="divide-y divide-[var(--ds-line)] rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)]"
          >
            {displayedSnapshots.slice(0, 3).map((snap) => (
              <div
                key={snap.id}
                className={`group flex w-full items-center justify-between gap-2 px-4 py-2.5 first:rounded-t-xl last:rounded-b-xl hover:bg-[var(--ds-hover)] ${
                  !isStatic
                    ? 'transition-[transform,background-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5'
                    : 'transition-colors'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onRestoreSnapshot(snap)}
                  className="flex min-w-0 flex-1 items-center justify-between gap-3 text-left"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    {snap.mode === 'search' ? (
                      <Globe className="h-3.5 w-3.5 shrink-0 text-[var(--ds-ink-3)]" aria-hidden="true" />
                    ) : (
                      <FileText className="h-3.5 w-3.5 shrink-0 text-[var(--ds-research)]" aria-hidden="true" />
                    )}
                    <span className="truncate text-xs font-medium text-[var(--ds-ink)]">{snap.topic}</span>
                  </div>
                  <div className="flex shrink-0 items-center gap-3 text-[11px] text-[var(--ds-ink-3)]">
                    <span className="hidden sm:inline">
                      {new Date(snap.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                    </span>
                    <span>
                      <span className="font-mono tabular-nums">{snap.sourcesCount}</span>{' '}
                      {snap.sourcesCount === 1 ? 'source' : 'sources'}
                    </span>
                    <ChevronRight
                      className={`h-3.5 w-3.5 text-[var(--ds-ink-3)] group-hover:text-[var(--ds-ink)] ${
                        !isStatic
                          ? 'transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-1'
                          : ''
                      }`}
                      aria-hidden="true"
                    />
                  </div>
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    void handleDeleteSnapshot(snap.id)
                  }}
                  disabled={deletingSnapshotId === snap.id}
                  aria-label={`Delete ${snap.topic}`}
                  title="Delete session"
                  className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[var(--ds-ink-3)] transition-colors hover:bg-rose-500/10 hover:text-rose-500 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--ds-accent)] disabled:opacity-45"
                >
                  {deletingSnapshotId === snap.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
