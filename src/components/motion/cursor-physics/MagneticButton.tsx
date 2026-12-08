'use client'

import { useCallback, useRef, type ButtonHTMLAttributes, type PointerEvent, type ReactNode } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { gsap } from '@/lib/motion/gsap-setup'
import { OSMO_EASE, type BaseEffectProps } from '@/lib/motion'

export interface MagneticButtonProps
  extends BaseEffectProps,
    Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className'> {
  children: ReactNode
  strengthPx?: number
}

/**
 * Effect 21 — Magnetic Buttons
 * Spring-damped pointer attraction pulling both button shell and inner label toward the cursor.
 */
export function MagneticButton({
  children,
  strengthPx = 12,
  enabled = true,
  intensity = 0.8,
  qualityOverride,
  className = '',
  type = 'button',
  ...rest
}: MagneticButtonProps) {
  const { effectiveQuality, capabilities } = useMotion()
  const quality =
    !enabled || capabilities.isTouchPrimary ? 'static' : qualityOverride ?? effectiveQuality

  const btnRef = useRef<HTMLButtonElement>(null)
  const labelRef = useRef<HTMLSpanElement>(null)

  const onPointerMove = useCallback(
    (e: PointerEvent<HTMLButtonElement>) => {
      if (quality === 'static' || !btnRef.current) return
      const rect = btnRef.current.getBoundingClientRect()
      const relX = (e.clientX - rect.left) / Math.max(1, rect.width) - 0.5
      const relY = (e.clientY - rect.top) / Math.max(1, rect.height) - 0.5
      const pull = strengthPx * intensity * (quality === 'full' ? 1 : 0.6)

      gsap.to(btnRef.current, {
        x: relX * pull * 2,
        y: relY * pull * 2,
        duration: 0.3,
        ease: OSMO_EASE.snappyOut,
        overwrite: 'auto',
      })
      if (labelRef.current) {
        gsap.to(labelRef.current, {
          x: relX * pull * 0.75,
          y: relY * pull * 0.75,
          duration: 0.3,
          ease: OSMO_EASE.snappyOut,
          overwrite: 'auto',
        })
      }
    },
    [intensity, quality, strengthPx],
  )

  const onPointerLeave = useCallback(() => {
    if (!btnRef.current) return
    gsap.to(btnRef.current, {
      x: 0,
      y: 0,
      duration: 0.55,
      ease: OSMO_EASE.elasticOut,
      overwrite: 'auto',
    })
    if (labelRef.current) {
      gsap.to(labelRef.current, {
        x: 0,
        y: 0,
        duration: 0.55,
        ease: OSMO_EASE.elasticOut,
        overwrite: 'auto',
      })
    }
  }, [])

  return (
    <button
      ref={btnRef}
      type={type}
      onPointerMove={quality !== 'static' ? onPointerMove : undefined}
      onPointerLeave={quality !== 'static' ? onPointerLeave : undefined}
      data-effect="magnetic-buttons"
      data-effect-number="21"
      data-quality={quality}
      className={`relative inline-flex items-center justify-center will-change-transform ${className}`}
      {...rest}
    >
      <span ref={labelRef} className="inline-flex items-center gap-2 will-change-transform">
        {children}
      </span>
    </button>
  )
}
