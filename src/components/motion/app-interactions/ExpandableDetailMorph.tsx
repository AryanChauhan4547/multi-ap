'use client'

import { type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { useMotion } from '@/providers/MotionProvider'
import { CSS_EASE, type BaseEffectProps } from '@/lib/motion'

export interface ExpandableDetailMorphProps extends BaseEffectProps {
  title: string
  summary?: string
  open: boolean
  onToggle: () => void
  children: ReactNode
  className?: string
}

/**
 * Effect 94 — Expandable Detail Morph
 * Smooth grid-row height + crossfade detail drawer expansion.
 */
export function ExpandableDetailMorph({
  title,
  summary,
  open,
  onToggle,
  children,
  enabled = true,
  qualityOverride,
  className = '',
}: ExpandableDetailMorphProps) {
  const { effectiveQuality } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality

  return (
    <div
      data-effect="expandable-detail-morph"
      data-effect-number="94"
      data-quality={quality}
      data-open={open ? 'true' : 'false'}
      className={`rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] ${className}`}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
      >
        <div>
          <div className="text-xs font-medium text-[var(--ds-text)]">{title}</div>
          {summary && <div className="mt-0.5 text-[11px] text-[var(--ds-text-3)]">{summary}</div>}
        </div>
        <ChevronDown
          className="h-4 w-4 shrink-0 text-[var(--ds-text-3)]"
          style={{
            transform: open ? 'rotate(180deg)' : 'rotate(0deg)',
            transition: quality === 'static' ? 'none' : `transform 240ms ${CSS_EASE.emilSnappy}`,
          }}
        />
      </button>
      <div
        style={{
          display: 'grid',
          gridTemplateRows: open ? '1fr' : '0fr',
          opacity: open ? 1 : 0,
          transition:
            quality === 'static'
              ? 'none'
              : `grid-template-rows 280ms ${CSS_EASE.emilSnappy}, opacity 220ms ease`,
        }}
      >
        <div className="overflow-hidden">
          <div className="border-t border-[var(--ds-line-subtle)] px-4 py-3">{children}</div>
        </div>
      </div>
    </div>
  )
}
