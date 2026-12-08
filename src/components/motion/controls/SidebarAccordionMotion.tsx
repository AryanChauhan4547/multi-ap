'use client'

import { type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { useMotion } from '@/providers/MotionProvider'
import { CSS_EASE, type BaseEffectProps } from '@/lib/motion'

export interface SidebarAccordionMotionProps extends BaseEffectProps {
  title: string
  open: boolean
  onToggle: () => void
  children: ReactNode
  className?: string
}

/**
 * Effect 75 — Sidebar Accordion Motion
 * Smooth CSS grid-template-rows expansion + chevron rotation for sidebar groups.
 */
export function SidebarAccordionMotion({
  title,
  open,
  onToggle,
  children,
  enabled = true,
  qualityOverride,
  className = '',
}: SidebarAccordionMotionProps) {
  const { effectiveQuality } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality

  return (
    <div
      data-effect="sidebar-accordion-motion"
      data-effect-number="75"
      data-quality={quality}
      data-open={open ? 'true' : 'false'}
      className={className}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full items-center justify-between px-2.5 py-1.5 text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--ds-text-3)] transition-colors hover:text-[var(--ds-text)]"
      >
        <span>{title}</span>
        <ChevronDown
          className="h-3.5 w-3.5"
          style={{
            transform: open ? 'rotate(0deg)' : 'rotate(-90deg)',
            transition: quality === 'static' ? 'none' : `transform 220ms ${CSS_EASE.emilSnappy}`,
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
              : `grid-template-rows 260ms ${CSS_EASE.emilSnappy}, opacity 200ms ease`,
        }}
      >
        <div className="overflow-hidden">{children}</div>
      </div>
    </div>
  )
}
