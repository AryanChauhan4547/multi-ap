'use client'

import { Suspense, lazy, useRef, type PointerEvent, type ReactNode } from 'react'
import { useMotion } from '@/providers/MotionProvider'

const ProceduralMotionSurface = lazy(() =>
  import('@/components/motion/ProceduralMotionSurface').then((m) => ({
    default: m.ProceduralMotionSurface,
  })),
)

export interface MediaSurfaceMotionFrameProps {
  mode: 'image-search' | 'video-search'
  children: ReactNode
}

/**
 * Non-intrusive presentation-layer S+ motion frame wrapping protected Media Studio
 * search surfaces without modifying any checksum-protected files or content safeguards.
 */
export function MediaSurfaceMotionFrame({ mode, children }: MediaSurfaceMotionFrameProps) {
  const { effectiveQuality } = useMotion()
  const isStatic = effectiveQuality === 'static'
  const frameRef = useRef<HTMLDivElement>(null)

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (isStatic || !frameRef.current) return
    const rect = frameRef.current.getBoundingClientRect()
    const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100))
    const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / Math.max(1, rect.height)) * 100))
    frameRef.current.style.setProperty('--mx', `${x.toFixed(1)}%`)
    frameRef.current.style.setProperty('--my', `${y.toFixed(1)}%`)
  }

  return (
    <div
      ref={frameRef}
      onPointerMove={isStatic ? undefined : handlePointerMove}
      data-media-motion-frame={mode}
      data-quality={effectiveQuality}
      className="relative min-h-full overflow-x-clip"
    >
      {/* Subtle viewport-gated ambient GPU shader ribbon at the top of the studio surface */}
      {!isStatic && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-56 overflow-hidden opacity-30 dark:opacity-40"
          style={{
            maskImage: 'linear-gradient(to bottom, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.35) 60%, transparent 100%)',
            WebkitMaskImage:
              'linear-gradient(to bottom, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.35) 60%, transparent 100%)',
          }}
        >
          <Suspense fallback={null}>
            <ProceduralMotionSurface
              recipe={mode === 'image-search' ? 'iridescent-film' : 'liquid-chrome'}
              intensity={0.65}
              className="h-full w-full"
            />
          </Suspense>
        </div>
      )}

      {/* Zero-rerender pointer-following ambient spotlight aura */}
      {!isStatic && (
        <div
          aria-hidden="true"
          data-motion-id="MOTION-000445"
          data-motion-tier="S+"
          className="omni-media-spotlight pointer-events-none absolute inset-0 z-0"
        />
      )}

      <div className="relative z-10">{children}</div>
    </div>
  )
}
