'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronUp, Gauge, RotateCcw, Sparkles, Zap } from 'lucide-react'
import {
  EFFORT_LEVEL_META,
  SPEED_PREFERENCE_META,
  type EffortLevel,
  type ModelControlCapabilities,
  type SpeedPreference,
} from '@/lib/model-capabilities'

interface ModelEffortSelectorProps {
  modelName?: string
  capabilities: ModelControlCapabilities
  effort: EffortLevel
  speed: SpeedPreference
  onEffortChange: (effort: EffortLevel) => void
  onSpeedChange: (speed: SpeedPreference) => void
  onReset: () => void
  disabled?: boolean
}

const EFFORT_ACCENTS: Record<
  EffortLevel,
  {
    pillBg: string
    pillBorder: string
    pillText: string
    barColor: string
    activeTrack: string
    glow: string
    bars: number
  }
> = {
  minimal: {
    pillBg: 'bg-sky-500/12 dark:bg-sky-400/15',
    pillBorder: 'border-sky-500/35',
    pillText: 'text-sky-700 dark:text-sky-300',
    barColor: 'bg-sky-500 dark:bg-sky-400',
    activeTrack: 'bg-gradient-to-r from-sky-500 to-cyan-500 text-white shadow-sm shadow-sky-500/25',
    glow: 'shadow-[0_0_16px_-4px_rgba(14,165,233,0.45)]',
    bars: 1,
  },
  light: {
    pillBg: 'bg-emerald-500/14 dark:bg-emerald-400/16',
    pillBorder: 'border-emerald-500/40',
    pillText: 'text-emerald-700 dark:text-emerald-300',
    barColor: 'bg-emerald-500 dark:bg-emerald-400',
    activeTrack: 'bg-gradient-to-r from-emerald-500 to-teal-500 text-white shadow-sm shadow-emerald-500/30',
    glow: 'shadow-[0_0_16px_-4px_rgba(16,185,129,0.48)]',
    bars: 2,
  },
  medium: {
    pillBg: 'bg-violet-500/14 dark:bg-violet-400/18',
    pillBorder: 'border-violet-500/40',
    pillText: 'text-violet-700 dark:text-violet-300',
    barColor: 'bg-violet-500 dark:bg-violet-400',
    activeTrack: 'bg-gradient-to-r from-violet-500 to-purple-500 text-white shadow-sm shadow-violet-500/30',
    glow: 'shadow-[0_0_18px_-4px_rgba(139,92,246,0.5)]',
    bars: 3,
  },
  high: {
    pillBg: 'bg-amber-500/14 dark:bg-amber-400/18',
    pillBorder: 'border-amber-500/40',
    pillText: 'text-amber-700 dark:text-amber-300',
    barColor: 'bg-amber-500 dark:bg-amber-400',
    activeTrack: 'bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-sm shadow-amber-500/30',
    glow: 'shadow-[0_0_18px_-4px_rgba(245,158,11,0.5)]',
    bars: 4,
  },
  maximum: {
    pillBg: 'bg-rose-500/15 dark:bg-rose-500/20',
    pillBorder: 'border-rose-500/45',
    pillText: 'text-rose-700 dark:text-rose-300',
    barColor: 'bg-rose-500 dark:bg-rose-400',
    activeTrack: 'bg-gradient-to-r from-rose-500 via-pink-500 to-fuchsia-600 text-white shadow-sm shadow-rose-500/35',
    glow: 'shadow-[0_0_20px_-4px_rgba(244,63,94,0.55)]',
    bars: 5,
  },
}

const SPEED_LIST: SpeedPreference[] = ['fast', 'balanced', 'quality']

export function ModelEffortSelector({
  modelName,
  capabilities,
  effort,
  speed,
  onEffortChange,
  onSpeedChange,
  onReset,
  disabled,
}: ModelEffortSelectorProps) {
  const [open, setOpen] = useState(false)
  const [mounted, setMounted] = useState(false)
  const [coords, setCoords] = useState<{ bottom: number; right: number }>({ bottom: 0, right: 0 })
  const containerRef = useRef<HTMLDivElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const id = window.requestAnimationFrame(() => setMounted(true))
    return () => window.cancelAnimationFrame(id)
  }, [])

  const updateCoords = useCallback(() => {
    const rect = containerRef.current?.getBoundingClientRect()
    if (!rect) return
    const right = Math.max(12, window.innerWidth - rect.right)
    const bottom = Math.max(12, window.innerHeight - rect.top + 10)
    setCoords({ bottom, right })
  }, [])

  useEffect(() => {
    if (!open) return
    updateCoords()
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    const handleClick = (e: MouseEvent) => {
      const target = e.target as Node
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        (!popoverRef.current || !popoverRef.current.contains(target))
      ) {
        setOpen(false)
      }
    }
    window.addEventListener('keydown', handleKey)
    window.addEventListener('mousedown', handleClick)
    window.addEventListener('resize', updateCoords)
    window.addEventListener('scroll', updateCoords, true)
    return () => {
      window.removeEventListener('keydown', handleKey)
      window.removeEventListener('mousedown', handleClick)
      window.removeEventListener('resize', updateCoords)
      window.removeEventListener('scroll', updateCoords, true)
    }
  }, [open, updateCoords])

  if (!capabilities.supportsEffort && !capabilities.supportsSpeed) return null

  const isDefault = effort === capabilities.defaultEffort && speed === capabilities.defaultSpeed
  const accent = EFFORT_ACCENTS[effort] ?? EFFORT_ACCENTS.light
  const activeEffortIndex = Math.max(0, capabilities.effortLevels.indexOf(effort))
  const effortCount = Math.max(1, capabilities.effortLevels.length)
  const activeSpeedIndex = Math.max(0, SPEED_LIST.indexOf(speed))

  const popoverNode = mounted
    ? createPortal(
        <div
          ref={popoverRef}
          role="dialog"
          aria-label="Model effort controls"
          aria-hidden={!open}
          data-section="chat"
          data-motion-id="MOTION-0125"
          data-state={open ? 'entered' : 'exited'}
          style={{ bottom: `${coords.bottom}px`, right: `${coords.right}px` }}
          className={`fixed z-[70] w-[21rem] max-w-[calc(100vw-1.5rem)] origin-bottom-right transition-all duration-220 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            open
              ? 'visible pointer-events-auto translate-y-0 scale-100 opacity-100'
              : 'invisible pointer-events-none translate-y-2.5 scale-[0.93] opacity-0'
          }`}
        >
          <div className="omni-ambient-panel rounded-2xl p-4 shadow-[var(--omni-shadow-lg)]">
            <div className="omni-top-hairline" aria-hidden="true" />

            <div className="mb-3 flex items-start justify-between gap-2 border-b border-[var(--omni-border)] pb-2.5">
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 truncate text-xs font-semibold text-[var(--omni-text)]">
                  <Sparkles className="h-3.5 w-3.5 shrink-0 text-[var(--omni-section-accent)]" aria-hidden="true" />
                  <span className="truncate">{modelName || 'Selected Model'}</span>
                </p>
                <p className="mt-0.5 text-[11px] text-[var(--omni-text-muted)]">
                  Effort:{' '}
                  <span className={`font-semibold transition-colors duration-200 ${accent.pillText}`}>
                    {EFFORT_LEVEL_META[effort].label}
                  </span>
                  {' · '}
                  <span className="font-mono text-[10px] opacity-80">
                    ~{Math.round(EFFORT_LEVEL_META[effort].maxCap / 1024)}K tok
                  </span>
                  {capabilities.supportsThinking && ' · Reasoning'}
                </p>
              </div>
              {!isDefault && (
                <button
                  type="button"
                  onClick={onReset}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--omni-border)] bg-[var(--omni-surface-2)] px-2 py-1 text-[11px] font-medium text-[var(--omni-text-muted)] transition-colors hover:border-[var(--omni-border-strong)] hover:text-[var(--omni-text)]"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset
                </button>
              )}
            </div>

            {capabilities.supportsEffort && (
              <div className="mb-3.5">
                <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[var(--omni-text-muted)]">
                  <span className="flex items-center gap-1.5">
                    <Gauge className="h-3.5 w-3.5 text-[var(--omni-section-accent)]" />
                    Reasoning &amp; Effort
                  </span>
                  <span className="font-mono text-[10px] font-medium normal-case tracking-normal opacity-75">
                    {activeEffortIndex + 1} / {effortCount}
                  </span>
                </div>

                {/* Sliding pill track */}
                <div
                  className="relative grid rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)] p-1"
                  style={{ gridTemplateColumns: `repeat(${effortCount}, minmax(0, 1fr))` }}
                >
                  <div
                    aria-hidden="true"
                    className={`pointer-events-none absolute bottom-1 left-1 top-1 rounded-lg transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${accent.activeTrack}`}
                    style={{
                      width: `calc((100% - 0.5rem) / ${effortCount})`,
                      transform: `translateX(${activeEffortIndex * 100}%)`,
                    }}
                  />
                  {capabilities.effortLevels.map((lvl) => {
                    const active = effort === lvl
                    return (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => onEffortChange(lvl)}
                        className={`relative z-10 cursor-pointer rounded-lg py-1.5 text-[11px] font-medium transition-colors duration-200 ${
                          active ? 'text-white' : 'text-[var(--omni-text-muted)] hover:text-[var(--omni-text)]'
                        }`}
                      >
                        {EFFORT_LEVEL_META[lvl].shortLabel}
                      </button>
                    )
                  })}
                </div>

                <p className="mt-2 min-h-[2.25rem] text-[11px] leading-relaxed text-[var(--omni-text-muted)] transition-opacity duration-200">
                  {EFFORT_LEVEL_META[effort].description}
                </p>
              </div>
            )}

            {capabilities.supportsSpeed && (
              <div>
                <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--omni-text-muted)]">
                  <Zap className="h-3.5 w-3.5 text-[var(--omni-section-accent)]" />
                  <span>Speed &amp; Quality</span>
                </div>
                <div className="relative grid grid-cols-3 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)] p-1">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute bottom-1 left-1 top-1 rounded-lg bg-[var(--omni-surface)] shadow-sm ring-1 ring-[var(--omni-border-strong)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                    style={{
                      width: 'calc((100% - 0.5rem) / 3)',
                      transform: `translateX(${activeSpeedIndex * 100}%)`,
                    }}
                  />
                  {SPEED_LIST.map((sp) => {
                    const active = speed === sp
                    return (
                      <button
                        key={sp}
                        type="button"
                        onClick={() => onSpeedChange(sp)}
                        className={`relative z-10 cursor-pointer rounded-lg py-1.5 text-[11px] font-medium transition-colors duration-200 ${
                          active ? 'text-[var(--omni-text)]' : 'text-[var(--omni-text-muted)] hover:text-[var(--omni-text)]'
                        }`}
                      >
                        {SPEED_PREFERENCE_META[sp].label}
                      </button>
                    )
                  })}
                </div>
                <p className="mt-1.5 text-[11px] text-[var(--omni-text-muted)]">
                  {SPEED_PREFERENCE_META[speed].description}
                </p>
              </div>
            )}
          </div>
        </div>,
        document.body,
      )
    : null

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        data-testid="effort-selector-trigger"
        disabled={disabled}
        onClick={() => {
          updateCoords()
          setOpen((v) => !v)
        }}
        aria-expanded={open}
        aria-haspopup="dialog"
        title="Reasoning & output effort (Low, Mid, High, Very High, Max)"
        className={`group inline-flex h-8 cursor-pointer items-center gap-2 rounded-xl border px-2.5 text-xs font-medium transition-all duration-300 ease-out active:scale-[0.97] disabled:opacity-50 ${
          open || !isDefault
            ? `${accent.pillBorder} ${accent.pillBg} ${accent.pillText} ${accent.glow}`
            : 'border-[var(--omni-border)] bg-[var(--omni-surface-2)] text-[var(--omni-text-muted)] hover:border-[var(--omni-section-border)] hover:bg-[var(--omni-section-accent-soft)] hover:text-[var(--omni-text)]'
        }`}
      >
        {/* Animated 5-bar signal meter */}
        <span className="flex h-3.5 items-end gap-[2px]" aria-hidden="true">
          {[1, 2, 3, 4, 5].map((bar) => {
            const active = bar <= accent.bars
            return (
              <span
                key={bar}
                style={{ height: `${4 + bar * 2}px` }}
                className={`w-[2.5px] rounded-full transition-all duration-300 ease-out ${
                  active ? `${accent.barColor} scale-y-100 opacity-100` : 'bg-current opacity-25 group-hover:opacity-45'
                }`}
              />
            )
          })}
        </span>
        <span className="hidden sm:inline transition-colors duration-200">{EFFORT_LEVEL_META[effort].label}</span>
        {capabilities.supportsSpeed && speed !== 'balanced' && (
          <span className="hidden md:inline text-[10px] opacity-80">· {SPEED_PREFERENCE_META[speed].label}</span>
        )}
        <ChevronUp
          className={`h-3 w-3 opacity-70 transition-transform duration-300 ease-out ${open ? 'rotate-180' : 'rotate-0'}`}
          aria-hidden="true"
        />
      </button>
      {popoverNode}
    </div>
  )
}
