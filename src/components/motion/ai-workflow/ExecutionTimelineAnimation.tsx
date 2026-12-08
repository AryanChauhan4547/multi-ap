'use client'

import { type ReactNode } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { CSS_EASE, type BaseEffectProps } from '@/lib/motion'

export interface TimelineEntry {
  id: string
  title: string
  meta?: string
  status?: 'done' | 'active' | 'pending' | 'failed'
  detail?: ReactNode
}

export interface ExecutionTimelineAnimationProps extends BaseEffectProps {
  items: readonly TimelineEntry[]
  className?: string
}

/**
 * Effect 90 — Execution Timeline Animation
 * Progressive vertical spine draw and staggered reveal for genuine execution history.
 */
export function ExecutionTimelineAnimation({
  items,
  enabled = true,
  qualityOverride,
  className = '',
}: ExecutionTimelineAnimationProps) {
  const { effectiveQuality } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality

  return (
    <ol
      data-effect="execution-timeline-animation"
      data-effect-number="90"
      data-quality={quality}
      className={`relative space-y-3 pl-5 ${className}`}
    >
      <span
        aria-hidden="true"
        style={{
          transformOrigin: 'top center',
          animation: quality === 'static' ? 'none' : `omniSpineGrow 420ms ${CSS_EASE.osmoExpo} both`,
        }}
        className="absolute bottom-2 left-[7px] top-2 w-px bg-[var(--ds-line-strong)]"
      />
      {items.map((item, idx) => {
        const dotColor =
          item.status === 'done'
            ? 'bg-emerald-500'
            : item.status === 'active'
              ? 'bg-[var(--ds-accent)]'
              : item.status === 'failed'
                ? 'bg-rose-500'
                : 'bg-[var(--ds-text-3)]'

        return (
          <li
            key={item.id}
            style={{
              animation:
                quality === 'static' ? 'none' : `omniTimelineStep 260ms ${CSS_EASE.emilSnappy} both`,
              animationDelay: quality === 'static' ? '0ms' : `${Math.min(idx * 45, 220)}ms`,
            }}
            className="relative rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-2)] px-3 py-2"
          >
            <span
              aria-hidden="true"
              className={`absolute -left-[18px] top-3 h-2.5 w-2.5 rounded-full border-2 border-[var(--ds-bg)] ${dotColor}`}
            />
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[var(--ds-text)]">{item.title}</span>
              {item.meta && <span className="font-mono text-[10px] text-[var(--ds-text-3)]">{item.meta}</span>}
            </div>
            {item.detail && <div className="mt-1 text-xs text-[var(--ds-text-2)]">{item.detail}</div>}
          </li>
        )
      })}
      <style jsx>{`
        @keyframes omniSpineGrow {
          from {
            transform: scaleY(0);
          }
          to {
            transform: scaleY(1);
          }
        }
        @keyframes omniTimelineStep {
          from {
            opacity: 0;
            transform: translateX(-6px);
          }
          to {
            opacity: 1;
            transform: translateX(0);
          }
        }
      `}</style>
    </ol>
  )
}
