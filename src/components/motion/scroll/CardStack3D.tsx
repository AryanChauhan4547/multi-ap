'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { useElementVisibility } from '../useElementVisibility'
import type { BaseEffectProps } from '@/lib/motion'

export interface StackCardItem {
  id: string
  content: ReactNode
}

export interface CardStack3DProps extends BaseEffectProps {
  cards: readonly StackCardItem[]
  topOffsetPx?: number
}

/**
 * Effect 32 — Card Stacking
 * Sticky card deck with a restrained lift and scale as subsequent cards scroll into place.
 */
export function CardStack3D({
  cards,
  topOffsetPx = 96,
  enabled = true,
  intensity = 0.8,
  qualityOverride,
  className = '',
}: CardStack3DProps) {
  const { effectiveQuality, isPageVisible } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality
  const rootRef = useRef<HTMLDivElement>(null)
  const cardRefs = useRef<Array<HTMLDivElement | null>>([])
  const isVisible = useElementVisibility(rootRef)

  useEffect(() => {
    if (quality === 'static' || !isVisible || !isPageVisible) return
    let rafId = 0

    const update = () => {
      rafId = 0
      const els = cardRefs.current
      for (let i = 0; i < els.length; i += 1) {
        const el = els[i]
        const nextEl = els[i + 1]
        if (!el) continue
        if (!nextEl) {
          el.style.transform = 'translate3d(0, 0, 0) scale(1)'
          continue
        }
        const currRect = el.getBoundingClientRect()
        const nextRect = nextEl.getBoundingClientRect()
        const overlap = Math.max(0, Math.min(1, 1 - (nextRect.top - currRect.top) / Math.max(120, currRect.height)))
        const scale = 1 - overlap * 0.035 * intensity
        const lift = overlap * 7 * intensity
        el.style.transform = `translate3d(0, ${(-lift).toFixed(1)}px, 0) scale(${scale.toFixed(4)})`
      }
    }

    const onScroll = () => {
      if (!rafId) rafId = requestAnimationFrame(update)
    }

    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      if (rafId) cancelAnimationFrame(rafId)
    }
  }, [intensity, isPageVisible, isVisible, quality])

  return (
    <div
      ref={rootRef}
      data-effect="card-stack-3d"
      data-effect-number="32"
      data-quality={quality}
      className={`relative space-y-6 ${className}`}
    >
      {cards.map((card, i) => (
        <div
          key={card.id}
          ref={(el) => {
            cardRefs.current[i] = el
          }}
          className={quality === 'static' ? 'relative' : 'sticky will-change-transform'}
          style={quality === 'static' ? undefined : { top: `${topOffsetPx + i * 16}px`, zIndex: i + 1 }}
        >
          {card.content}
        </div>
      ))}
    </div>
  )
}
