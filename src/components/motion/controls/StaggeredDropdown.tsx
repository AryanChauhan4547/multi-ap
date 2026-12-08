'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { usePresenceState } from '@/lib/motion/presence'
import { CSS_EASE, type BaseEffectProps } from '@/lib/motion'

export interface StaggeredDropdownProps extends BaseEffectProps {
  open: boolean
  onClose?: () => void
  children: ReactNode
  className?: string
  align?: 'left' | 'right'
}

/**
 * Effect 74 / MOTION-0120 & MOTION-0121 — Staggered Dropdown
 * Origin-aware floating menu reveal with delayed-unmount reverse close choreography
 * and staggered per-item cascade entrance.
 */
export function StaggeredDropdown({
  open,
  onClose,
  children,
  align = 'left',
  enabled = true,
  qualityOverride,
  className = '',
}: StaggeredDropdownProps) {
  const { effectiveQuality } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality
  const { rendered, phase } = usePresenceState(open, 190)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open || !onClose) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose()
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('mousedown', onDown)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('mousedown', onDown)
    }
  }, [onClose, open])

  // Apply staggered cascade to menu items on open (zero per-frame React state)
  useEffect(() => {
    if (quality === 'static' || !rendered || phase === 'exiting' || !ref.current) return
    const items = Array.from(
      ref.current.querySelectorAll<HTMLElement>('[data-dropdown-item], button'),
    ).slice(0, 12)
    items.forEach((item, idx) => {
      item.style.animation = `omniDropdownItemIn 210ms ${CSS_EASE.osmoExpo} ${idx * 22}ms both`
    })
  }, [phase, quality, rendered])

  if (!rendered) return null

  const isExiting = phase === 'exiting'
  const animStyle =
    quality === 'static'
      ? 'none'
      : isExiting
        ? `omniPopoverOut 180ms ${CSS_EASE.emilQuick} both`
        : `omniPopoverIn 210ms ${CSS_EASE.springSoft} both`

  return (
    <div
      ref={ref}
      data-effect="staggered-dropdown"
      data-effect-number="74"
      data-motion-ids="MOTION-0120,MOTION-0121"
      data-state={phase}
      data-quality={quality}
      style={{
        transformOrigin: align === 'right' ? 'bottom right' : 'bottom left',
        animation: animStyle,
      }}
      className={`rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-1.5 shadow-lg ${className}`}
    >
      {children}
      <style jsx>{`
        @keyframes omniPopoverIn {
          from {
            opacity: 0;
            transform: translateY(8px) scale(0.94);
          }
          to {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }
        @keyframes omniPopoverOut {
          from {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
          to {
            opacity: 0;
            transform: translateY(6px) scale(0.95);
          }
        }
        @keyframes omniDropdownItemIn {
          from {
            opacity: 0;
            transform: translateX(-6px);
          }
          to {
            opacity: 1;
            transform: translateX(0);
          }
        }
      `}</style>
    </div>
  )
}
