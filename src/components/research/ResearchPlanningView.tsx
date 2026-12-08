'use client'

import { ArrowLeft, Play, Plus, RefreshCw, Sparkles, Trash2 } from 'lucide-react'
import { useMotion } from '@/providers/MotionProvider'
import { getResearchPlanLimit } from '@/lib/research-plan'
import type { SourceCategory } from '@/lib/source-connectors'
import { DEPTH_OPTIONS, SOURCE_FILTERS, type ResearchDepth } from './types'

interface ResearchPlanningViewProps {
  topic: string
  onTopicChange: (value: string) => void
  objectives: string[]
  onObjectivesChange: (items: string[]) => void
  planOrigin: 'ai' | 'deterministic' | 'custom'
  depth: ResearchDepth
  onDepthChange: (depth: ResearchDepth) => void
  modelName: string
  selectedCategories: SourceCategory[]
  includeVisuals: boolean
  filterSummary: string
  isGeneratingPlan: boolean
  planMessage: string
  planError: string
  onRegeneratePlan: () => void
  onBackToHome: () => void
  onStartResearch: () => void
}

export function ResearchPlanningView({
  topic,
  onTopicChange,
  objectives,
  onObjectivesChange,
  planOrigin,
  depth,
  onDepthChange,
  modelName,
  selectedCategories,
  includeVisuals,
  filterSummary,
  isGeneratingPlan,
  planMessage,
  planError,
  onRegeneratePlan,
  onBackToHome,
  onStartResearch,
}: ResearchPlanningViewProps) {
  const { effectiveQuality } = useMotion()
  const isStatic = effectiveQuality === 'static'
  const maxObjectives = getResearchPlanLimit(depth)
  const visibleObjectives = objectives.slice(0, maxObjectives)

  const updateObjective = (index: number, value: string) => {
    const next = [...objectives]
    next[index] = value
    onObjectivesChange(next)
  }

  const removeObjective = (index: number) => {
    onObjectivesChange(objectives.filter((_, i) => i !== index))
  }

  const addObjective = () => {
    if (objectives.length >= maxObjectives) return
    onObjectivesChange([...objectives, ''])
  }

  const sourceSummary =
    selectedCategories.length === 0
      ? 'All available indexes'
      : selectedCategories
          .map((id) => SOURCE_FILTERS.find((f) => f.id === id)?.label ?? id)
          .join(', ')

  return (
    <div className="mx-auto w-full max-w-[780px] flex-1 px-4 py-6 sm:px-6 sm:py-10">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackToHome}
          className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-[var(--ds-ink-2)] transition-colors hover:bg-[var(--ds-hover)] hover:text-[var(--ds-ink)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Edit question</span>
        </button>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
            planOrigin === 'ai'
              ? 'border-[var(--ds-ai)]/30 bg-[var(--ds-ai-soft)] text-[var(--ds-ai)]'
              : 'border-[var(--ds-line)] bg-[var(--ds-panel-elevated)] text-[var(--ds-ink-2)]'
          }`}
        >
          <Sparkles className="h-3 w-3" aria-hidden="true" />
          {planOrigin === 'ai'
            ? 'AI-generated plan'
            : planOrigin === 'custom'
              ? 'Custom research plan'
              : 'Deterministic plan template'}
        </span>
      </div>

      {/* Document-like Plan Sheet */}
      <article className="rounded-2xl border border-[var(--ds-line)] bg-[var(--ds-panel)]">
        <div className="border-b border-[var(--ds-line)] px-6 py-5">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--ds-ink-3)]">
            Research Plan
          </p>
          <textarea
            aria-label="Refined research question"
            value={topic}
            onChange={(e) => onTopicChange(e.target.value)}
            rows={2}
            className="mt-1.5 w-full resize-none bg-transparent text-lg font-semibold leading-snug tracking-tight text-[var(--ds-ink)] focus:outline-none"
          />
        </div>

        {/* Scope Metadata Strip */}
        <div className="grid gap-3 border-b border-[var(--ds-line)] bg-[var(--ds-panel-elevated)]/50 px-6 py-3.5 text-xs sm:grid-cols-3">
          <div>
            <span className="block text-[11px] text-[var(--ds-ink-3)]">Depth &amp; Budget</span>
            <select
              aria-label="Plan research depth"
              value={depth}
              onChange={(e) => onDepthChange(e.target.value as ResearchDepth)}
              className="mt-0.5 bg-transparent font-medium text-[var(--ds-ink)] focus:outline-none"
            >
              {DEPTH_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value} className="bg-[var(--ds-panel)]">
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <span className="block text-[11px] text-[var(--ds-ink-3)]">Sources</span>
            <span className="mt-0.5 block truncate font-medium text-[var(--ds-ink)]" title={sourceSummary}>
              {sourceSummary}
            </span>
          </div>
          <div>
            <span className="block text-[11px] text-[var(--ds-ink-3)]">Synthesis &amp; Visuals</span>
            <span className="mt-0.5 block truncate font-medium text-[var(--ds-ink)]">
              {modelName} · {includeVisuals ? 'Images enabled' : 'Text only'}
            </span>
          </div>
          {filterSummary && (
            <div className="sm:col-span-3">
              <span className="text-[11px] text-[var(--ds-ink-3)]">Active constraints: </span>
              <span className="text-[11px] font-medium text-[var(--ds-ink-2)]">{filterSummary}</span>
            </div>
          )}
        </div>

        {/* Editable Objectives */}
        <div className="px-6 py-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[var(--ds-ink)]">
                Objectives &amp; Subtopics
              </h3>
              <p className="text-xs text-[var(--ds-ink-3)]">
                Edit any objective directly. Up to {maxObjectives} subtopics run after the primary query.
              </p>
            </div>
            <button
              type="button"
              onClick={onRegeneratePlan}
              disabled={isGeneratingPlan || !topic.trim()}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-elevated)] px-2.5 text-xs font-medium text-[var(--ds-ink-2)] transition-colors hover:border-[var(--ds-line-strong)] hover:text-[var(--ds-ink)] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isGeneratingPlan ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>{isGeneratingPlan ? 'Drafting…' : 'Generate objectives'}</span>
            </button>
          </div>

          <ol data-motion-id="MOTION-000164" className="space-y-2">
            {visibleObjectives.map((obj, index) => (
              <li
                key={index}
                style={!isStatic ? { animationDelay: `${Math.min(index, 8) * 45}ms` } : undefined}
                className={`group flex items-start gap-2.5 rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel-elevated)]/60 px-3 py-2.5 transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] focus-within:border-[var(--ds-accent)] hover:border-[var(--ds-line-strong)] ${
                  !isStatic ? 'omni-card-stagger omni-focus-sweep' : ''
                }`}
              >
                <span className="pt-0.5 font-mono text-xs font-medium text-[var(--ds-ink-3)]">
                  {index + 1}.
                </span>
                <textarea
                  rows={2}
                  aria-label={`Research objective ${index + 1}`}
                  value={obj}
                  onChange={(e) => updateObjective(index, e.target.value)}
                  placeholder="Describe what this subtopic should investigate…"
                  className="min-w-0 flex-1 resize-none bg-transparent text-sm leading-5 text-[var(--ds-ink)] placeholder:text-[var(--ds-ink-3)] focus:outline-none"
                />
                {visibleObjectives.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeObjective(index)}
                    aria-label={`Remove objective ${index + 1}`}
                    className="rounded-md p-1 text-[var(--ds-ink-3)] opacity-60 transition-opacity hover:bg-[var(--ds-hover)] hover:text-rose-500 group-hover:opacity-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </li>
            ))}
          </ol>

          {visibleObjectives.length < maxObjectives && (
            <button
              type="button"
              onClick={addObjective}
              className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[var(--ds-accent)] transition-colors hover:bg-[var(--ds-accent-soft)]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add subtopic</span>
            </button>
          )}

          {planMessage && (
            <p role="status" className="mt-3 text-xs text-[var(--ds-ink-2)]">
              {planMessage}
            </p>
          )}
          {planError && (
            <p role="alert" className="mt-3 text-xs text-rose-500">
              {planError}
            </p>
          )}
        </div>

        {/* Plan Footer Action */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--ds-line)] px-6 py-4">
          <p className="text-xs text-[var(--ds-ink-3)]">
            {objectives.length > maxObjectives
              ? `${objectives.length - maxObjectives} extra item(s) trimmed to match ${depth} depth budget.`
              : 'Ready to search and synthesize across selected sources.'}
          </p>
          <button
            type="button"
            onClick={onStartResearch}
            disabled={!topic.trim()}
            className="inline-flex h-9 items-center gap-2 rounded-lg bg-[var(--ds-accent)] px-4 text-xs font-semibold text-white transition-all duration-150 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-0.5 hover:bg-[var(--ds-accent-hover)] active:scale-[0.97] disabled:opacity-45 disabled:hover:translate-y-0 motion-reduce:transform-none"
          >
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Start Research</span>
          </button>
        </div>
      </article>
    </div>
  )
}
