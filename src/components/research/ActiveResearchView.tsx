'use client'

import { Check, ExternalLink, Loader2, X } from 'lucide-react'
import { LiveProgressRing } from '@/components/motion/ai-workflow/LiveProgressRing'
import { useMotion } from '@/providers/MotionProvider'
import type { ResearchSource } from '@/lib/research-search'
import type { ResearchMedia } from '@/lib/research-media'
import { DEPTH_OPTIONS, getHostname, type ResearchDepth, type ResearchState } from './types'

interface ActiveResearchViewProps {
  topic: string
  depth: ResearchDepth
  state: ResearchState
  sources: ResearchSource[]
  media: ResearchMedia[]
  sideImagesCount: number
  onCancel: () => void
}

const OBSERVABLE_STAGES = [
  { id: 'plan', label: 'Research planning' },
  { id: 'search', label: 'Searching' },
  { id: 'discover', label: 'Source discovery' },
  { id: 'evidence', label: 'Evidence collection' },
  { id: 'media', label: 'Media retrieval' },
  { id: 'compose', label: 'Report composition' },
  { id: 'validate', label: 'Citation validation' },
] as const

export function ActiveResearchView({
  topic,
  depth,
  state,
  sources,
  media,
  sideImagesCount,
  onCancel,
}: ActiveResearchViewProps) {
  const { effectiveQuality } = useMotion()
  const isStatic = effectiveQuality === 'static'
  const msg = state.message.toLowerCase()
  const isComposing = /synthes|report|compos|writing|final/i.test(msg)
  const isValidating = /cit|validat|audit/i.test(msg)
  const progressPct =
    state.totalIterations > 0
      ? Math.min(100, Math.max(8, Math.round((state.currentIteration / state.totalIterations) * 100)))
      : isValidating
        ? 92
        : isComposing
          ? 76
          : sources.length > 0
            ? 38
            : 12

  const getStageStatus = (stageId: (typeof OBSERVABLE_STAGES)[number]['id']): 'done' | 'active' | 'pending' => {
    if (stageId === 'plan') {
      return state.currentIteration > 0 || sources.length > 0 ? 'done' : 'active'
    }
    if (stageId === 'search') {
      if (isComposing || isValidating) return 'done'
      return state.currentIteration > 0 ? 'active' : 'pending'
    }
    if (stageId === 'discover') {
      if (isComposing || isValidating) return 'done'
      if (sources.length > 0) return state.findings.length > 0 ? 'done' : 'active'
      return state.currentIteration > 0 ? 'active' : 'pending'
    }
    if (stageId === 'evidence') {
      if (isComposing || isValidating) return 'done'
      return state.findings.length > 0 ? 'active' : 'pending'
    }
    if (stageId === 'media') {
      if (media.length > 0 || sideImagesCount > 0) return isComposing ? 'done' : 'active'
      return isComposing ? 'done' : 'pending'
    }
    if (stageId === 'compose') {
      if (isValidating) return 'done'
      return isComposing ? 'active' : 'pending'
    }
    if (stageId === 'validate') {
      return isValidating ? 'active' : 'pending'
    }
    return 'pending'
  }

  return (
    <div className="mx-auto w-full max-w-[920px] flex-1 space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      {/* Header Status Strip */}
      <div className="relative overflow-hidden rounded-2xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-xs text-[var(--ds-ink-3)]">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--ds-accent)]" aria-hidden="true" />
            <span>{DEPTH_OPTIONS.find((o) => o.value === depth)?.shortLabel} research in progress</span>
            {state.totalIterations > 0 && (
              <span className="font-mono">
                · Round {state.currentIteration} of {state.totalIterations}
              </span>
            )}
          </div>
          <h2 className="mt-1.5 text-lg font-semibold leading-snug text-[var(--ds-ink)]">
            {topic}
          </h2>
          {state.message && (
            <p className="mt-1 text-xs text-[var(--ds-ink-2)]">{state.message}</p>
          )}
        </div>
        <div className="flex items-center gap-2">
          <LiveProgressRing
            value={progressPct}
            size={40}
            label="Research round progress"
          />
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 text-xs font-medium text-rose-500 transition-colors hover:bg-rose-500/15"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Cancel</span>
          </button>
        </div>
        </div>
        <div
          data-motion-id="MOTION-000236"
          className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-[var(--ds-panel-2)]"
          role="progressbar"
          aria-valuenow={progressPct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Live research phase progress"
        >
          <div
            className={`relative h-full overflow-hidden rounded-full bg-[var(--ds-accent)] ${
              !isStatic ? 'transition-[width] duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)]' : ''
            }`}
            style={{ width: `${progressPct}%` }}
          >
            {!isStatic && (
              <span
                aria-hidden="true"
                className="omni-progress-silk pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/40 to-transparent"
              />
            )}
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
        {/* Observable Activity Timeline */}
        <aside className="rounded-2xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-4">
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-[var(--ds-ink-3)]">
            Observable Activity
          </h3>
          <ol className="space-y-2.5">
            {OBSERVABLE_STAGES.map((stage) => {
              const status = getStageStatus(stage.id)
              return (
                <li key={stage.id} className="flex items-center gap-2.5 text-xs">
                  {status === 'done' ? (
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--ds-success-soft)] text-[var(--ds-success)]">
                      <Check className="h-3 w-3" aria-hidden="true" />
                    </span>
                  ) : status === 'active' ? (
                    <span className="relative flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--ds-accent-soft)] text-[var(--ds-accent)]">
                      {!isStatic && (
                        <span
                          aria-hidden="true"
                          className="omni-heartbeat pointer-events-none absolute -inset-1 rounded-full border border-[var(--ds-accent)]/55"
                        />
                      )}
                      <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                    </span>
                  ) : (
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[var(--ds-line)] text-[var(--ds-ink-3)]">
                      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-40" />
                    </span>
                  )}
                  <span
                    className={
                      status === 'active'
                        ? 'font-medium text-[var(--ds-ink)]'
                        : status === 'done'
                          ? 'text-[var(--ds-ink-2)]'
                          : 'text-[var(--ds-ink-3)]'
                    }
                  >
                    {stage.label}
                  </span>
                </li>
              )
            })}
          </ol>

          {(sources.length > 0 || media.length > 0) && (
            <div className="mt-4 border-t border-[var(--ds-line)] pt-3 text-xs text-[var(--ds-ink-2)]">
              {sources.length > 0 && (
                <p className="font-mono text-[11px]">{sources.length} sources retrieved</p>
              )}
              {(media.length > 0 || sideImagesCount > 0) && (
                <p className="mt-0.5 font-mono text-[11px]">
                  {media.length + sideImagesCount} media items inspected
                </p>
              )}
            </div>
          )}
        </aside>

        {/* Progressive Findings & Discovered Sources */}
        <div className="min-w-0 space-y-4">
          {state.findings.length > 0 ? (
            <div className="space-y-3">
              {state.findings.map((finding, idx) => (
                <details
                  key={idx}
                  open
                  className="rounded-2xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-4"
                >
                  <summary className="cursor-pointer list-none text-sm font-semibold text-[var(--ds-ink)]">
                    <span className="mr-2 font-mono text-xs text-[var(--ds-accent)]">
                      Round {finding.iteration}
                    </span>
                    {finding.query}
                  </summary>
                  <p className="mt-2.5 whitespace-pre-wrap text-sm leading-6 text-[var(--ds-ink-2)]">
                    {finding.response}
                  </p>
                </details>
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-5 text-sm text-[var(--ds-ink-2)]">
              Gathering primary records and evaluating source relevance…
            </div>
          )}

          {sources.length > 0 && (
            <section
              data-motion-id="MOTION-000237"
              className="rounded-2xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-4"
            >
              <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-[var(--ds-ink-3)]">
                Discovered Sources ({sources.length})
              </h3>
              <ul className="divide-y divide-[var(--ds-line)]">
                {sources.slice(0, 8).map((src, idx) => (
                  <li
                    key={src.id}
                    style={!isStatic ? { animationDelay: `${Math.min(idx, 7) * 40}ms` } : undefined}
                    className={`flex items-center justify-between gap-3 py-2 text-xs ${
                      !isStatic ? 'omni-card-stagger' : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <span className="mr-1.5 font-mono text-[var(--ds-accent)]">[{src.id}]</span>
                      <span className="font-medium text-[var(--ds-ink)]">{src.title}</span>
                      <span className="ml-2 text-[var(--ds-ink-3)]">{getHostname(src.url)}</span>
                    </div>
                    <a
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Open source ${src.id}`}
                      className="shrink-0 text-[var(--ds-ink-3)] hover:text-[var(--ds-accent)]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </div>
  )
}
