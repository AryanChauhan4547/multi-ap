'use client'

import { useCallback, useRef, type PointerEvent, type ReactNode } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import type { BaseEffectProps } from '@/lib/motion'

export interface LiquidGlassProps extends BaseEffectProps {
  children: ReactNode
  as?: 'div' | 'header' | 'nav' | 'aside'
}

/**
 * Web-native translucent optical surface inspired by Liquid Glass materials.
 * Uses controlled backdrop blur, pointer-reactive specular rim highlight, and clean opaque fallback in static mode.
 */
export function LiquidGlass({
  children,
  as = 'div',
  enabled = true,
  intensity = 0.7,
  qualityOverride,
  className = '',
}: LiquidGlassProps) {
  const { effectiveQuality } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality
  const rimRef = useRef<HTMLDivElement>(null)
  const Tag = as

  const onPointerMove = useCallback((e: PointerEvent<HTMLElement>) => {
    const rim = rimRef.current
    if (!rim) return
    const rect = e.currentTarget.getBoundingClientRect()
    const x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100
    const y = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 100
    rim.style.opacity = '1'
    rim.style.background = `radial-gradient(240px circle at ${x.toFixed(1)}% ${y.toFixed(1)}%, rgba(255,255,255,0.14), transparent 70%)`
  }, [])

  const onPointerLeave = useCallback(() => {
    if (rimRef.current) rimRef.current.style.opacity = '0'
  }, [])

  if (quality === 'static') {
    return (
      <Tag
        data-effect="liquid-glass"
        data-effect-number="10"
        data-quality="static"
        className={`border border-[var(--ds-line)] bg-[var(--ds-panel)] ${className}`}
      >
        {children}
      </Tag>
    )
  }

  const blurPx = Math.round((quality === 'full' ? 16 : 10) * Math.max(0.5, intensity))

  return (
    <Tag
      data-effect="liquid-glass"
      data-effect-number="10"
      data-quality={quality}
      onPointerMove={quality === 'full' ? onPointerMove : undefined}
      onPointerLeave={quality === 'full' ? onPointerLeave : undefined}
      className={`relative border border-[var(--ds-line)]/80 bg-[var(--ds-panel)]/75 shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_8px_24px_rgba(0,0,0,0.08)] ${className}`}
      style={{
        backdropFilter: `blur(${blurPx}px) saturate(145%)`,
        WebkitBackdropFilter: `blur(${blurPx}px) saturate(145%)`,
      }}
    >
      {quality === 'full' && (
        <div
          ref={rimRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[inherit] opacity-0 transition-opacity duration-200"
        />
      )}
      {children}
    </Tag>
  )
}
