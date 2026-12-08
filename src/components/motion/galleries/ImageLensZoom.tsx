'use client'

import { useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import type { BaseEffectProps } from '@/lib/motion'

export interface ImageLensZoomProps extends BaseEffectProps {
  children: ReactNode
  zoomScale?: number
  className?: string
}

/**
 * Effect 68 — Image Lens Zoom
 * Accessible click-or-pointer high-resolution pan-and-zoom inspection frame for permitted media.
 */
export function ImageLensZoom({
  children,
  zoomScale = 1.65,
  enabled = true,
  qualityOverride,
  className = '',
}: ImageLensZoomProps) {
  const { effectiveQuality } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality

  const [zoomed, setZoomed] = useState(false)
  const contentRef = useRef<HTMLDivElement>(null)

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!zoomed || !contentRef.current || quality === 'static') return
    const rect = e.currentTarget.getBoundingClientRect()
    const ox = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100
    const oy = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 100
    contentRef.current.style.transformOrigin = `${ox.toFixed(1)}% ${oy.toFixed(1)}%`
  }

  return (
    <div
      data-effect="image-lens-zoom"
      data-effect-number="68"
      data-quality={quality}
      className={`relative overflow-hidden rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] ${className}`}
    >
      <div
        onPointerMove={onPointerMove}
        onClick={() => setZoomed((z) => !z)}
        className={`relative overflow-hidden ${zoomed ? 'cursor-zoom-out' : 'cursor-zoom-in'}`}
      >
        <div
          ref={contentRef}
          style={{
            transform: zoomed ? `scale(${zoomScale})` : 'scale(1)',
            transition: quality === 'static' ? 'none' : 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          {children}
        </div>
      </div>
      <button
        type="button"
        onClick={() => setZoomed((z) => !z)}
        aria-pressed={zoomed}
        className="absolute bottom-2.5 right-2.5 rounded-md border border-[var(--ds-line)] bg-[var(--ds-panel)]/90 px-2 py-1 text-[11px] font-medium text-[var(--ds-text)] hover:bg-[var(--ds-hover)]"
      >
        {zoomed ? 'Reset 1x' : `Inspect ${zoomScale}x`}
      </button>
    </div>
  )
}
