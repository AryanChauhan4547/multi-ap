'use client'

import { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown, Globe, Info, SlidersHorizontal, X } from 'lucide-react'
import { useMotion } from '@/providers/MotionProvider'
import { usePresenceState } from '@/lib/motion/presence'
import type { SourceCategory } from '@/lib/source-connectors'
import { SOURCE_CATEGORY_GROUPS, SOURCE_FILTERS } from './types'

interface SourcesPopoverProps {
  selectedCategories: SourceCategory[]
  onToggleCategory: (cat: SourceCategory) => void
  onSelectAll: () => void
  disabled?: boolean
}

export function SourcesPopover({
  selectedCategories,
  onToggleCategory,
  onSelectAll,
  disabled,
}: SourcesPopoverProps) {
  const { effectiveQuality } = useMotion()
  const isStatic = effectiveQuality === 'static'
  const [open, setOpen] = useState(false)
  const [showDetails, setShowDetails] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const presence = usePresenceState(open, 190)

  useEffect(() => {
    if (!open) return
    const handleOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleKey)
    }
  }, [open])

  const label =
    selectedCategories.length === 0
      ? 'All sources'
      : selectedCategories.length === 1
        ? SOURCE_FILTERS.find((f) => f.id === selectedCategories[0])?.label ?? '1 source'
        : `${selectedCategories.length} sources`

  return (
    <div ref={containerRef} data-motion-id="MOTION-000162" className="relative">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="dialog"
        className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-all duration-150 ease-[cubic-bezier(0.34,1.56,0.64,1)] active:scale-[0.96] disabled:opacity-50 motion-reduce:transform-none ${
          selectedCategories.length > 0
            ? 'border-[var(--ds-accent)]/40 bg-[var(--ds-accent-soft)] text-[var(--ds-accent)]'
            : 'border-[var(--ds-line)] bg-[var(--ds-panel-elevated)] text-[var(--ds-ink-2)] hover:border-[var(--ds-line-strong)] hover:text-[var(--ds-ink)]'
        }`}
      >
        <Globe className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{label}</span>
        <ChevronDown className={`h-3 w-3 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>

      {presence.rendered && (
        <div
          role="dialog"
          aria-label="Source selection"
          className={`fixed inset-x-4 top-20 z-50 mx-auto max-w-[440px] origin-top-left rounded-xl border border-[var(--ds-line-strong)] bg-[var(--ds-panel)] p-4 shadow-2xl transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] sm:absolute sm:inset-x-auto sm:left-0 sm:top-full sm:mt-2 sm:w-[440px] ${
            presence.phase === 'entered'
              ? 'translate-y-0 scale-100 opacity-100'
              : 'pointer-events-none -translate-y-1.5 scale-[0.96] opacity-0'
          }`}
        >
          <div className="flex items-center justify-between gap-2 border-b border-[var(--ds-line)] pb-2.5">
            <div>
              <h3 className="text-xs font-semibold text-[var(--ds-ink)]">Research Sources</h3>
              <p className="text-[11px] text-[var(--ds-ink-3)]">
                Select specific categories or search across all available indexes.
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowDetails((prev) => !prev)}
                className={`inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[11px] font-medium transition-colors ${
                  showDetails
                    ? 'border-[var(--ds-accent)]/40 bg-[var(--ds-accent-soft)] text-[var(--ds-accent)]'
                    : 'border-[var(--ds-line)] text-[var(--ds-ink-3)] hover:text-[var(--ds-ink)]'
                }`}
                title="Toggle provider details"
              >
                <Info className="h-3 w-3" />
                <span>Details</span>
              </button>
              <button
                type="button"
                onClick={onSelectAll}
                className={`h-7 rounded-md border px-2 text-[11px] font-medium transition-colors ${
                  selectedCategories.length === 0
                    ? 'border-[var(--ds-accent)] bg-[var(--ds-accent-soft)] text-[var(--ds-accent)]'
                    : 'border-[var(--ds-line)] text-[var(--ds-ink-2)] hover:text-[var(--ds-ink)]'
                }`}
              >
                All
              </button>
            </div>
          </div>

          <div className="mt-3 max-h-[320px] space-y-3 overflow-y-auto pr-1">
            {SOURCE_CATEGORY_GROUPS.map((group, groupIdx) => (
              <div
                key={group.label}
                data-motion-id="MOTION-000163"
                style={!isStatic ? { animationDelay: `${groupIdx * 36}ms` } : undefined}
                className={`space-y-1.5 ${!isStatic ? 'omni-card-stagger' : ''}`}
              >
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ds-ink-3)]">
                  {group.label}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {group.ids.map((id) => {
                    const item = SOURCE_FILTERS.find((f) => f.id === id)
                    if (!item) return null
                    const active = selectedCategories.includes(id)
                    return (
                      <button
                        key={id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onToggleCategory(id)}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-left text-xs font-medium transition-all duration-150 ease-[cubic-bezier(0.34,1.56,0.64,1)] active:scale-[0.95] motion-reduce:transform-none ${
                          active
                            ? 'border-[var(--ds-accent)] bg-[var(--ds-accent-soft)] text-[var(--ds-accent)]'
                            : 'border-[var(--ds-line)] bg-[var(--ds-panel-elevated)] text-[var(--ds-ink-2)] hover:border-[var(--ds-line-strong)] hover:text-[var(--ds-ink)]'
                        }`}
                      >
                        {active && <Check className="h-3 w-3 shrink-0" aria-hidden="true" />}
                        <span>{item.label}</span>
                      </button>
                    )
                  })}
                </div>
                {showDetails && (
                  <ul className="space-y-0.5 pl-1 text-[11px] text-[var(--ds-ink-3)]">
                    {group.ids.map((id) => {
                      const item = SOURCE_FILTERS.find((f) => f.id === id)
                      return item ? (
                        <li key={id}>
                          <span className="font-medium text-[var(--ds-ink-2)]">{item.label}:</span> {item.detail}
                        </li>
                      ) : null
                    })}
                  </ul>
                )}
              </div>
            ))}
          </div>

          {selectedCategories.includes('video') && (
            <p className="mt-2.5 border-t border-[var(--ds-line)] pt-2 text-[11px] text-[var(--ds-ink-3)]">
              General-purpose YouTube metadata only. Separate from the protected 18+ catalog.
            </p>
          )}
        </div>
      )}
    </div>
  )
}

interface FiltersPopoverProps {
  fromYear: string
  toYear: string
  includeDomains: string
  excludeDomains: string
  searchLanguage: string
  searchCountry: string
  includeVisuals?: boolean
  showVisualsToggle?: boolean
  onFromYearChange: (v: string) => void
  onToYearChange: (v: string) => void
  onIncludeDomainsChange: (v: string) => void
  onExcludeDomainsChange: (v: string) => void
  onLanguageChange: (v: string) => void
  onCountryChange: (v: string) => void
  onIncludeVisualsChange?: (v: boolean) => void
  onReset: () => void
  disabled?: boolean
}

export function FiltersPopover({
  fromYear,
  toYear,
  includeDomains,
  excludeDomains,
  searchLanguage,
  searchCountry,
  includeVisuals = true,
  showVisualsToggle = false,
  onFromYearChange,
  onToYearChange,
  onIncludeDomainsChange,
  onExcludeDomainsChange,
  onLanguageChange,
  onCountryChange,
  onIncludeVisualsChange,
  onReset,
  disabled,
}: FiltersPopoverProps) {
  const { effectiveQuality } = useMotion()
  const isStatic = effectiveQuality === 'static'
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const presence = usePresenceState(open, 190)

  useEffect(() => {
    if (!open) return
    const handleOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleKey)
    }
  }, [open])

  const activeCount = [
    fromYear,
    toYear,
    includeDomains.trim(),
    excludeDomains.trim(),
    searchLanguage,
    searchCountry,
  ].filter(Boolean).length

  return (
    <div ref={containerRef} data-motion-id="MOTION-000162" className="relative">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="dialog"
        className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-all duration-150 ease-[cubic-bezier(0.34,1.56,0.64,1)] active:scale-[0.96] disabled:opacity-50 motion-reduce:transform-none ${
          activeCount > 0
            ? 'border-[var(--ds-accent)]/40 bg-[var(--ds-accent-soft)] text-[var(--ds-accent)]'
            : 'border-[var(--ds-line)] bg-[var(--ds-panel-elevated)] text-[var(--ds-ink-2)] hover:border-[var(--ds-line-strong)] hover:text-[var(--ds-ink)]'
        }`}
      >
        <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Filters</span>
        {activeCount > 0 && (
          <span className="rounded-full bg-[var(--ds-accent)] px-1.5 py-0.2 font-mono text-[10px] text-white">
            {activeCount}
          </span>
        )}
      </button>

      {presence.rendered && (
        <div
          role="dialog"
          aria-label="Advanced research filters"
          className={`fixed inset-x-4 top-20 z-50 mx-auto max-w-[420px] origin-top-right rounded-xl border border-[var(--ds-line-strong)] bg-[var(--ds-panel)] p-4 shadow-2xl transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[420px] ${
            presence.phase === 'entered'
              ? 'translate-y-0 scale-100 opacity-100'
              : 'pointer-events-none -translate-y-1.5 scale-[0.96] opacity-0'
          }`}
        >
          <div className="flex items-center justify-between border-b border-[var(--ds-line)] pb-2.5">
            <h3 className="text-xs font-semibold text-[var(--ds-ink)]">Advanced Controls</h3>
            <div className="flex items-center gap-2">
              {activeCount > 0 && (
                <button
                  type="button"
                  onClick={onReset}
                  className="text-[11px] font-medium text-[var(--ds-accent)] hover:underline"
                >
                  Reset
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close filters"
                className="rounded-md p-1 text-[var(--ds-ink-3)] hover:bg-[var(--ds-hover)] hover:text-[var(--ds-ink)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div data-motion-id="MOTION-000163" className={`mt-3 grid gap-3 sm:grid-cols-2 ${!isStatic ? 'omni-card-stagger' : ''}`}>
            <label className="space-y-1 text-[11px] text-[var(--ds-ink-2)]">
              <span>From year</span>
              <input
                aria-label="Publication year from"
                type="number"
                inputMode="numeric"
                min="1800"
                max="2200"
                value={fromYear}
                onChange={(e) => onFromYearChange(e.target.value)}
                placeholder="Any year"
                className="h-8 w-full rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-elevated)] px-2.5 text-xs text-[var(--ds-ink)] focus:border-[var(--ds-accent)] focus:outline-none"
              />
            </label>
            <label className="space-y-1 text-[11px] text-[var(--ds-ink-2)]">
              <span>Through year</span>
              <input
                aria-label="Publication year through"
                type="number"
                inputMode="numeric"
                min="1800"
                max="2200"
                value={toYear}
                onChange={(e) => onToYearChange(e.target.value)}
                placeholder="Any year"
                className="h-8 w-full rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-elevated)] px-2.5 text-xs text-[var(--ds-ink)] focus:border-[var(--ds-accent)] focus:outline-none"
              />
            </label>
            <label className="space-y-1 text-[11px] text-[var(--ds-ink-2)]">
              <span>Include domains</span>
              <input
                aria-label="Include domains"
                value={includeDomains}
                onChange={(e) => onIncludeDomainsChange(e.target.value)}
                placeholder="who.int, nature.com"
                className="h-8 w-full rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-elevated)] px-2.5 text-xs text-[var(--ds-ink)] focus:border-[var(--ds-accent)] focus:outline-none"
              />
            </label>
            <label className="space-y-1 text-[11px] text-[var(--ds-ink-2)]">
              <span>Exclude domains</span>
              <input
                aria-label="Exclude domains"
                value={excludeDomains}
                onChange={(e) => onExcludeDomainsChange(e.target.value)}
                placeholder="example.com"
                className="h-8 w-full rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-elevated)] px-2.5 text-xs text-[var(--ds-ink)] focus:border-[var(--ds-accent)] focus:outline-none"
              />
            </label>
            <label className="space-y-1 text-[11px] text-[var(--ds-ink-2)]">
              <span>Brave result language</span>
              <select
                aria-label="Brave result language"
                value={searchLanguage}
                onChange={(e) => onLanguageChange(e.target.value)}
                className="h-8 w-full rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-elevated)] px-2 text-xs text-[var(--ds-ink)] focus:border-[var(--ds-accent)] focus:outline-none"
              >
                <option value="">No preference</option>
                <option value="en">English</option>
                <option value="hi">Hindi</option>
                <option value="es">Spanish</option>
                <option value="fr">French</option>
                <option value="de">German</option>
                <option value="it">Italian</option>
                <option value="pt">Portuguese</option>
                <option value="ja">Japanese</option>
                <option value="zh-hans">Chinese (Simplified)</option>
                <option value="ar">Arabic</option>
              </select>
            </label>
            <label className="space-y-1 text-[11px] text-[var(--ds-ink-2)]">
              <span>Brave result country</span>
              <select
                aria-label="Brave result country"
                value={searchCountry}
                onChange={(e) => onCountryChange(e.target.value)}
                className="h-8 w-full rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-elevated)] px-2 text-xs text-[var(--ds-ink)] focus:border-[var(--ds-accent)] focus:outline-none"
              >
                <option value="">Worldwide default</option>
                <option value="IN">India</option>
                <option value="US">United States</option>
                <option value="GB">United Kingdom</option>
                <option value="CA">Canada</option>
                <option value="AU">Australia</option>
                <option value="DE">Germany</option>
                <option value="FR">France</option>
                <option value="BR">Brazil</option>
                <option value="JP">Japan</option>
              </select>
            </label>
          </div>

          {showVisualsToggle && onIncludeVisualsChange && (
            <label className="mt-3 flex cursor-pointer items-center justify-between rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-elevated)] px-3 py-2 text-xs text-[var(--ds-ink)]">
              <span>Contextual report images</span>
              <input
                type="checkbox"
                checked={includeVisuals}
                onChange={(e) => onIncludeVisualsChange(e.target.checked)}
                className="h-4 w-4 accent-[var(--ds-accent)]"
              />
            </label>
          )}

          <p className="mt-3 text-[11px] leading-4 text-[var(--ds-ink-3)]">
            Year and domain filters apply to retrieved records; records without a year are excluded by year bounds. Language and country apply to Brave Web Search.
          </p>
        </div>
      )}
    </div>
  )
}
