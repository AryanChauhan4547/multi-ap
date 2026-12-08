'use client'

import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { useMotion } from '@/providers/MotionProvider'
import { CSS_EASE, type BaseEffectProps } from '@/lib/motion'

export interface BreadcrumbSegment {
  label: string
  href?: string
}

export interface BreadcrumbSlideTransitionProps extends BaseEffectProps {
  segments: readonly BreadcrumbSegment[]
  className?: string
}

/**
 * Effect 79 — Breadcrumb Slide Transition
 * Directional slide-in for newly pushed hierarchical breadcrumb segments.
 */
export function BreadcrumbSlideTransition({
  segments,
  enabled = true,
  qualityOverride,
  className = '',
}: BreadcrumbSlideTransitionProps) {
  const { effectiveQuality } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality

  return (
    <nav
      aria-label="Breadcrumb"
      data-effect="breadcrumb-slide-transition"
      data-effect-number="79"
      data-quality={quality}
      className={`flex items-center gap-1.5 text-xs text-[var(--ds-text-2)] ${className}`}
    >
      {segments.map((seg, idx) => {
        const isLast = idx === segments.length - 1
        return (
          <span
            key={`${seg.label}-${idx}`}
            style={{
              animation:
                quality === 'static' ? 'none' : `omniCrumbSlide 220ms ${CSS_EASE.emilSnappy} both`,
              animationDelay: quality === 'static' ? '0ms' : `${Math.min(idx * 35, 140)}ms`,
            }}
            className="inline-flex items-center gap-1.5"
          >
            {idx > 0 && <ChevronRight className="h-3.5 w-3.5 text-[var(--ds-text-3)]" aria-hidden="true" />}
            {seg.href && !isLast ? (
              <Link href={seg.href} className="transition-colors hover:text-[var(--ds-text)]">
                {seg.label}
              </Link>
            ) : (
              <span aria-current={isLast ? 'page' : undefined} className={isLast ? 'font-medium text-[var(--ds-text)]' : ''}>
                {seg.label}
              </span>
            )}
          </span>
        )
      })}
      <style jsx>{`
        @keyframes omniCrumbSlide {
          from {
            opacity: 0;
            transform: translateX(-8px);
          }
          to {
            opacity: 1;
            transform: translateX(0);
          }
        }
      `}</style>
    </nav>
  )
}
