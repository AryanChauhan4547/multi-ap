'use client'

import { useEffect, useRef, useState } from 'react'
import { Check, Compass, FileText, Layers, RefreshCw, Sparkles, X } from 'lucide-react'
import { useMotion } from '@/providers/MotionProvider'
import {
  QUESTION_INTEL_MODES,
  type QuestionBriefingPack,
  type QuestionIntelMode,
  type ScopeSuggestion,
} from '@/lib/research-question-intel'
import type { SourceCategory } from '@/lib/source-connectors'
import { SOURCE_FILTERS } from './types'

interface ImproveQuestionPanelProps {
  pack: QuestionBriefingPack | null
  loading: boolean
  error: string
  activeMode: QuestionIntelMode
  onSelectMode: (mode: QuestionIntelMode) => void
  onRegenerate: () => void
  onClose: () => void
  onReplaceQuestion: (question: string) => void
  onApplyObjectives: (objectives: string[]) => void
  onApplySources: (categories: SourceCategory[]) => void
  onApplyScope: (scope: ScopeSuggestion) => void
  onApplyCompletePlan: (payload: {
    question: string
    objectives: string[]
    categories: SourceCategory[]
    provenance: 'ai' | 'deterministic'
  }) => void
}

export function ImproveQuestionPanel({
  pack,
  loading,
  error,
  activeMode,
  onSelectMode,
  onRegenerate,
  onClose,
  onReplaceQuestion,
  onApplyObjectives,
  onApplySources,
  onApplyScope,
  onApplyCompletePlan,
}: ImproveQuestionPanelProps) {
  const { effectiveQuality } = useMotion()
  const isStatic = effectiveQuality === 'static'
  const [selectedObjectives, setSelectedObjectives] = useState<Record<number, boolean>>({})
  const [appliedState, setAppliedState] = useState<string>('')
  const [appliedPulseKey, setAppliedPulseKey] = useState(0)
  const [isClosing, setIsClosing] = useState(false)
  const appliedTimerRef = useRef<number>(0)
  const closeTimerRef = useRef<number>(0)

  useEffect(() => {
    return () => {
      if (appliedTimerRef.current) window.clearTimeout(appliedTimerRef.current)
      if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current)
    }
  }, [])

  const effectiveObjectives = pack ? pack.objectives : []
  const isObjectiveChecked = (idx: number) => selectedObjectives[idx] ?? true

  const getCheckedObjectives = () =>
    effectiveObjectives.filter((_, idx) => isObjectiveChecked(idx))

  const flashApplied = (label: string) => {
    setAppliedState(label)
    setAppliedPulseKey((k) => k + 1)
    if (appliedTimerRef.current) window.clearTimeout(appliedTimerRef.current)
    appliedTimerRef.current = window.setTimeout(() => setAppliedState(''), 2000)
  }

  const handleCloseAnimated = () => {
    if (isStatic) {
      onClose()
      return
    }
    setIsClosing(true)
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current)
    closeTimerRef.current = window.setTimeout(() => {
      onClose()
    }, 170)
  }

  return (
    <section
      aria-label="Research question strategist"
      data-motion-id="MOTION-000165"
      className={`mt-4 overflow-hidden rounded-2xl border border-[var(--ds-line-strong)] bg-[var(--ds-panel)] shadow-2xl transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        !isStatic && !isClosing ? 'omni-tab-enter' : ''
      } ${isClosing ? 'pointer-events-none -translate-y-1.5 scale-[0.98] opacity-0' : 'opacity-100'}`}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--ds-line)] px-4 py-3 sm:px-5">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-[var(--ds-accent)]" aria-hidden="true" />
          <h3 className="text-xs font-semibold text-[var(--ds-ink)]">Research Strategist</h3>
          {pack && (
            <span className="rounded-full border border-[var(--ds-line)] bg-[var(--ds-panel-elevated)] px-2 py-0.5 text-[10px] font-medium text-[var(--ds-ink-2)]">
              {pack.provenance === 'ai' ? 'AI Strategist' : 'Deterministic Strategist'}
            </span>
          )}
          {appliedState && (
            <span
              key={appliedPulseKey}
              className={`inline-flex items-center gap-1 rounded-full border border-[var(--ds-success)]/30 bg-[var(--ds-success)]/10 px-2 py-0.5 text-[11px] font-medium text-[var(--ds-success)] ${
                !isStatic ? 'omni-tab-enter' : ''
              }`}
            >
              <Check className="h-3 w-3" />
              {appliedState}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onRegenerate}
            disabled={loading}
            className="inline-flex h-7 items-center gap-1 rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-elevated)] px-2.5 text-[11px] font-medium text-[var(--ds-ink-2)] transition-transform duration-150 hover:text-[var(--ds-ink)] active:scale-[0.95] disabled:opacity-50 motion-reduce:transform-none"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Regenerate</span>
          </button>
          <button
            type="button"
            onClick={handleCloseAnimated}
            aria-label="Close research strategist"
            className="rounded-lg p-1 text-[var(--ds-ink-3)] transition-transform duration-150 hover:bg-[var(--ds-hover)] hover:text-[var(--ds-ink)] active:scale-90 motion-reduce:transform-none"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* 12 Transformation Modes */}
      <div className="flex flex-wrap gap-1.5 border-b border-[var(--ds-line)] bg-[var(--ds-panel-elevated)]/40 px-4 py-2.5 sm:px-5">
        {QUESTION_INTEL_MODES.map((m) => {
          const active = activeMode === m.id
          return (
            <button
              key={m.id}
              type="button"
              disabled={loading}
              onClick={() => onSelectMode(m.id)}
              title={m.description}
              className={`rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors ${
                active
                  ? 'border-[var(--ds-accent)] bg-[var(--ds-accent-soft)] text-[var(--ds-accent)]'
                  : 'border-[var(--ds-line)] bg-[var(--ds-panel)] text-[var(--ds-ink-2)] hover:border-[var(--ds-line-strong)] hover:text-[var(--ds-ink)]'
              }`}
            >
              {m.label}
            </button>
          )
        })}
      </div>

      {/* Body */}
      <div className="p-4 sm:p-5">
        {loading && !pack && (
          <div className="space-y-3 py-4">
            <div className="h-4 w-1/3 animate-pulse rounded bg-[var(--ds-panel-elevated)]" />
            <div className="h-14 w-full animate-pulse rounded-xl bg-[var(--ds-panel-elevated)]" />
            <div className="h-24 w-full animate-pulse rounded-xl bg-[var(--ds-panel-elevated)]" />
          </div>
        )}

        {error && (
          <p role="alert" className="mb-3 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-500">
            {error}
          </p>
        )}

        {pack && (
          <div className="space-y-4">
            {/* Original vs Improved Question */}
            <div className="rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel-elevated)]/50 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ds-ink-3)]">
                  Refined Research Question
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onReplaceQuestion(pack.originalQuestion)
                      flashApplied('Kept original')
                    }}
                    className="rounded-md px-2 py-1 text-[11px] font-medium text-[var(--ds-ink-2)] hover:bg-[var(--ds-hover)] hover:text-[var(--ds-ink)]"
                  >
                    Keep original
                  </button>
                  <button
                    type="button"
                    data-motion-id="MOTION-000166"
                    onClick={() => {
                      onReplaceQuestion(pack.improvedQuestion)
                      flashApplied('Question replaced')
                    }}
                    className="rounded-md bg-[var(--ds-accent)] px-2.5 py-1 text-[11px] font-semibold text-white transition-all duration-150 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:bg-[var(--ds-accent-hover)] active:scale-[0.94] motion-reduce:transform-none"
                  >
                    Replace question
                  </button>
                </div>
              </div>

              <p className="mt-2 text-sm font-medium leading-relaxed text-[var(--ds-ink)]">
                {pack.improvedQuestion}
              </p>

              {!pack.meaningfulDifference && pack.noImprovementReason && (
                <p className="mt-2 text-xs text-amber-400">{pack.noImprovementReason}</p>
              )}

              <p className="mt-2 border-t border-[var(--ds-line)] pt-2 text-[11px] text-[var(--ds-ink-3)]">
                Original: <span className="text-[var(--ds-ink-2)]">{pack.originalQuestion}</span>
              </p>
            </div>

            {/* Angle, Format & Evidence */}
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel-elevated)]/30 p-3">
                <p className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--ds-ink-3)]">
                  <Compass className="h-3.5 w-3.5 text-[var(--ds-research)]" />
                  Recommended angle
                </p>
                <p className="mt-1 text-xs font-medium text-[var(--ds-ink)]">{pack.recommendedAngle}</p>
              </div>
              <div className="rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel-elevated)]/30 p-3">
                <p className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--ds-ink-3)]">
                  <FileText className="h-3.5 w-3.5 text-[var(--ds-accent)]" />
                  Output format
                </p>
                <p className="mt-1 text-xs font-medium text-[var(--ds-ink)]">{pack.suggestedFormat}</p>
              </div>
              <div className="rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel-elevated)]/30 p-3">
                <p className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--ds-ink-3)]">
                  <Layers className="h-3.5 w-3.5 text-[var(--ds-ink-2)]" />
                  Evidence standard
                </p>
                <p className="mt-1 text-xs text-[var(--ds-ink-2)]">{pack.evidenceRequirements}</p>
              </div>
            </div>

            {/* Objectives + Sub-questions */}
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="rounded-xl border border-[var(--ds-line)] p-3.5">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--ds-ink)]">
                    Objectives ({getCheckedObjectives().length} selected)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onApplyObjectives(getCheckedObjectives())
                      flashApplied('Objectives applied')
                    }}
                    className="text-[11px] font-medium text-[var(--ds-accent)] hover:underline"
                  >
                    Apply objectives
                  </button>
                </div>
                <ul className="space-y-1.5">
                  {pack.objectives.map((obj, idx) => (
                    <li key={idx}>
                      <label className="flex cursor-pointer items-start gap-2 text-xs text-[var(--ds-ink-2)] hover:text-[var(--ds-ink)]">
                        <input
                          type="checkbox"
                          checked={isObjectiveChecked(idx)}
                          onChange={(e) =>
                            setSelectedObjectives((prev) => ({ ...prev, [idx]: e.target.checked }))
                          }
                          className="mt-0.5 accent-[var(--ds-accent)]"
                        />
                        <span>{obj}</span>
                      </label>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl border border-[var(--ds-line)] p-3.5">
                <span className="mb-2 block text-xs font-semibold text-[var(--ds-ink)]">
                  Suggested Sub-Questions
                </span>
                <ul className="space-y-1.5 text-xs text-[var(--ds-ink-2)]">
                  {pack.subQuestions.slice(0, 5).map((sq, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="font-mono text-[11px] text-[var(--ds-ink-3)]">{idx + 1}.</span>
                      <span>{sq}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Source Strategy & Scope Tightening */}
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="rounded-xl border border-[var(--ds-line)] p-3.5">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--ds-ink)]">Recommended Sources</span>
                  <button
                    type="button"
                    onClick={() => {
                      onApplySources(pack.recommendedSources)
                      flashApplied('Sources applied')
                    }}
                    className="text-[11px] font-medium text-[var(--ds-accent)] hover:underline"
                  >
                    Apply sources
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {pack.recommendedSources.map((cat) => (
                    <span
                      key={cat}
                      className="rounded-md border border-[var(--ds-line)] bg-[var(--ds-panel-elevated)] px-2 py-0.5 text-[11px] text-[var(--ds-ink)]"
                    >
                      {SOURCE_FILTERS.find((f) => f.id === cat)?.label ?? cat}
                    </span>
                  ))}
                </div>
                <p className="mt-2 text-[11px] text-[var(--ds-ink-3)]">{pack.sourceRationale}</p>
              </div>

              <div className="rounded-xl border border-[var(--ds-line)] p-3.5">
                <span className="mb-2 block text-xs font-semibold text-[var(--ds-ink)]">
                  Scope Tightening Suggestions
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {pack.scopeSuggestions.map((scope) => (
                    <button
                      key={scope.id}
                      type="button"
                      onClick={() => {
                        onApplyScope(scope)
                        flashApplied(`Applied: ${scope.label}`)
                      }}
                      className="rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--ds-ink-2)] transition-colors hover:border-[var(--ds-accent)] hover:text-[var(--ds-ink)]"
                    >
                      + {scope.label}
                    </button>
                  ))}
                </div>
                {pack.alternativeAngles.length > 0 && (
                  <div className="mt-3 border-t border-[var(--ds-line)] pt-2">
                    <span className="mr-2 text-[11px] text-[var(--ds-ink-3)]">Switch angle:</span>
                    {pack.alternativeAngles.map((alt) => (
                      <button
                        key={alt.mode}
                        type="button"
                        onClick={() => onSelectMode(alt.mode)}
                        className="mr-2 text-[11px] font-medium text-[var(--ds-accent)] hover:underline"
                      >
                        {alt.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Footer Complete Plan Action */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--ds-line)] pt-3">
              <span className="text-[11px] text-[var(--ds-ink-3)]">
                Suggestions never overwrite your prompt unless you choose an action.
              </span>
              <button
                type="button"
                data-motion-id="MOTION-000166"
                onClick={() => {
                  flashApplied('Complete plan applied')
                  onApplyCompletePlan({
                    question: pack.improvedQuestion,
                    objectives: getCheckedObjectives(),
                    categories: pack.recommendedSources,
                    provenance: pack.provenance,
                  })
                }}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--ds-accent)] px-3.5 text-xs font-semibold text-white transition-all duration-150 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-0.5 hover:bg-[var(--ds-accent-hover)] active:scale-[0.96] motion-reduce:transform-none"
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Apply Complete Plan</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
