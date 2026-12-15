'use client'

import { useCallback, useRef, type PointerEvent } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import type { BaseEffectProps } from '@/lib/motion'

export interface CursorImageLensProps extends BaseEffectProps {
  src: string
  alt: string
  zoom?: number
  lensSizePx?: number
}

/**
 * Effect 28 — Cursor Image Lens
 * Circular optical loupe magnifying permitted imagery smoothly under the cursor with hairline reticle.
 */
export function CursorImageLens({
  src,
  alt,
  zoom = 2.1,
  lensSizePx = 132,
  enabled = true,
  qualityOverride,
  className = '',
}: CursorImageLensProps) {
  const { effectiveQuality, capabilities } = useMotion()
  const quality =
    !enabled || capabilities.isTouchPrimary ? 'static' : qualityOverride ?? effectiveQuality

  const containerRef = useRef<HTMLDivElement>(null)
  const lensRef = useRef<HTMLDivElement>(null)

  const onMove = useCallback(
    (e: PointerEvent<HTMLDivElement>) => {
      const container = containerRef.current
      const lens = lensRef.current
      if (!container || !lens) return
      const rect = container.getBoundingClientRect()
      const x = e.clientX - rect.left
      const y = e.clientY - rect.top
      const pctX = (x / Math.max(1, rect.width)) * 100
      const pctY = (y / Math.max(1, rect.height)) * 100

      lens.style.opacity = '1'
      lens.style.transform = `translate3d(${(x - lensSizePx / 2).toFixed(1)}px, ${(y - lensSizePx / 2).toFixed(1)}px, 0)`
      lens.style.backgroundPosition = `${pctX.toFixed(2)}% ${pctY.toFixed(2)}%`
      lens.style.backgroundSize = `${Math.round(rect.width * zoom)}px ${Math.round(rect.height * zoom)}px`
    },
    [lensSizePx, zoom],
  )

  const onLeave = useCallback(() => {
    if (lensRef.current) lensRef.current.style.opacity = '0'
  }, [])

  return (
    <div
      ref={containerRef}
      onPointerMove={quality !== 'static' ? onMove : undefined}
      onPointerLeave={quality !== 'static' ? onLeave : undefined}
      data-effect="cursor-image-lens"
      data-effect-number="28"
      data-quality={quality}
      className={`relative overflow-hidden ${className}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} loading="lazy" decoding="async" className="block h-full w-full object-cover" />
      {quality !== 'static' && (
        <div
          ref={lensRef}
          aria-hidden="true"
          className="pointer-events-none absolute left-0 top-0 z-20 rounded-full border border-white/60 opacity-0 shadow-xl ring-1 ring-black/20 transition-opacity duration-150 will-change-transform"
          style={{
            width: lensSizePx,
            height: lensSizePx,
            backgroundImage: `url(${src})`,
            backgroundRepeat: 'no-repeat',
          }}
        />
      )}
    </div>
  )
}
