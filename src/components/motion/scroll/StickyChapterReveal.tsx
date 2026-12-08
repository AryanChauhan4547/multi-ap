'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import type { BaseEffectProps } from '@/lib/motion'

export interface StickyChapter {
  id: string
  kicker: string
  title: string
  body: ReactNode
  visual: ReactNode
}

export interface StickyChapterRevealProps extends BaseEffectProps {
  chapters: readonly StickyChapter[]
}

/**
 * Effect 37 — Sticky Chapter Reveal
 * Editorial split-column narrative with a pinned visual stage synced deterministically via IntersectionObserver.
 */
export function StickyChapterReveal({
  chapters,
  enabled = true,
  qualityOverride,
  className = '',
}: StickyChapterRevealProps) {
  const { effectiveQuality } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality
  const [activeIdx, setActiveIdx] = useState(0)
  const chapterRefs = useRef<Array<HTMLElement | null>>([])

  useEffect(() => {
    if (quality === 'static' || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const idx = Number((entry.target as HTMLElement).dataset.chapterIndex)
            if (Number.isFinite(idx)) setActiveIdx(idx)
          }
        }
      },
      { rootMargin: '-35% 0px -45% 0px', threshold: 0.05 },
    )

    chapterRefs.current.forEach((el) => {
      if (el) observer.observe(el)
    })
    return () => observer.disconnect()
  }, [chapters.length, quality])

  const activeChapter = chapters[activeIdx] ?? chapters[0]
  if (!activeChapter) return null

  return (
    <div
      data-effect="sticky-chapter-reveal"
      data-effect-number="37"
      data-quality={quality}
      className={`grid gap-8 lg:grid-cols-12 ${className}`}
    >
      <div className="space-y-4 lg:col-span-5">
        {chapters.map((ch, idx) => {
          const active = idx === activeIdx
          return (
            <article
              key={ch.id}
              data-chapter-index={idx}
              ref={(el) => {
                chapterRefs.current[idx] = el
              }}
              onClick={() => setActiveIdx(idx)}
              className={`cursor-pointer rounded-2xl border p-5 transition-colors duration-200 ${
                active
                  ? 'border-[var(--ds-accent)] bg-[var(--ds-panel)]'
                  : 'border-[var(--ds-line)] bg-[var(--ds-panel-2)]/60 opacity-80 hover:opacity-100'
              }`}
            >
              <div className="font-mono text-[11px] uppercase tracking-wider text-[var(--ds-text-3)]">
                {ch.kicker}
              </div>
              <h3 className="mt-1 text-base font-semibold text-[var(--ds-text)]">{ch.title}</h3>
              <div className="mt-2 text-sm leading-relaxed text-[var(--ds-text-2)]">{ch.body}</div>
            </article>
          )
        })}
      </div>

      <div className="lg:col-span-7">
        <div className="sticky top-24 rounded-2xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-6">
          <div className="mb-3 font-mono text-[11px] uppercase tracking-wider text-[var(--ds-accent)]">
            {activeChapter.kicker}
          </div>
          {activeChapter.visual}
        </div>
      </div>
    </div>
  )
}
