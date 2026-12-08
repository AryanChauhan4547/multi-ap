'use client'

import { useEffect, useRef } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import type { BaseEffectProps } from '@/lib/motion'

export interface AnimatedNumberProps extends BaseEffectProps {
  value: number
  decimals?: number
  prefix?: string
  suffix?: string
  className?: string
}

/**
 * Effect 99 — Animated Number Interpolation
 * Tabular-nums eased numeric ticker mutating textContent directly via ref.
 */
export function AnimatedNumber({
  value,
  decimals = 0,
  prefix = '',
  suffix = '',
  enabled = true,
  qualityOverride,
  className = '',
}: AnimatedNumberProps) {
  const { effectiveQuality } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality

  const spanRef = useRef<HTMLSpanElement>(null)
  const prevRef = useRef<number>(value)

  const formatVal = (v: number) =>
    `${prefix}${v.toLocaleString(undefined, {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    })}${suffix}`

  useEffect(() => {
    const el = spanRef.current
    if (!el) return
    const from = prevRef.current
    const to = value
    prevRef.current = to

    if (quality === 'static' || from === to) {
      el.textContent = formatVal(to)
      return
    }

    let rafId = 0
    const start = performance.now()
    const duration = 420
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration)
      const eased = 1 - Math.pow(1 - p, 3)
      const current = from + (to - from) * eased
      el.textContent = formatVal(current)
      if (p < 1) rafId = window.requestAnimationFrame(tick)
      else el.textContent = formatVal(to)
    }
    rafId = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(rafId)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [decimals, prefix, quality, suffix, value])

  return (
    <span
      ref={spanRef}
      aria-label={formatVal(value)}
      data-effect="animated-number-interpolation"
      data-effect-number="99"
      data-quality={quality}
      className={`font-mono tabular-nums ${className}`}
    >
      {formatVal(value)}
    </span>
  )
}
