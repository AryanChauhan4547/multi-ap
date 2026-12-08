'use client'

import { useCallback, useEffect, useRef } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import type { BaseEffectProps } from '@/lib/motion'

export interface TextScrambleProps extends BaseEffectProps {
  text: string
  triggerOnHover?: boolean
}

const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'

/**
 * Effect 44 — Text Scramble
 * Deterministic monospace glyph decode on hover/mount (always preserves real string in aria-label).
 */
export function TextScramble({
  text,
  triggerOnHover = true,
  enabled = true,
  qualityOverride,
  className = '',
}: TextScrambleProps) {
  const { effectiveQuality } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality
  const spanRef = useRef<HTMLSpanElement>(null)
  const rafRef = useRef<number>(0)

  const runScramble = useCallback(() => {
    if (quality === 'static' || !spanRef.current) return
    if (rafRef.current) cancelAnimationFrame(rafRef.current)
    const el = spanRef.current
    const startedAt = performance.now()
    const durationMs = 420

    const tick = (now: number) => {
      const p = Math.min(1, (now - startedAt) / durationMs)
      const resolvedCount = Math.floor(p * text.length)
      let out = ''
      for (let i = 0; i < text.length; i += 1) {
        const ch = text[i]!
        if (ch === ' ' || i < resolvedCount) {
          out += ch
        } else {
          const gIdx = Math.floor((now / 28 + i * 7) % GLYPHS.length)
          out += GLYPHS[gIdx]!
        }
      }
      el.textContent = out
      if (p < 1) {
        rafRef.current = requestAnimationFrame(tick)
      } else {
        el.textContent = text
        rafRef.current = 0
      }
    }

    rafRef.current = requestAnimationFrame(tick)
  }, [quality, text])

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
    }
  }, [])

  return (
    <span
      data-effect="text-scramble"
      data-effect-number="44"
      data-quality={quality}
      aria-label={text}
      onPointerEnter={triggerOnHover && quality !== 'static' ? runScramble : undefined}
      className={`inline-block font-mono ${className}`}
    >
      <span ref={spanRef} aria-hidden="true">
        {text}
      </span>
    </span>
  )
}
