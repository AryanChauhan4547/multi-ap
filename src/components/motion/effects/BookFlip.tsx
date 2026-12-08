'use client'

import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, FileText } from 'lucide-react'
import { useMotion } from '@/providers/MotionProvider'
import type { BaseEffectProps } from '@/lib/motion'

export interface BookPage {
  id: string
  label: string
  title: string
  content: ReactNode
}

export interface BookFlipProps extends BaseEffectProps {
  pages: readonly BookPage[]
  initialStatic?: boolean
}

export function BookFlip({
  pages,
  initialStatic = false,
  enabled = true,
  qualityOverride,
  className = '',
}: BookFlipProps) {
  const { effectiveQuality } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality

  const [index, setIndex] = useState(0)
  const [flipping, setFlipping] = useState<'next' | 'prev' | null>(null)
  const [staticReading, setStaticReading] = useState(initialStatic)
  const timerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current)
      }
    }
  }, [])

  const total = pages.length
  const safeIndex = Math.min(index, Math.max(0, total - 1))
  const current = pages[safeIndex]

  const turnTo = useCallback(
    (nextIndex: number) => {
      if (nextIndex < 0 || nextIndex >= total || nextIndex === safeIndex) return
      if (quality === 'static' || staticReading) {
        setIndex(nextIndex)
        return
      }
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
      setFlipping(nextIndex > safeIndex ? 'next' : 'prev')
      timerRef.current = window.setTimeout(() => {
        setIndex(nextIndex)
        setFlipping(null)
        timerRef.current = null
      }, 240)
    },
    [quality, safeIndex, staticReading, total],
  )

  const onKeyDown = useCallback(
    (e: KeyboardEvent<HTMLDivElement>) => {
      if (e.key === 'ArrowRight') {
        e.preventDefault()
        turnTo(safeIndex + 1)
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        turnTo(safeIndex - 1)
      }
    },
    [safeIndex, turnTo],
  )

  if (!current) return null

  return (
    <div
      tabIndex={0}
      onKeyDown={onKeyDown}
      data-effect="book-flip"
      data-effect-number="09"
      data-quality={quality}
      aria-label="Interactive page-turn reader (use Left and Right arrow keys or Next/Previous buttons)"
      className={`rounded-2xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ds-accent)] ${className}`}
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--ds-line)] pb-3">
        <div className="flex items-center gap-2">
          <span className="rounded bg-[var(--ds-panel-2)] px-2 py-0.5 font-mono text-[11px] font-medium text-[var(--ds-research)]">
            {current.label}
          </span>
          <span className="font-mono text-xs tabular-nums text-[var(--ds-text-3)]">
            Page {safeIndex + 1} / {total}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setStaticReading((p) => !p)}
            className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--ds-line)] bg-[var(--ds-panel-2)] px-2.5 text-[11px] font-medium text-[var(--ds-text)] hover:bg-[var(--ds-hover)]"
          >
            <FileText className="h-3 w-3" />
            <span>{staticReading ? 'Interactive Flip' : 'Static Reading View'}</span>
          </button>

          {!staticReading && (
            <>
              <button
                type="button"
                disabled={safeIndex === 0}
                onClick={() => turnTo(safeIndex - 1)}
                aria-label="Previous page"
                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[var(--ds-line)] bg-[var(--ds-panel)] text-[var(--ds-text)] hover:bg-[var(--ds-hover)] disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                disabled={safeIndex >= total - 1}
                onClick={() => turnTo(safeIndex + 1)}
                aria-label="Next page"
                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[var(--ds-line)] bg-[var(--ds-panel)] text-[var(--ds-text)] hover:bg-[var(--ds-hover)] disabled:opacity-40"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </>
          )}
        </div>
      </div>

      {staticReading ? (
        <div className="space-y-4">
          {pages.map((page, i) => (
            <article
              key={page.id}
              className="rounded-xl border border-[var(--ds-line)] bg-[var(--ds-bg)] p-4"
            >
              <div className="mb-1 text-[11px] font-mono text-[var(--ds-text-3)]">
                {i + 1}. {page.label}
              </div>
              <h4 className="mb-2 text-sm font-semibold text-[var(--ds-text)]">{page.title}</h4>
              <div className="text-xs leading-relaxed text-[var(--ds-text-2)]">{page.content}</div>
            </article>
          ))}
        </div>
      ) : (
        <div style={{ perspective: '1400px' }}>
          <div
            className="relative rounded-xl border border-[var(--ds-line)] bg-[var(--ds-bg)] p-5 shadow-md transition-transform duration-300 ease-out"
            style={{
              transformOrigin: flipping === 'next' ? 'left center' : 'right center',
              transform:
                flipping === 'next'
                  ? 'rotateY(-24deg) translateZ(8px)'
                  : flipping === 'prev'
                    ? 'rotateY(24deg) translateZ(8px)'
                    : 'rotateY(0deg)',
              boxShadow: flipping
                ? 'inset -18px 0 28px rgba(0,0,0,0.14), 0 12px 30px rgba(0,0,0,0.12)'
                : undefined,
            }}
          >
            <h4 className="mb-2 text-base font-semibold text-[var(--ds-text)]">{current.title}</h4>
            <div className="text-sm leading-relaxed text-[var(--ds-text-2)]">{current.content}</div>
          </div>
        </div>
      )}
    </div>
  )
}
