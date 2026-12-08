'use client'

import Link from 'next/link'
import { useRef, type PointerEvent, type ReactNode } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import type { BaseEffectProps } from '@/lib/motion'

export interface DockItem {
  id: string
  label: string
  href?: string
  onClick?: () => void
  icon: ReactNode
  active?: boolean
}

export interface DockMagnificationProps extends BaseEffectProps {
  items: readonly DockItem[]
  className?: string
}

/**
 * Effect 78 — Dock Magnification
 * Gaussian proximity magnification across quick-action dock items using direct ref transforms.
 */
export function DockMagnification({
  items,
  enabled = true,
  qualityOverride,
  className = '',
}: DockMagnificationProps) {
  const { effectiveQuality, capabilities } = useMotion()
  const quality =
    !enabled || capabilities.isTouchPrimary ? 'static' : qualityOverride ?? effectiveQuality

  const itemRefs = useRef<(HTMLElement | null)[]>([])

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (quality === 'static') return
    const maxBoost = quality === 'full' ? 0.34 : 0.2
    for (let i = 0; i < itemRefs.current.length; i++) {
      const el = itemRefs.current[i]
      if (!el) continue
      const rect = el.getBoundingClientRect()
      const cx = rect.left + rect.width * 0.5
      const dist = Math.abs(e.clientX - cx)
      const influence = Math.exp(-(dist * dist) / (2 * 64 * 64))
      const scale = 1 + influence * maxBoost
      const lift = -influence * 6
      el.style.transform = `translate3d(0, ${lift.toFixed(1)}px, 0) scale(${scale.toFixed(3)})`
    }
  }

  const onPointerLeave = () => {
    for (let i = 0; i < itemRefs.current.length; i++) {
      const el = itemRefs.current[i]
      if (el) el.style.transform = 'translate3d(0, 0, 0) scale(1)'
    }
  }

  return (
    <nav
      aria-label="Quick workspace dock"
      onPointerMove={quality !== 'static' ? onPointerMove : undefined}
      onPointerLeave={quality !== 'static' ? onPointerLeave : undefined}
      data-effect="dock-magnification"
      data-effect-number="78"
      data-quality={quality}
      className={`inline-flex max-w-full flex-wrap items-center justify-center gap-2 rounded-2xl border border-[var(--ds-line)] bg-[var(--ds-panel)]/95 px-3 py-2 shadow-sm ${className}`}
    >
      {items.map((item, idx) => {
        const commonClass = `flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors will-change-transform ${
          item.active
            ? 'border-[var(--ds-accent)] bg-[var(--ds-active)] text-[var(--ds-text)]'
            : 'border-[var(--ds-line-subtle)] bg-[var(--ds-panel-2)] text-[var(--ds-text-2)] hover:text-[var(--ds-text)]'
        }`
        const style = {
          transition: quality === 'static' ? 'none' : 'transform 160ms cubic-bezier(0.22, 1, 0.36, 1)',
        }
        if (item.href) {
          return (
            <Link
              key={item.id}
              href={item.href}
              ref={(el) => {
                itemRefs.current[idx] = el
              }}
              style={style}
              className={commonClass}
            >
              {item.icon}
              <span>{item.label}</span>
            </Link>
          )
        }
        return (
          <button
            key={item.id}
            type="button"
            onClick={item.onClick}
            ref={(el) => {
              itemRefs.current[idx] = el
            }}
            style={style}
            className={commonClass}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        )
      })}
    </nav>
  )
}
