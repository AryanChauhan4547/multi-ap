'use client'

import { useCallback, useEffect, useRef } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import type { BaseEffectProps } from '@/lib/motion'

export interface FollowTextProps extends BaseEffectProps {
  text: string
  as?: 'h1' | 'h2' | 'h3' | 'span'
}

interface CharCenter {
  x: number
  y: number
}

export function FollowText({
  text,
  as = 'h1',
  enabled = true,
  intensity = 0.65,
  qualityOverride,
  className = '',
}: FollowTextProps) {
  const { effectiveQuality, capabilities } = useMotion()
  const quality =
    !enabled || capabilities.isTouchPrimary
      ? 'static'
      : qualityOverride ?? effectiveQuality

  const containerRef = useRef<HTMLDivElement>(null)
  const charRefs = useRef<Array<HTMLSpanElement | null>>([])
  const centersRef = useRef<Array<CharCenter | null>>([])
  const rafRef = useRef<number>(0)
  const pointerRef = useRef<{ x: number; y: number; active: boolean }>({ x: 0, y: 0, active: false })

  const measureCenters = useCallback(() => {
    const container = containerRef.current
    if (!container) return
    const base = container.getBoundingClientRect()
    centersRef.current = charRefs.current.map((el) => {
      if (!el) return null
      const r = el.getBoundingClientRect()
      return {
        x: r.left - base.left + r.width * 0.5,
        y: r.top - base.top + r.height * 0.5,
      }
    })
  }, [])

  const applyTransforms = useCallback(() => {
    rafRef.current = 0
    const ptr = pointerRef.current
    const maxShift = (quality === 'full' ? 14 : 8) * intensity
    const radius = 180

    for (let i = 0; i < charRefs.current.length; i += 1) {
      const el = charRefs.current[i]
      if (!el) continue
      if (!ptr.active) {
        el.style.transform = 'translate3d(0, 0, 0)'
        continue
      }
      const center = centersRef.current[i]
      if (!center) continue
      const dx = ptr.x - center.x
      const dy = ptr.y - center.y
      const dist = Math.hypot(dx, dy)
      const influence = Math.max(0, 1 - dist / radius)
      if (influence <= 0.001) {
        el.style.transform = 'translate3d(0, 0, 0)'
      } else {
        const tx = (-dx / radius) * influence * 5 * intensity
        const ty = -influence * maxShift
        const rot = (dx > 0 ? 1 : -1) * influence * 6.5 * intensity
        const scale = 1 + influence * 0.09
        el.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) rotate(${rot.toFixed(2)}deg) scale(${scale.toFixed(3)})`
      }
    }
  }, [intensity, quality])

  useEffect(() => {
    if (quality === 'static') return
    const activeCharCount = Array.from(text).filter((ch) => !/\s/.test(ch)).length
    charRefs.current.length = activeCharCount
    measureCenters()
    const container = containerRef.current
    if (!container) return
    const ro = new ResizeObserver(() => { window.requestAnimationFrame(measureCenters) })
    ro.observe(container)
    return () => {
      ro.disconnect()
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current)
        rafRef.current = 0
      }
    }
  }, [measureCenters, quality, text])

  const onPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const rect = e.currentTarget.getBoundingClientRect()
      pointerRef.current = {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
        active: true,
      }
      if (!rafRef.current) {
        rafRef.current = requestAnimationFrame(applyTransforms)
      }
    },
    [applyTransforms],
  )

  const onPointerLeave = useCallback(() => {
    pointerRef.current.active = false
    if (!rafRef.current) {
      rafRef.current = requestAnimationFrame(applyTransforms)
    }
  }, [applyTransforms])

  const Tag = as

  if (quality === 'static') {
    return (
      <Tag data-effect="follow-text" data-effect-number="08" data-quality="static" className={className}>
        {text}
      </Tag>
    )
  }

  const tokens = text.split(/(\s+)/)
  let charCursor = 0
  const renderedTokens = tokens.map((token, tokenIdx) => {
    if (!token) return null
    if (/^\s+$/.test(token)) {
      return <span key={`ws-${tokenIdx}`}> </span>
    }
    const wordChars = Array.from(token)
    return (
      <span key={`w-${tokenIdx}`} className="inline-block whitespace-nowrap">
        {wordChars.map((char) => {
          const idx = charCursor
          charCursor += 1
          return (
            <span
              key={idx}
              ref={(el) => {
                charRefs.current[idx] = el
              }}
              className="inline-block transition-transform duration-150 ease-out will-change-transform"
            >
              {char}
            </span>
          )
        })}
      </span>
    )
  })
  return (
    <div
      ref={containerRef}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      data-effect="follow-text"
      data-effect-number="08"
      data-quality={quality}
      className="relative inline-block"
    >
      <Tag className={className} aria-label={text}>
        <span aria-hidden="true">{renderedTokens}</span>
      </Tag>
    </div>
  )
}
