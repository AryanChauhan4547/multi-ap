'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  Check,
  Copy,
  GitCompare,
  Languages,
  Loader2,
  Minimize2,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react'
import {
  compilePrompt,
  computePromptDiff,
  estimateTokens,
  type PromptCompileResult,
  type PromptContextPayload,
  type PromptStrategy,
  type PromptTargetFamily,
  type PromptToolMode,
  type PromptWorkspaceTarget,
} from '@/lib/prompt-intelligence'
import { usePresenceState } from '@/lib/motion/presence'

export interface InlineAutoEnhanceProps {
  value: string
  onApply: (nextPrompt: string) => void
  workspace: PromptWorkspaceTarget
  targetFamily?: PromptTargetFamily
  context?: PromptContextPayload
  maxLength?: number
  compact?: boolean
  disabled?: boolean
  className?: string
}

const STRATEGIES: ReadonlyArray<{ id: PromptStrategy; label: string }> = [
  { id: 'auto', label: 'Auto' },
  { id: 'concise', label: 'Concise' },
  { id: 'structured', label: 'Structured' },
  { id: 'technical', label: 'Technical' },
  { id: 'creative', label: 'Creative' },
]

type PromptTone = 'neutral' | 'professional' | 'casual' | 'concise'
type PromptOutputFormat = 'auto' | 'bullets' | 'code' | 'json' | 'step-by-step'

const TONES: ReadonlyArray<{ id: PromptTone; label: string }> = [
  { id: 'neutral', label: 'Neutral' },
  { id: 'professional', label: 'Professional' },
  { id: 'casual', label: 'Casual' },
  { id: 'concise', label: 'Concise' },
]

const OUTPUT_FORMATS: ReadonlyArray<{ id: PromptOutputFormat; label: string }> = [
  { id: 'auto', label: 'Auto' },
  { id: 'bullets', label: 'Bullets' },
  { id: 'code', label: 'Code' },
  { id: 'json', label: 'JSON' },
  { id: 'step-by-step', label: 'Step-by-step' },
]

export function InlineAutoEnhance({
  value,
  onApply,
  workspace,
  targetFamily,
  context,
  maxLength,
  compact = false,
  disabled = false,
  className = '',
}: InlineAutoEnhanceProps) {
  const [rawMode, setRawMode] = useState(false)
  const [engineerMode, setEngineerMode] = useState(false)
  const [engineeringBusy, setEngineeringBusy] = useState(false)
  const [engineerError, setEngineerError] = useState<string | null>(null)
  const [liveModelLabel, setLiveModelLabel] = useState<string | null>(null)
  const [liveImprovements, setLiveImprovements] = useState<string[]>([])
  const [strategy, setStrategy] = useState<PromptStrategy>('auto')
  const [tone, setTone] = useState<PromptTone>('neutral')
  const [outputFormat, setOutputFormat] = useState<PromptOutputFormat>('auto')
  const [activeToolMode, setActiveToolMode] = useState<PromptToolMode | null>(null)
  const [showDiffPreview, setShowDiffPreview] = useState(false)
  const [inspectOpen, setInspectOpen] = useState(false)
  const [snapshot, setSnapshot] = useState<{ original: string; applied: string | null } | null>(null)
  const [lastResult, setLastResult] = useState<PromptCompileResult | null>(null)
  const [draftOptimized, setDraftOptimized] = useState('')
  const [copied, setCopied] = useState(false)
  const [popoverCoords, setPopoverCoords] = useState<{ top: number; left: number; width: number } | null>(null)

  const containerRef = useRef<HTMLDivElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)

  const clampText = useCallback(
    (text: string) => (maxLength && maxLength > 0 ? text.slice(0, maxLength) : text),
    [maxLength],
  )

  const hasText = value.trim().length > 0
  // Only treat snapshot as active while composer still holds our applied output or the exact original being inspected.
  const snapshotMatchesValue =
    snapshot !== null &&
    hasText &&
    (value === snapshot.applied || (inspectOpen && value === snapshot.original))
  const activeSnapshot = snapshotMatchesValue ? snapshot.original : null
  const activeInspectOpen = hasText && inspectOpen
  const inspectorPresence = usePresenceState(activeInspectOpen && Boolean(lastResult), 190)

  const updatePopoverPosition = useCallback(() => {
    if (typeof window === 'undefined' || !containerRef.current) return
    const rect = containerRef.current.getBoundingClientRect()
    const width = Math.min(Math.round(window.innerWidth * 0.92), 544)
    const left = Math.max(12, Math.min(rect.left, window.innerWidth - width - 12))
    const measuredHeight = popoverRef.current?.offsetHeight || 420
    const maxUsableHeight = Math.max(200, window.innerHeight - 24)
    const clampedHeight = Math.min(measuredHeight, maxUsableHeight)
    const aboveTop = rect.top - 8 - clampedHeight
    const top =
      aboveTop >= 12
        ? aboveTop
        : Math.max(12, Math.min(rect.bottom + 8, window.innerHeight - clampedHeight - 12))
    setPopoverCoords({ top, left, width })
  }, [])

  useEffect(() => {
    if (!activeInspectOpen) return
    const rafId = window.requestAnimationFrame(updatePopoverPosition)
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setInspectOpen(false)
      }
    }
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node | null
      if (!target) return
      if (containerRef.current?.contains(target) || popoverRef.current?.contains(target)) {
        return
      }
      setInspectOpen(false)
    }
    window.addEventListener('resize', updatePopoverPosition)
    window.addEventListener('scroll', updatePopoverPosition, true)
    window.addEventListener('keydown', handleKeyDown)
    document.addEventListener('mousedown', handlePointerDown)
    return () => {
      window.cancelAnimationFrame(rafId)
      window.removeEventListener('resize', updatePopoverPosition)
      window.removeEventListener('scroll', updatePopoverPosition, true)
      window.removeEventListener('keydown', handleKeyDown)
      document.removeEventListener('mousedown', handlePointerDown)
    }
  }, [activeInspectOpen, updatePopoverPosition])

  const buildEffectiveContext = useCallback(
    (nextTone: PromptTone = tone, nextFormat: PromptOutputFormat = outputFormat): PromptContextPayload | undefined => {
      const directives: string[] = []
      if (nextTone !== 'neutral') {
        const toneLabel = TONES.find((t) => t.id === nextTone)?.label ?? nextTone
        directives.push(`Tone: ${toneLabel}`)
      }
      if (nextFormat !== 'auto') {
        const fmtLabel = OUTPUT_FORMATS.find((f) => f.id === nextFormat)?.label ?? nextFormat
        directives.push(`Output Format: ${fmtLabel}`)
      }
      if (context?.domainNotes?.trim()) {
        directives.push(context.domainNotes.trim())
      }
      if (!context && directives.length === 0) return undefined
      return {
        ...context,
        ...(directives.length > 0 ? { domainNotes: directives.join('\n') } : {}),
      }
    },
    [context, outputFormat, tone],
  )

  const runOptimize = useCallback(
    (
      nextStrategy: PromptStrategy = strategy,
      openInspector = false,
      options?: {
        modeOverride?: PromptToolMode
        toneOverride?: PromptTone
        formatOverride?: PromptOutputFormat
        translateToEnglish?: boolean
        rawOverride?: boolean
      },
    ) => {
      const sourceText = activeSnapshot ?? value
      if (!sourceText.trim() || disabled) return

      const effectiveRaw = options?.rawOverride ?? rawMode
      const effectiveMode = options?.modeOverride ?? (nextStrategy === 'auto' ? 'auto' : 'enhance')
      const effectiveContext = buildEffectiveContext(options?.toneOverride ?? tone, options?.formatOverride ?? outputFormat)

      const compiled = compilePrompt({
        prompt: sourceText,
        workspace,
        mode: effectiveMode,
        targetFamily,
        strategy: nextStrategy,
        rawMode: effectiveRaw,
        translateToEnglish: options?.translateToEnglish,
        context: effectiveContext,
      })

      const clampedOptimized = clampText(compiled.optimizedPrompt)
      setLastResult(compiled)
      setDraftOptimized(clampedOptimized)
      setActiveToolMode(options?.modeOverride ?? null)

      if (!compiled.passThrough && !openInspector) {
        setSnapshot({ original: sourceText, applied: clampedOptimized })
        onApply(clampedOptimized)
      } else if (!compiled.passThrough && openInspector) {
        setSnapshot((prev) => ({
          original: activeSnapshot ?? sourceText,
          applied: prev && value === prev.applied ? prev.applied : null,
        }))
      }
      if (openInspector) {
        setInspectOpen(true)
      }
    },
    [
      activeSnapshot,
      buildEffectiveContext,
      clampText,
      disabled,
      onApply,
      outputFormat,
      rawMode,
      strategy,
      targetFamily,
      tone,
      value,
      workspace,
    ],
  )

  const runLiveEngineer = useCallback(
    async (
      nextStrategy: PromptStrategy = strategy,
      openInspector = true,
      options?: {
        applyImmediately?: boolean
        modeOverride?: PromptToolMode
        toneOverride?: PromptTone
        formatOverride?: PromptOutputFormat
        translateToEnglish?: boolean
        rawOverride?: boolean
      },
    ) => {
      const sourceText = activeSnapshot ?? value
      if (!sourceText.trim() || disabled || engineeringBusy) return

      const effectiveRaw = options?.rawOverride ?? rawMode
      const effectiveMode = options?.modeOverride ?? (nextStrategy === 'auto' ? 'auto' : 'enhance')
      const effectiveContext = buildEffectiveContext(options?.toneOverride ?? tone, options?.formatOverride ?? outputFormat)

      setEngineeringBusy(true)
      setEngineerError(null)
      setEngineerMode(openInspector)
      setActiveToolMode(options?.modeOverride ?? null)
      if (openInspector) setInspectOpen(true)

      try {
        const res = await fetch('/api/prompt-intelligence', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            action: 'compile',
            prompt: sourceText,
            workspace,
            mode: effectiveMode,
            targetFamily,
            strategy: nextStrategy,
            rawMode: effectiveRaw,
            translateToEnglish: options?.translateToEnglish,
            useLiveModel: !effectiveRaw,
            context: effectiveContext,
          }),
        })
        if (!res.ok) {
          throw new Error(`Prompt engineering returned ${res.status}`)
        }
        const data = (await res.json()) as PromptCompileResult & {
          improvements?: string[]
          modelUsed?: string | null
          source?: string
        }
        const clampedOptimized = clampText(data.optimizedPrompt || sourceText)
        setLastResult(data)
        setDraftOptimized(clampedOptimized)
        setLiveModelLabel(data.source === 'live-model' && data.modelUsed ? data.modelUsed : 'deterministic-engine')
        setLiveImprovements(Array.isArray(data.improvements) ? data.improvements.slice(0, 4) : [])

        if (!data.passThrough && options?.applyImmediately) {
          setSnapshot({ original: sourceText, applied: clampedOptimized })
          onApply(clampedOptimized)
        } else if (!data.passThrough) {
          setSnapshot((prev) => ({
            original: activeSnapshot ?? sourceText,
            applied: prev && value === prev.applied ? prev.applied : null,
          }))
        }
      } catch {
        // Fallback to instant deterministic compiler if live endpoint is unavailable
        const compiled = compilePrompt({
          prompt: sourceText,
          workspace,
          mode: effectiveMode,
          targetFamily,
          strategy: nextStrategy,
          rawMode: effectiveRaw,
          translateToEnglish: options?.translateToEnglish,
          context: effectiveContext,
        })
        const clampedOptimized = clampText(compiled.optimizedPrompt)
        setLastResult(compiled)
        setDraftOptimized(clampedOptimized)
        setLiveModelLabel('deterministic-engine')
        setLiveImprovements([])
        if (openInspector) {
          setEngineerError('Live model unavailable; used local deterministic prompt compiler.')
        }
        if (!compiled.passThrough && options?.applyImmediately) {
          setSnapshot({ original: sourceText, applied: clampedOptimized })
          onApply(clampedOptimized)
        }
      } finally {
        setEngineeringBusy(false)
      }
    },
    [
      activeSnapshot,
      buildEffectiveContext,
      clampText,
      disabled,
      engineeringBusy,
      onApply,
      outputFormat,
      rawMode,
      strategy,
      targetFamily,
      tone,
      value,
      workspace,
    ],
  )

  const handleRestore = useCallback(() => {
    if (activeSnapshot !== null) {
      onApply(activeSnapshot)
      setSnapshot(null)
      setLastResult(null)
      setLiveModelLabel(null)
      setLiveImprovements([])
      setEngineerError(null)
      setInspectOpen(false)
    }
  }, [activeSnapshot, onApply])

  const handleCopy = useCallback(async () => {
    const textToCopy = draftOptimized || lastResult?.optimizedPrompt || value
    if (!textToCopy.trim()) return
    try {
      await navigator.clipboard.writeText(textToCopy)
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch {
      // Clipboard unavailable
    }
  }, [draftOptimized, lastResult, value])

  const isEnhanced = snapshot !== null && snapshot.applied !== null && value === snapshot.applied && value !== snapshot.original

  const baselineSource = activeSnapshot ?? lastResult?.originalPrompt ?? value
  const tokensBefore = lastResult?.tokenEstimateBefore ?? estimateTokens(baselineSource)
  const tokensAfter = lastResult?.passThrough
    ? tokensBefore
    : estimateTokens(draftOptimized || lastResult?.optimizedPrompt || baselineSource)
  const tokenDelta = tokensAfter - tokensBefore
  const diffSegments = lastResult && !lastResult.passThrough
    ? computePromptDiff(baselineSource, draftOptimized || lastResult.optimizedPrompt)
    : []
  const addedWords = diffSegments
    .filter((s) => s.type === 'added')
    .reduce((acc, s) => acc + s.text.trim().split(/\s+/).filter(Boolean).length, 0)
  const removedWords = diffSegments
    .filter((s) => s.type === 'removed')
    .reduce((acc, s) => acc + s.text.trim().split(/\s+/).filter(Boolean).length, 0)

  const triggerInspectorCompile = (overrides?: {
    strategy?: PromptStrategy
    tone?: PromptTone
    outputFormat?: PromptOutputFormat
    modeOverride?: PromptToolMode
    translateToEnglish?: boolean
    rawOverride?: boolean
  }) => {
    const nextStrategy = overrides?.strategy ?? strategy
    if (engineerMode && !overrides?.rawOverride) {
      void runLiveEngineer(nextStrategy, true, {
        modeOverride: overrides?.modeOverride,
        toneOverride: overrides?.tone,
        formatOverride: overrides?.outputFormat,
        translateToEnglish: overrides?.translateToEnglish,
        rawOverride: overrides?.rawOverride,
      })
    } else {
      runOptimize(nextStrategy, true, {
        modeOverride: overrides?.modeOverride,
        toneOverride: overrides?.tone,
        formatOverride: overrides?.outputFormat,
        translateToEnglish: overrides?.translateToEnglish,
        rawOverride: overrides?.rawOverride,
      })
    }
  }

  const inspectorDialog =
    inspectorPresence.rendered && lastResult ? (
      <div
        ref={popoverRef}
        role="dialog"
        aria-label="Prompt Optimization Inspector"
        data-motion-id="MOTION-000211"
        data-presence={inspectorPresence.phase}
        style={
          popoverCoords
            ? {
                position: 'fixed',
                top: `${popoverCoords.top}px`,
                left: `${popoverCoords.left}px`,
                width: `${popoverCoords.width}px`,
                maxHeight: 'calc(100vh - 24px)',
              }
            : {
                position: 'fixed',
                bottom: '16px',
                right: '16px',
                width: 'min(92vw, 32rem)',
                maxHeight: 'calc(100vh - 24px)',
              }
        }
        className={`z-[70] overflow-y-auto rounded-xl border border-[var(--ds-line-strong)] bg-[var(--ds-panel)] p-3.5 shadow-2xl transition-[opacity,transform] duration-200 ease-out ${
          inspectorPresence.phase === 'entered'
            ? 'translate-y-0 scale-100 opacity-100'
            : 'pointer-events-none translate-y-1.5 scale-[0.98] opacity-0'
        }`}
      >
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--ds-ai)]" />
            <span className="text-xs font-semibold text-[var(--ds-text)]">
              {engineerMode ? 'Prompt Engineer' : 'Prompt Intelligence'} · {workspace}
            </span>
            {liveModelLabel && (
              <span className="rounded bg-[var(--ds-panel-2)] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[var(--ds-text-2)]">
                {liveModelLabel}
              </span>
            )}
            {lastResult.detectedLanguage.language !== 'english' && (
              <span className="rounded bg-[var(--ds-panel-2)] px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-[var(--ds-accent)]">
                {lastResult.detectedLanguage.language}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              role="switch"
              aria-checked={rawMode}
              onClick={() => {
                const nextRaw = !rawMode
                setRawMode(nextRaw)
                if (nextRaw && activeSnapshot !== null && isEnhanced) {
                  onApply(activeSnapshot)
                }
                triggerInspectorCompile({ rawOverride: nextRaw })
              }}
              className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                rawMode
                  ? 'border-[var(--ds-warning)]/50 bg-[var(--ds-warning)]/15 text-[var(--ds-warning)]'
                  : 'border-[var(--ds-line)] text-[var(--ds-text-2)] hover:bg-[var(--ds-hover)]'
              }`}
              title="Toggle Raw Mode (send prompt unmodified)"
            >
              Raw Mode: {rawMode ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              onClick={() => setInspectOpen(false)}
              aria-label="Close prompt inspector"
              className="rounded p-1 text-[var(--ds-text-3)] hover:bg-[var(--ds-hover)] hover:text-[var(--ds-text)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="mb-2 flex flex-wrap items-center gap-1">
          {STRATEGIES.map((item) => (
            <button
              key={item.id}
              type="button"
              disabled={rawMode || engineeringBusy}
              onClick={() => {
                setStrategy(item.id)
                triggerInspectorCompile({ strategy: item.id })
              }}
              className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors disabled:opacity-45 ${
                strategy === item.id && !activeToolMode
                  ? 'bg-[var(--ds-active)] text-[var(--ds-text)]'
                  : 'text-[var(--ds-text-2)] hover:bg-[var(--ds-hover)]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Tone & Output Format Controls */}
        <div className="mb-2 grid grid-cols-1 gap-2 rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-2)]/60 p-2 sm:grid-cols-2">
          <div>
            <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-[var(--ds-text-3)]">
              Tone
            </span>
            <div className="flex flex-wrap gap-1">
              {TONES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  disabled={rawMode || engineeringBusy}
                  onClick={() => {
                    setTone(item.id)
                    triggerInspectorCompile({ tone: item.id })
                  }}
                  className={`rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors disabled:opacity-45 ${
                    tone === item.id
                      ? 'bg-[var(--ds-accent)] text-white'
                      : 'bg-[var(--ds-panel)] text-[var(--ds-text-2)] hover:bg-[var(--ds-hover)]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-[var(--ds-text-3)]">
              Output Format
            </span>
            <div className="flex flex-wrap gap-1">
              {OUTPUT_FORMATS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  disabled={rawMode || engineeringBusy}
                  onClick={() => {
                    setOutputFormat(item.id)
                    triggerInspectorCompile({ outputFormat: item.id })
                  }}
                  className={`rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors disabled:opacity-45 ${
                    outputFormat === item.id
                      ? 'bg-[var(--ds-accent)] text-white'
                      : 'bg-[var(--ds-panel)] text-[var(--ds-text-2)] hover:bg-[var(--ds-hover)]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Quick Actions */}
        <div className="mb-2.5 flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-semibold uppercase tracking-wide text-[var(--ds-text-3)]">
            Quick:
          </span>
          <button
            type="button"
            disabled={rawMode || engineeringBusy}
            onClick={() => triggerInspectorCompile({ modeOverride: 'compress' })}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors disabled:opacity-45 ${
              activeToolMode === 'compress'
                ? 'border-[var(--ds-accent)] bg-[var(--ds-accent-soft)] text-[var(--ds-accent)]'
                : 'border-[var(--ds-line)] bg-[var(--ds-panel-2)] text-[var(--ds-text-2)] hover:bg-[var(--ds-hover)]'
            }`}
          >
            <Minimize2 className="h-3 w-3" />
            <span>Compress</span>
          </button>
          <button
            type="button"
            disabled={rawMode || engineeringBusy}
            onClick={() => runOptimize(strategy, true, { modeOverride: 'variations' })}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors disabled:opacity-45 ${
              activeToolMode === 'variations'
                ? 'border-[var(--ds-accent)] bg-[var(--ds-accent-soft)] text-[var(--ds-accent)]'
                : 'border-[var(--ds-line)] bg-[var(--ds-panel-2)] text-[var(--ds-text-2)] hover:bg-[var(--ds-hover)]'
            }`}
          >
            <Sparkles className="h-3 w-3" />
            <span>Variations</span>
          </button>
          <button
            type="button"
            disabled={rawMode || engineeringBusy}
            onClick={() => triggerInspectorCompile({ translateToEnglish: true })}
            className="inline-flex items-center gap-1 rounded-md border border-[var(--ds-line)] bg-[var(--ds-panel-2)] px-2 py-0.5 text-[11px] font-medium text-[var(--ds-text-2)] transition-colors hover:bg-[var(--ds-hover)] disabled:opacity-45"
          >
            <Languages className="h-3 w-3" />
            <span>Translate to English</span>
          </button>
        </div>

        <div
          key={`${strategy}-${lastResult.passThrough ? 'pass' : 'opt'}-${tokensAfter}`}
          data-motion-id="MOTION-000212"
          className="omni-tab-enter"
        >
          {lastResult.passThrough ? (
            <p className="mb-2.5 rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-2)] px-2.5 py-2 text-xs text-[var(--ds-text-2)]">
              Pass-through: {lastResult.passThroughReason}
            </p>
          ) : (
            <>
              {/* Token & Diff Summary Bar */}
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-[var(--ds-text-2)]">
                    ~{tokensBefore} → ~{tokensAfter} tok
                  </span>
                  <span
                    className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                      tokenDelta <= 0
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                        : 'bg-[var(--ds-panel-2)] text-[var(--ds-text-2)]'
                    }`}
                  >
                    {tokenDelta > 0 ? `+${tokenDelta}` : tokenDelta} tok
                  </span>
                  <span className="font-mono text-[10px] text-[var(--ds-text-3)]">
                    +{addedWords} / -{removedWords} words
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowDiffPreview((prev) => !prev)}
                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium text-[var(--ds-text-2)] hover:bg-[var(--ds-hover)]"
                >
                  <GitCompare className="h-3 w-3" />
                  <span>{showDiffPreview ? 'Hide Diff' : 'Show Diff'}</span>
                </button>
              </div>

              {showDiffPreview && diffSegments.length > 0 && (
                <div className="mb-2 max-h-28 overflow-y-auto rounded-lg border border-[var(--ds-line)] bg-[var(--ds-bg)] p-2 font-mono text-[11px] leading-relaxed">
                  {diffSegments.map((seg, idx) => (
                    <span
                      key={idx}
                      className={
                        seg.type === 'added'
                          ? 'rounded bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                          : seg.type === 'removed'
                            ? 'rounded bg-rose-500/20 text-rose-700 line-through dark:text-rose-300'
                            : 'text-[var(--ds-text-2)]'
                      }
                    >
                      {seg.text}
                    </span>
                  ))}
                </div>
              )}

              {lastResult.variations && lastResult.variations.length > 0 && (
                <div className="mb-2 flex flex-wrap gap-1">
                  {lastResult.variations.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setDraftOptimized(clampText(v.prompt))}
                      className={`rounded-md border px-2 py-1 text-[10px] font-medium transition-colors ${
                        draftOptimized.trim() === clampText(v.prompt).trim()
                          ? 'border-[var(--ds-accent)] bg-[var(--ds-accent-soft)] text-[var(--ds-accent)]'
                          : 'border-[var(--ds-line)] bg-[var(--ds-panel-2)] text-[var(--ds-text-2)] hover:bg-[var(--ds-hover)]'
                      }`}
                      title={v.rationale}
                    >
                      {v.label} (~{v.tokenEstimate}t)
                    </button>
                  ))}
                </div>
              )}

              <textarea
                value={draftOptimized}
                onChange={(e) => setDraftOptimized(clampText(e.target.value))}
                maxLength={maxLength}
                rows={5}
                aria-label="Editable optimized prompt"
                className="mb-2.5 w-full resize-y rounded-lg border border-[var(--ds-line)] bg-[var(--ds-bg)] p-2.5 font-mono text-xs text-[var(--ds-text)] focus:border-[var(--ds-accent)] focus:outline-none"
              />
            </>
          )}

          {engineerError && (
            <p className="mb-2 rounded-md border border-[var(--ds-warning)]/40 bg-[var(--ds-panel-2)] px-2 py-1 text-[11px] text-[var(--ds-warning)]">
              {engineerError}
            </p>
          )}

          {liveImprovements.length > 0 && (
            <div className="mb-2.5 rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-2)] px-2.5 py-2">
              <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--ds-text-3)]">
                Key upgrades
              </p>
              <ul className="list-disc space-y-0.5 pl-4 text-[11px] text-[var(--ds-text-2)]">
                {liveImprovements.map((imp, idx) => (
                  <li key={idx}>{imp}</li>
                ))}
              </ul>
            </div>
          )}

          {lastResult.diagnostics.length > 0 && (
            <div className="mb-2.5 space-y-1">
              {lastResult.diagnostics.slice(0, 2).map((d) => (
                <div
                  key={d.id}
                  className="rounded-md border border-[var(--ds-line)] bg-[var(--ds-panel-2)] px-2 py-1.5 text-[11px] text-[var(--ds-text-2)]"
                >
                  <span className="font-semibold text-[var(--ds-text)]">{d.title}:</span> {d.detail}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--ds-line)] px-2 text-xs text-[var(--ds-text-2)] hover:bg-[var(--ds-hover)]"
            >
              {copied ? <Check className="h-3 w-3 text-[var(--ds-success)]" /> : <Copy className="h-3 w-3" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
            <button
              type="button"
              disabled={engineeringBusy}
              onClick={() => {
                if (engineerMode) {
                  void runLiveEngineer(strategy, true)
                } else {
                  runOptimize(strategy, true)
                }
              }}
              className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--ds-line)] px-2 text-xs text-[var(--ds-text-2)] hover:bg-[var(--ds-hover)] disabled:opacity-50"
            >
              {engineeringBusy ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />}
              <span>{engineeringBusy ? 'Engineering…' : 'Recompile'}</span>
            </button>
          </div>
          <div className="flex items-center gap-1.5">
            {activeSnapshot !== null && isEnhanced && (
              <button
                type="button"
                onClick={handleRestore}
                className="inline-flex h-7 items-center rounded-md px-2 text-xs text-[var(--ds-text-2)] hover:bg-[var(--ds-hover)]"
              >
                Restore original
              </button>
            )}
            {!lastResult.passThrough && (
              <button
                type="button"
                onClick={() => {
                  const orig = activeSnapshot ?? value
                  const finalDraft = clampText(draftOptimized)
                  setSnapshot({ original: orig, applied: finalDraft })
                  onApply(finalDraft)
                  setInspectOpen(false)
                }}
                className="inline-flex h-7 items-center rounded-md bg-[var(--ds-accent)] px-3 text-xs font-medium text-white hover:opacity-95"
              >
                Apply to composer
              </button>
            )}
          </div>
        </div>
      </div>
    ) : null

  return (
    <div ref={containerRef} className={`relative inline-flex flex-wrap items-center gap-1.5 ${className}`}>
      <div className="group relative inline-flex h-7 items-center overflow-hidden rounded-full border border-[var(--ds-line-strong)] bg-[var(--ds-panel-2)] p-[1px] shadow-xs transition-all duration-200 hover:border-[var(--ds-accent)]/60 hover:shadow-[0_0_16px_-4px_var(--ds-accent)]">
        {/* Subtle animated prismatic sheen on hover / active */}
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 rounded-full bg-gradient-to-r from-[var(--ds-ai)]/15 via-[var(--ds-accent)]/20 to-[var(--ds-ai)]/15 opacity-0 transition-opacity duration-300 group-hover:opacity-100 ${
            engineeringBusy || isEnhanced ? 'opacity-100 animate-pulse' : ''
          }`}
        />

        <button
          type="button"
          data-motion-id="MOTION-000213"
          disabled={disabled || !hasText || rawMode || engineeringBusy}
          onClick={() => {
            void runLiveEngineer(strategy, false, { applyImmediately: true })
          }}
          title={
            rawMode
              ? 'Raw mode active — prompt will not be modified'
              : 'Enhance prompt with tailored AI rewriting'
          }
          className="relative z-10 inline-flex h-full items-center gap-1.5 rounded-l-full px-2.5 text-[11px] font-medium text-[var(--ds-text)] transition-transform duration-150 active:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-45"
        >
          {engineeringBusy ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--ds-accent)]" />
          ) : (
            <Sparkles className="h-3.5 w-3.5 text-[var(--ds-ai)] transition-transform duration-300 group-hover:rotate-12 group-hover:scale-110" />
          )}
          <span>{rawMode ? 'Raw' : isEnhanced ? 'Enhanced' : 'Enhance'}</span>
        </button>

        <span aria-hidden="true" className="relative z-10 h-3.5 w-[1px] bg-[var(--ds-line-strong)]" />

        <button
          type="button"
          data-testid="chat-prompt-engineer-btn"
          disabled={disabled || engineeringBusy}
          onClick={() => {
            if (!hasText) {
              const next = !rawMode
              setRawMode(next)
              return
            }
            if (activeInspectOpen) {
              setInspectOpen(false)
            } else {
              void runLiveEngineer(strategy, true)
            }
          }}
          aria-expanded={activeInspectOpen}
          title="Open AI Prompt Engineer, Inspector & Raw mode"
          className={`relative z-10 inline-flex h-full items-center gap-1 rounded-r-full px-2 text-[11px] font-medium transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-45 ${
            activeInspectOpen
              ? 'bg-[var(--ds-accent-soft)] text-[var(--ds-accent)]'
              : rawMode
                ? 'text-[var(--ds-warning)] hover:bg-[var(--ds-hover)]'
                : 'text-[var(--ds-text-2)] hover:bg-[var(--ds-hover)] hover:text-[var(--ds-text)]'
          }`}
        >
          <Wand2 className="h-3 w-3 transition-transform duration-200 group-hover:scale-110" />
          {!compact && <span>AI</span>}
        </button>
      </div>

      {inspectorDialog && typeof document !== 'undefined'
        ? createPortal(inspectorDialog, document.body)
        : inspectorDialog}
    </div>
  )
}
