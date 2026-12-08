'use client'

import { useRef, type ReactNode } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { gsap, useGsapContext } from '@/lib/motion/gsap-setup'
import type { BaseEffectProps } from '@/lib/motion'

export interface ParallaxLayer {
  id: string
  speed: number
  content: ReactNode
  className?: string
}

export interface MultiLayerParallaxProps extends BaseEffectProps {
  layers: readonly ParallaxLayer[]
}

/**
 * Effect 31 — Multi-layer Parallax
 * Depth-stratified layers scrubbed cleanly on native scroll via GSAP ScrollTrigger.
 */
export function MultiLayerParallax({
  layers,
  enabled = true,
  intensity = 0.8,
  qualityOverride,
  className = '',
}: MultiLayerParallaxProps) {
  const { effectiveQuality } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality
  const rootRef = useRef<HTMLDivElement>(null)
  const layerRefs = useRef<Array<HTMLDivElement | null>>([])

  useGsapContext(
    rootRef,
    () => {
      const root = rootRef.current
      if (!root) return
      const scale = quality === 'full' ? 1 : 0.55

      layers.forEach((layer, i) => {
        const el = layerRefs.current[i]
        if (!el) return
        const delta = layer.speed * 42 * intensity * scale
        gsap.fromTo(
          el,
          { y: -delta },
          {
            y: delta,
            ease: 'none',
            scrollTrigger: {
              trigger: root,
              start: 'top bottom',
              end: 'bottom top',
              scrub: true,
            },
          },
        )
      })
    },
    [intensity, layers.length, quality],
    quality !== 'static',
  )

  return (
    <div
      ref={rootRef}
      data-effect="multi-layer-parallax"
      data-effect-number="31"
      data-quality={quality}
      className={`relative overflow-hidden ${className}`}
    >
      {layers.map((layer, i) => (
        <div
          key={layer.id}
          ref={(el) => {
            layerRefs.current[i] = el
          }}
          className={`will-change-transform ${layer.className ?? ''}`}
        >
          {layer.content}
        </div>
      ))}
    </div>
  )
}
