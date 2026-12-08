'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { CSS_EASE, type BaseEffectProps } from '@/lib/motion'

export interface SegmentedOption<T extends string = string> {
  id: T
  label: string
  icon?: ReactNode
}

export interface AnimatedSegmentedControlProps<T extends string = string> extends BaseEffectProps {
  options: readonly SegmentedOption<T>[]
  value: T
  onChange: (value: T) => void
  ariaLabel?: string
  className?: string
}

/**
 * Effect 80 — Animated Segmented Control
 * Spring-gliding pill selector with ResizeObserver synchronization and radiogroup semantics.
 */
export function AnimatedSegmentedControl<T extends string = string>({
  options,
  value,
  onChange,
  ariaLabel = 'View selector',
  enabled = true,
  qualityOverride,
  className = '',
}: AnimatedSegmentedControlProps<T>) {
  const { effectiveQuality } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality

  const rootRef = useRef<HTMLDivElement>(null)
  const pillRef = useRef<HTMLDivElement>(null)
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({})

  useEffect(() => {
    const sync = () => {
      const pill = pillRef.current
      const activeBtn = btnRefs.current[value]
      if (!pill || !activeBtn) return
      pill.style.transform = `translate3d(${activeBtn.offsetLeft}px, 0, 0)`
      pill.style.width = `${activeBtn.offsetWidth}px`
      pill.style.opacity = '1'
    }
    sync()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => { window.requestAnimationFrame(sync) }) : null
    if (ro && rootRef.current) ro.observe(rootRef.current)
    return () => ro?.disconnect()
  }, [options, value])

  return (
    <div
      ref={rootRef}
      role="radiogroup"
      aria-label={ariaLabel}
      data-effect="animated-segmented-control"
      data-effect-number="80"
      data-quality={quality}
      className={`relative inline-flex items-center rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-2)] p-0.5 ${className}`}
    >
      <div
        ref={pillRef}
        aria-hidden="true"
        style={{
          transition:
            quality === 'static'
              ? 'none'
              : `transform 240ms ${CSS_EASE.springSoft}, width 240ms ${CSS_EASE.emilSnappy}`,
          opacity: 0,
        }}
        className="pointer-events-none absolute inset-y-0.5 left-0 rounded-md border border-[var(--ds-line)] bg-[var(--ds-panel)] shadow-xs"
      />
      {options.map((opt) => {
        const checked = opt.id === value
        return (
          <button
            key={opt.id}
            ref={(el) => {
              btnRefs.current[opt.id] = el
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            onClick={() => onChange(opt.id)}
            className={`relative z-10 inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
              checked ? 'text-[var(--ds-text)]' : 'text-[var(--ds-text-2)] hover:text-[var(--ds-text)]'
            }`}
          >
            {opt.icon}
            <span>{opt.label}</span>
          </button>
        )
      })}
    </div>
  )
}
