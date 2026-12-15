'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown, Cpu, Lock, Sparkles } from 'lucide-react'
import { FLAGSHIP_MODELS } from '@/lib/flagship-models'
import { ModelSelectionMorph } from '@/components/motion/ai-workflow/ModelSelectionMorph'
import { usePresenceState } from '@/lib/motion/presence'
import { useMotion } from '@/providers/MotionProvider'

export function chatModelLabel(name: string) {
  return name.replace(/:free\b|\s*\((?:latest|local|free)\)|\s*·\s*(?:local|free)\b/gi, '').trim()
}

type Model = {
  id: string
  displayName: string
  providerModelId: string
  contextWindow: number | null
  maxOutputTokens: number | null
  capabilities: unknown
  provider: { key: string; name: string; costCurrency: string }
}

interface ModelSelectorProps {
  models: Model[]
  modelId: string
  setModelId: (id: string) => void
  autoMode: boolean
  setAutoMode: (auto: boolean) => void
  selectedNeedsConsent: boolean
  trainingConsent: boolean
  setTrainingConsent: (consent: boolean) => void
  busy: boolean
  recommending: boolean
  hasMedia: boolean
}

type SelectableOption =
  | { kind: 'auto'; value: 'auto'; label: string; providerKey: 'auto'; providerName: string; disabled: boolean }
  | {
      kind: 'model'
      value: string
      label: string
      providerKey: string
      providerName: string
      model: Model
      disabled: boolean
    }

function formatTokenCount(n: number | null | undefined): string | null {
  if (!n || n <= 0) return null
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n % 1_000_000 === 0 ? 0 : 1)}M`
  if (n >= 1_000) return `${Math.round(n / 1_000)}K`
  return String(n)
}

function extractCapabilityTags(capabilities: unknown): string[] {
  if (!capabilities || typeof capabilities !== 'object') return []
  const rec = capabilities as Record<string, unknown>
  const tags: string[] = []
  if (rec.vision === true || rec.imageInput === true) tags.push('Vision')
  if (rec.tools === true || rec.functionCalling === true) tags.push('Tools')
  if (rec.reasoning === true || rec.supportsEffort === true) tags.push('Reasoning')
  if (rec.streaming === true) tags.push('Streaming')
  if (rec.json === true || rec.structuredOutputs === true) tags.push('JSON')
  return tags.slice(0, 4)
}

/**
 * MOTION-0128: Morphing geometric SVG emblem keyed by provider identity.
 */
function ProviderEmblem({ providerKey, animated }: { providerKey: string; animated: boolean }) {
  const key = providerKey.toLowerCase()
  const accent =
    key === 'auto'
      ? 'text-[var(--ds-accent)]'
      : key.includes('openai')
        ? 'text-emerald-500'
        : key.includes('anthropic') || key.includes('claude')
          ? 'text-amber-500'
          : key.includes('google') || key.includes('gemini')
            ? 'text-blue-500'
            : key.includes('deepseek')
              ? 'text-cyan-500'
              : key.includes('groq')
                ? 'text-orange-500'
                : key.includes('nvidia')
                  ? 'text-lime-500'
                  : key.includes('cohere')
                    ? 'text-teal-500'
                    : key.includes('openrouter')
                      ? 'text-indigo-500'
                      : key.includes('sambanova')
                        ? 'text-rose-500'
                        : key.includes('cloudflare')
                          ? 'text-amber-500'
                          : key.includes('mistral')
                            ? 'text-orange-500'
                            : key.includes('pollinations')
                              ? 'text-pink-500'
                              : key.includes('ovh')
                                ? 'text-sky-500'
                                : 'text-violet-500'

  return (
    <span
      key={key}
      data-motion-id="MOTION-0128"
      style={
        animated
          ? { animation: 'omniEmblemMorph 260ms cubic-bezier(0.34, 1.56, 0.64, 1) both' }
          : undefined
      }
      className={`inline-flex h-4 w-4 shrink-0 items-center justify-center ${accent}`}
      aria-hidden="true"
    >
      {key === 'auto' ? (
        <Sparkles className="h-3.5 w-3.5" strokeWidth={2} />
      ) : key.includes('openai') ? (
        <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.5">
          <polygon points="8,1.8 13.4,4.9 13.4,11.1 8,14.2 2.6,11.1 2.6,4.9" />
          <circle cx="8" cy="8" r="2" fill="currentColor" />
        </svg>
      ) : key.includes('anthropic') || key.includes('claude') ? (
        <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.6">
          <path d="M4 13L8 3l4 10" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M5.6 9.5h4.8" strokeLinecap="round" />
        </svg>
      ) : key.includes('google') || key.includes('gemini') ? (
        <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="currentColor">
          <path d="M8 1.5C8.5 5 11 7.5 14.5 8 11 8.5 8.5 11 8 14.5 7.5 11 5 8.5 1.5 8 5 7.5 7.5 5 8 1.5Z" />
        </svg>
      ) : key.includes('deepseek') ? (
        <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.5">
          <circle cx="8" cy="8" r="5.5" />
          <path d="M5 8.5c1.2-2.2 4.8-2.2 6 0" strokeLinecap="round" />
        </svg>
      ) : key.includes('groq') ? (
        <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.6">
          <path d="M9.2 1.8 3.8 8.8h4l-1 5.4 5.4-7h-4l1-5.4Z" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ) : (
        <Cpu className="h-3.5 w-3.5" strokeWidth={1.8} />
      )}
    </span>
  )
}

export function ModelSelector({
  models,
  modelId,
  setModelId,
  autoMode,
  setAutoMode,
  selectedNeedsConsent,
  trainingConsent,
  setTrainingConsent,
  busy,
  recommending,
  hasMedia,
}: ModelSelectorProps) {
  const { effectiveQuality } = useMotion()
  const animated = effectiveQuality !== 'static'
  const [open, setOpen] = useState(false)
  const presence = usePresenceState(open, 200)
  const [highlightedIdx, setHighlightedIdx] = useState(0)
  const [coords, setCoords] = useState<{ top?: number; bottom?: number; left: number; openUp: boolean }>({
    left: 16,
    bottom: 80,
    openUp: true,
  })
  const [pillRect, setPillRect] = useState<{ top: number; height: number; visible: boolean }>({
    top: 0,
    height: 36,
    visible: false,
  })

  const triggerRef = useRef<HTMLButtonElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  const selectedModel = models.find((model) => model.id === modelId)
  const isAuto = autoMode && !hasMedia
  const label = isAuto ? 'Auto route' : chatModelLabel(selectedModel?.displayName ?? 'Choose model')
  const activeProviderKey = isAuto ? 'auto' : selectedModel?.provider.key ?? 'local'
  const controlDisabled = busy || recommending

  const options = useMemo<SelectableOption[]>(() => {
    const autoOpt: SelectableOption = {
      kind: 'auto',
      value: 'auto',
      label: 'Auto route (recommended)',
      providerKey: 'auto',
      providerName: 'Adaptive Router',
      disabled: !models.length || hasMedia || selectedNeedsConsent,
    }
    const modelOpts: SelectableOption[] = models.map((model) => ({
      kind: 'model',
      value: model.id,
      label: chatModelLabel(model.displayName),
      providerKey: model.provider.key,
      providerName: model.provider.name,
      model,
      disabled: false,
    }))
    return [autoOpt, ...modelOpts]
  }, [hasMedia, models, selectedNeedsConsent])

  const unavailableLineup = useMemo(
    () =>
      FLAGSHIP_MODELS.filter(
        (entry) =>
          !models.some((model) => model.provider.key === entry.key && model.providerModelId === entry.modelId),
      ),
    [models],
  )

  const highlightedIdxRef = useRef(highlightedIdx)
  const optionsRef = useRef(options)
  const currentValueRef = useRef(isAuto ? 'auto' : modelId)

  useEffect(() => {
    highlightedIdxRef.current = highlightedIdx
  }, [highlightedIdx])

  useEffect(() => {
    optionsRef.current = options
    currentValueRef.current = isAuto ? 'auto' : modelId
  }, [isAuto, modelId, options])

  const updateAnchor = useCallback(() => {
    const rect = triggerRef.current?.getBoundingClientRect()
    if (!rect) return
    const panelWidth = Math.min(352, window.innerWidth - 24)
    const spaceAbove = rect.top
    const spaceBelow = window.innerHeight - rect.bottom
    const openUp = spaceAbove > 280 || spaceAbove >= spaceBelow
    const left = Math.max(12, Math.min(rect.left, window.innerWidth - panelWidth - 12))
    const next: { top?: number; bottom?: number; left: number; openUp: boolean } = openUp
      ? { left, bottom: Math.max(12, window.innerHeight - rect.top + 8), openUp: true }
      : { left, top: Math.max(12, rect.bottom + 8), openUp: false }
    setCoords((prev) =>
      prev.left === next.left &&
      prev.top === next.top &&
      prev.bottom === next.bottom &&
      prev.openUp === next.openUp
        ? prev
        : next,
    )
  }, [])

  const selectOption = useCallback(
    (opt: SelectableOption) => {
      if (opt.disabled) return
      if (opt.kind === 'auto') {
        setAutoMode(true)
      } else {
        setAutoMode(false)
        setModelId(opt.value)
        setTrainingConsent(false)
      }
      setOpen(false)
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('omni:model-switched', {
            detail: { modelId: opt.value, providerKey: opt.providerKey },
          }),
        )
      }
    },
    [setAutoMode, setModelId, setTrainingConsent],
  )

  // Initialize anchor & highlighted row strictly once when the menu opens
  useEffect(() => {
    if (!open) return
    const raf = window.requestAnimationFrame(() => {
      updateAnchor()
      const idx = optionsRef.current.findIndex((o) => o.value === currentValueRef.current)
      setHighlightedIdx(idx >= 0 ? idx : 0)
    })
    return () => window.cancelAnimationFrame(raf)
  }, [open, updateAnchor])

  // Keyboard navigation, outside click, and outer-page scroll listeners (never reset highlightedIdx on hover)
  useEffect(() => {
    if (!open) return

    const onKeyDown = (e: KeyboardEvent) => {
      const currentOptions = optionsRef.current
      if (e.key === 'Escape') {
        e.preventDefault()
        setOpen(false)
        triggerRef.current?.focus()
      } else if (e.key === 'ArrowDown') {
        e.preventDefault()
        setHighlightedIdx((prev) => (prev + 1) % Math.max(1, currentOptions.length))
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        setHighlightedIdx((prev) => (prev - 1 + currentOptions.length) % Math.max(1, currentOptions.length))
      } else if (e.key === 'Home') {
        e.preventDefault()
        setHighlightedIdx(0)
      } else if (e.key === 'End') {
        e.preventDefault()
        setHighlightedIdx(Math.max(0, currentOptions.length - 1))
      } else if (e.key === 'Enter') {
        e.preventDefault()
        const target = currentOptions[highlightedIdxRef.current]
        if (target && !target.disabled) selectOption(target)
      }
    }

    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as Node
      if (
        triggerRef.current &&
        !triggerRef.current.contains(target) &&
        (!popoverRef.current || !popoverRef.current.contains(target))
      ) {
        setOpen(false)
      }
    }

    const onWindowScroll = (e: Event) => {
      if (e.target instanceof Node && popoverRef.current?.contains(e.target)) return
      updateAnchor()
    }

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('mousedown', onMouseDown)
    window.addEventListener('resize', updateAnchor)
    window.addEventListener('scroll', onWindowScroll, true)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('mousedown', onMouseDown)
      window.removeEventListener('resize', updateAnchor)
      window.removeEventListener('scroll', onWindowScroll, true)
    }
  }, [open, selectOption, updateAnchor])

  // Measure highlighted option for elastic sliding highlight pill (MOTION-0129)
  useEffect(() => {
    if (!presence.rendered || !listRef.current) return
    const raf = window.requestAnimationFrame(() => {
      const list = listRef.current
      if (!list) return
      const el = list.querySelector<HTMLElement>(`[data-model-opt-idx="${highlightedIdx}"]`)
      if (!el) {
        setPillRect((prev) => (prev.visible ? { ...prev, visible: false } : prev))
        return
      }
      setPillRect({ top: el.offsetTop, height: el.offsetHeight, visible: true })
    })
    return () => window.cancelAnimationFrame(raf)
  }, [highlightedIdx, options.length, presence.rendered])

  const inspectedOption = options[highlightedIdx] ?? options.find((o) => o.value === (isAuto ? 'auto' : modelId))
  const inspectedModel = inspectedOption?.kind === 'model' ? inspectedOption.model : selectedModel
  const inspectedCaps = inspectedModel ? extractCapabilityTags(inspectedModel.capabilities) : []
  const ctxLabel = formatTokenCount(inspectedModel?.contextWindow)
  const outLabel = formatTokenCount(inspectedModel?.maxOutputTokens)

  const handleTriggerPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!animated || !triggerRef.current || controlDisabled) return
    const rect = triggerRef.current.getBoundingClientRect()
    const nx = (e.clientX - rect.left) / Math.max(1, rect.width) - 0.5
    const ny = (e.clientY - rect.top) / Math.max(1, rect.height) - 0.5
    triggerRef.current.style.transform = `translate3d(${(nx * 3.5).toFixed(2)}px, ${(ny * 2.5).toFixed(2)}px, 0)`
  }

  const handleTriggerPointerLeave = () => {
    if (!triggerRef.current) return
    triggerRef.current.style.transform = ''
  }

  const handlePopoverPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!animated || !popoverRef.current) return
    const rect = popoverRef.current.getBoundingClientRect()
    popoverRef.current.style.setProperty('--mx', `${e.clientX - rect.left}px`)
    popoverRef.current.style.setProperty('--my', `${e.clientY - rect.top}px`)
  }

  const portalPanel =
    presence.rendered && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={popoverRef}
            onPointerMove={handlePopoverPointerMove}
            data-motion-id="MOTION-000442"
            data-motion-tier="S+"
            data-motion-legacy-id="MOTION-0127"
            data-state={presence.phase}
            style={{
              position: 'fixed',
              left: `${coords.left}px`,
              top: coords.top !== undefined ? `${coords.top}px` : undefined,
              bottom: coords.bottom !== undefined ? `${coords.bottom}px` : undefined,
              width: 'min(22rem, calc(100vw - 1.5rem))',
              zIndex: 80,
              transformOrigin: coords.openUp ? 'bottom left' : 'top left',
              animation: !animated
                ? 'none'
                : presence.phase === 'exiting'
                  ? 'omniModelMenuOut 185ms cubic-bezier(0.2, 0, 0, 1) both'
                  : 'omniModelMenuIn 230ms cubic-bezier(0.16, 1, 0.3, 1) both',
            }}
            className="overflow-hidden rounded-2xl border border-[var(--ds-line-strong)] bg-[var(--ds-panel)]/95 shadow-2xl backdrop-blur-xl"
          >
            {/* Subtle cursor-following optical sheen */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 opacity-60"
              style={{
                background:
                  'radial-gradient(220px circle at var(--mx, 50%) var(--my, 30%), rgba(99, 102, 241, 0.11), transparent 70%)',
              }}
            />

            <div className="relative z-10 border-b border-[var(--ds-line)] px-3.5 py-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--ds-text-3)]">
                  Select AI Model
                </span>
                <span className="text-[10px] text-[var(--ds-text-3)]">
                  {models.length} configured
                </span>
              </div>
            </div>

            <div
              ref={listRef}
              role="listbox"
              aria-label="Preferred model"
              className="omni-scrollbar-subtle relative z-10 max-h-64 overflow-y-auto p-1.5"
            >
              {/* MOTION-0129: Elastic sliding option pill */}
              {pillRect.visible && options.length > 0 && (
                <div
                  aria-hidden="true"
                  data-motion-id="MOTION-0129"
                  style={{
                    transform: `translate3d(0, ${pillRect.top}px, 0)`,
                    height: `${pillRect.height}px`,
                    transition: animated
                      ? 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1), height 180ms ease'
                      : 'none',
                  }}
                  className="pointer-events-none absolute inset-x-1.5 top-0 z-0 rounded-xl border border-[var(--ds-line-strong)]/60 bg-[var(--ds-hover)]"
                />
              )}

              {options.map((opt, idx) => {
                const isSelected = opt.kind === 'auto' ? isAuto : !isAuto && opt.value === modelId
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    disabled={opt.disabled}
                    data-model-opt-idx={idx}
                    data-motion-id={idx === 0 ? 'MOTION-0130' : undefined}
                    onMouseEnter={() => setHighlightedIdx(idx)}
                    onClick={() => selectOption(opt)}
                    style={
                      animated && idx < 10
                        ? {
                            animation: `omniPaletteRowIn 200ms cubic-bezier(0.16, 1, 0.3, 1) ${idx * 20}ms both`,
                          }
                        : undefined
                    }
                    className={`relative z-10 flex w-full cursor-pointer items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                      isSelected ? 'text-[var(--ds-text)]' : 'text-[var(--ds-text-2)] hover:text-[var(--ds-text)]'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-2)]">
                        <ProviderEmblem providerKey={opt.providerKey} animated={false} />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-[var(--ds-text)]">{opt.label}</p>
                        <p className="truncate text-[10px] text-[var(--ds-text-3)]">{opt.providerName}</p>
                      </div>
                    </div>
                    {isSelected && (
                      <Check
                        className="h-3.5 w-3.5 shrink-0 text-[var(--ds-accent)]"
                        strokeWidth={2.25}
                        aria-hidden="true"
                      />
                    )}
                  </button>
                )
              })}

              {unavailableLineup.length > 0 && (
                <div className="mt-2 border-t border-[var(--ds-line)] pt-2">
                  <p className="px-2.5 pb-1 font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--ds-text-3)]">
                    Flagship models · verification required
                  </p>
                  {unavailableLineup.map((entry) => (
                    <div
                      key={`${entry.key}:${entry.modelId}`}
                      aria-disabled="true"
                      className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-[11px] text-[var(--ds-text-3)] opacity-65"
                    >
                      <span className="truncate">{chatModelLabel(entry.label)}</span>
                      <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* MOTION-0131: Live real-metadata capability footer */}
            <div
              data-motion-id="MOTION-0131"
              className="relative z-10 border-t border-[var(--ds-line)] bg-[var(--ds-panel-2)]/75 px-3.5 py-2"
            >
              {inspectedOption?.kind === 'auto' ? (
                <p className="text-[11px] text-[var(--ds-text-2)]">
                  Automatically selects the best available configured model for each prompt.
                </p>
              ) : inspectedModel ? (
                <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-[var(--ds-text-2)]">
                  <span className="font-medium text-[var(--ds-text)]">{inspectedModel.provider.name}</span>
                  {ctxLabel && (
                    <span className="rounded border border-[var(--ds-line)] bg-[var(--ds-panel)] px-1.5 py-0.5 font-mono">
                      {ctxLabel} ctx
                    </span>
                  )}
                  {outLabel && (
                    <span className="rounded border border-[var(--ds-line)] bg-[var(--ds-panel)] px-1.5 py-0.5 font-mono">
                      {outLabel} out
                    </span>
                  )}
                  {inspectedCaps.map((cap) => (
                    <span
                      key={cap}
                      className="rounded border border-[var(--ds-line)] bg-[var(--ds-panel)] px-1.5 py-0.5 text-[var(--ds-text-2)]"
                    >
                      {cap}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-[var(--ds-text-3)]">No verified model configured.</p>
              )}
            </div>
          </div>,
          document.body,
        )
      : null

  return (
    <div className="relative min-w-0">
      <div className="flex flex-wrap items-center justify-end gap-1.5 text-xs font-medium">
        <button
          ref={triggerRef}
          type="button"
          disabled={controlDisabled}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-label={`Preferred model: ${label}`}
          title={label}
          data-motion-id="MOTION-0132"
          onPointerMove={handleTriggerPointerMove}
          onPointerLeave={handleTriggerPointerLeave}
          onClick={() => {
            if (!open) updateAnchor()
            setOpen((prev) => !prev)
          }}
          className={`relative flex h-8 min-w-0 max-w-[46vw] cursor-pointer items-center gap-1.5 rounded-xl border px-2.5 text-xs font-medium text-[var(--omni-text)] transition-[border-color,background-color,box-shadow,transform] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--omni-ring)] disabled:cursor-not-allowed disabled:opacity-55 sm:max-w-60 ${
            open
              ? 'border-[var(--ds-accent)] bg-[var(--omni-surface-2)] ring-2 ring-[var(--ds-accent-soft)]'
              : 'border-[var(--omni-border)] bg-[var(--omni-surface-2)] hover:border-[var(--omni-border-strong)]'
          }`}
        >
          <ProviderEmblem providerKey={activeProviderKey} animated={animated} />
          <span className="truncate">
            <ModelSelectionMorph modelKey={isAuto ? 'auto' : modelId} modelLabel={label} />
          </span>
          <ChevronDown
            data-motion-id="MOTION-0133"
            className={`h-3.5 w-3.5 shrink-0 text-[var(--omni-text-subtle)] transition-transform duration-220 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${
              open ? 'rotate-180 text-[var(--ds-accent)]' : 'rotate-0'
            }`}
            aria-hidden="true"
          />
        </button>

        {recommending && (
          <span
            data-motion-id="MOTION-0135"
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--ds-accent)]/35 bg-[var(--ds-accent-soft)] px-2 py-0.5 text-[10px] font-medium text-[var(--ds-accent)]"
          >
            <span className="h-1.5 w-1.5 animate-ping rounded-full bg-[var(--ds-accent)]" aria-hidden="true" />
            Routing…
          </span>
        )}

        {selectedNeedsConsent && (
          <label className="order-last flex w-full max-w-3xl items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs leading-5 text-amber-900 dark:text-amber-200">
            <input
              className="mt-1 rounded border-[var(--omni-border)] text-[var(--omni-accent)] focus:ring-[var(--omni-ring)]"
              type="checkbox"
              checked={trainingConsent}
              disabled={controlDisabled}
              onChange={(event) => setTrainingConsent(event.target.checked)}
            />
            <span>
              I agree to send this chat&apos;s prompts and history to Kilo&apos;s free route, which may collect data
              for model training. Avoid confidential info.
            </span>
          </label>
        )}
      </div>

      {portalPanel}
    </div>
  )
}
