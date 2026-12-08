'use client'

import { useMotion } from '@/providers/MotionProvider'
import { CSS_EASE, type BaseEffectProps } from '@/lib/motion'

export interface RollingTextProps extends BaseEffectProps {
  text: string
}

/**
 * Effect 45 — Rolling Text
 * Osmo dual-slot vertical character roll on hover/focus for refined navigation links.
 */
export function RollingText({
  text,
  enabled = true,
  qualityOverride,
  className = '',
}: RollingTextProps) {
  const { effectiveQuality, capabilities } = useMotion()
  const quality =
    !enabled || capabilities.isTouchPrimary ? 'static' : qualityOverride ?? effectiveQuality

  if (quality === 'static') {
    return (
      <span
        data-effect="rolling-text"
        data-effect-number="45"
        data-quality="static"
        className={className}
      >
        {text}
      </span>
    )
  }

  return (
    <span
      data-effect="rolling-text"
      data-effect-number="45"
      data-quality={quality}
      aria-label={text}
      className={`group/roll relative inline-flex overflow-hidden align-middle leading-none ${className}`}
    >
      <span aria-hidden="true" className="inline-flex">
        {Array.from(text).map((ch, idx) => (
          <span key={idx} className="relative inline-block overflow-hidden">
            <span
              className="block transition-transform duration-300 group-hover/roll:-translate-y-full"
              style={{
                transitionTimingFunction: CSS_EASE.osmoExpo,
                transitionDelay: `${Math.min(idx * 16, 160)}ms`,
              }}
            >
              {ch === ' ' ? '\u00A0' : ch}
            </span>
            <span
              className="absolute inset-0 block translate-y-full transition-transform duration-300 group-hover/roll:translate-y-0"
              style={{
                transitionTimingFunction: CSS_EASE.osmoExpo,
                transitionDelay: `${Math.min(idx * 16, 160)}ms`,
              }}
            >
              {ch === ' ' ? '\u00A0' : ch}
            </span>
          </span>
        ))}
      </span>
    </span>
  )
}
