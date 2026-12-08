'use client'

import { useCallback, useEffect, useRef } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import type { BaseEffectProps } from '@/lib/motion'

export interface VariableFontMorphProps extends BaseEffectProps {
  text: string
  as?: 'h1' | 'h2' | 'h3' | 'span'
  minWeight?: number
  maxWeight?: number
}

/**
 * Effect 47 — Variable Font Morph
 * Pointer-responsive Inter variable font weight (wght) interpolation using existing Inter typography.
 */
export function VariableFontMorph({
  text,
  as = 'h2',
  minWeight = 380,
  maxWeight = 780,
  enabled = true,
  qualityOverride,
  className = '',
}: VariableFontMorphProps) {
  const { effectiveQuality, capabilities } = useMotion()
  const quality =
    !enabled || capabilities.isTouchPrimary ? 'static' : qualityOverride ?? effectiveQuality

  const rootRef = useRef<HTMLDivElement>(null)
  const charRefs = useRef<Array<HTMLSpanElement | null>>([])
  const centersRef = useRef<number[]>([])
  const rafRef = useRef<number>(0)
  const ptrXRef = useRef<number | null>(null)
  const Tag = as

  const measure = useCallback(() => {
    const root = rootRef.current
    if (!root) return
    const baseLeft = root.getBoundingClientRect().left
    centersRef.current = charRefs.current.map((el) => {
      if (!el) return 0
      const r = el.getBoundingClientRect()
      return r.left - baseLeft + r.width * 0.5
    })
  }, [])

  useEffect(() => {
    if (quality === 'static') return
    measure()
    const root = rootRef.current
    if (!root) return
    const ro = new ResizeObserver(() => { window.requestAnimationFrame(measure) })
    ro.observe(root)
    return () => {
      ro.disconnect()
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
    }
  }, [measure, quality, text])

  const applyWeights = useCallback(() => {
    rafRef.current = 0
    const px = ptrXRef.current
    const radius = 150
    for (let i = 0; i < charRefs.current.length; i += 1) {
      const el = charRefs.current[i]
      if (!el) continue
      if (px === null) {
        el.style.fontVariationSettings = `'wght' ${minWeight}`
        continue
      }
      const dist = Math.abs(px - (centersRef.current[i] ?? 0))
      const factor = Math.max(0, 1 - dist / radius)
      const wght = Math.round(minWeight + (maxWeight - minWeight) * factor)
      el.style.fontVariationSettings = `'wght' ${wght}`
    }
  }, [maxWeight, minWeight])

  const onMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const rect = e.currentTarget.getBoundingClientRect()
      ptrXRef.current = e.clientX - rect.left
      if (!rafRef.current) rafRef.current = requestAnimationFrame(applyWeights)
    },
    [applyWeights],
  )

  const onLeave = useCallback(() => {
    ptrXRef.current = null
    if (!rafRef.current) rafRef.current = requestAnimationFrame(applyWeights)
  }, [applyWeights])

  if (quality === 'static') {
    return (
      <Tag
        data-effect="variable-font-morph"
        data-effect-number="47"
        data-quality="static"
        className={className}
      >
        {text}
      </Tag>
    )
  }

  return (
    <div
      ref={rootRef}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
      data-effect="variable-font-morph"
      data-effect-number="47"
      data-quality={quality}
      className="inline-block"
    >
      <Tag className={className} aria-label={text}>
        <span aria-hidden="true">
          {Array.from(text).map((ch, i) => (
            <span
              key={i}
              ref={(el) => {
                charRefs.current[i] = el
              }}
              className="inline-block transition-[font-variation-settings] duration-150"
              style={{ fontVariationSettings: `'wght' ${minWeight}` }}
            >
              {ch === ' ' ? '\u00A0' : ch}
            </span>
          ))}
        </span>
      </Tag>
    </div>
  )
}
