'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { CSS_EASE, type BaseEffectProps } from '@/lib/motion'

export interface ElasticTabItem {
  id: string
  label: string
  badge?: string | number
  icon?: ReactNode
}

export interface ElasticTabIndicatorProps extends BaseEffectProps {
  tabs: readonly ElasticTabItem[]
  activeId: string
  onChange: (id: string) => void
  className?: string
  ariaLabel?: string
}

/**
 * Effect 73 — Elastic Tab Indicator
 * ResizeObserver-measured sliding active pill/underline indicator with zero layout shift.
 */
export function ElasticTabIndicator({
  tabs,
  activeId,
  onChange,
  ariaLabel = 'Workspace views',
  enabled = true,
  qualityOverride,
  className = '',
}: ElasticTabIndicatorProps) {
  const { effectiveQuality } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality

  const containerRef = useRef<HTMLDivElement>(null)
  const indicatorRef = useRef<HTMLDivElement>(null)
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({})

  useEffect(() => {
    const sync = () => {
      const container = containerRef.current
      const indicator = indicatorRef.current
      const activeBtn = btnRefs.current[activeId]
      if (!container || !indicator || !activeBtn) return
      const x = activeBtn.offsetLeft
      const w = activeBtn.offsetWidth
      indicator.style.transform = `translate3d(${x}px, 0, 0)`
      indicator.style.width = `${w}px`
      indicator.style.opacity = '1'
    }

    sync()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => { window.requestAnimationFrame(sync) }) : null
    if (ro && containerRef.current) ro.observe(containerRef.current)
    return () => ro?.disconnect()
  }, [activeId, tabs])

  return (
    <div
      ref={containerRef}
      role="tablist"
      aria-label={ariaLabel}
      data-effect="elastic-tab-indicator"
      data-effect-number="73"
      data-quality={quality}
      className={`relative inline-flex items-center gap-1 rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-2)] p-1 ${className}`}
    >
      <div
        ref={indicatorRef}
        aria-hidden="true"
        style={{
          transition:
            quality === 'static'
              ? 'none'
              : `transform 280ms ${CSS_EASE.springSoft}, width 280ms ${CSS_EASE.emilSnappy}`,
          opacity: 0,
        }}
        className="pointer-events-none absolute inset-y-1 left-0 rounded-md border border-[var(--ds-line)] bg-[var(--ds-panel)] shadow-sm"
      />
      {tabs.map((tab) => {
        const selected = tab.id === activeId
        return (
          <button
            key={tab.id}
            ref={(el) => {
              btnRefs.current[tab.id] = el
            }}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(tab.id)}
            className={`relative z-10 inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              selected ? 'text-[var(--ds-text)]' : 'text-[var(--ds-text-2)] hover:text-[var(--ds-text)]'
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
            {tab.badge !== undefined && (
              <span className="rounded bg-[var(--ds-bg)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--ds-text-3)]">
                {tab.badge}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}
