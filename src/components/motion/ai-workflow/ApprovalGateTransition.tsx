'use client'

import { ShieldAlert, ShieldCheck, ShieldX } from 'lucide-react'
import { useMotion } from '@/providers/MotionProvider'
import { CSS_EASE, type BaseEffectProps } from '@/lib/motion'

export type ApprovalStatus = 'pending' | 'approved' | 'rejected'

export interface ApprovalGateTransitionProps extends BaseEffectProps {
  status: ApprovalStatus
  label?: string
  className?: string
}

/**
 * Effect 86 — Approval Gate Transition
 * Deliberate semantic gate transition when a real human approval request resolves.
 */
export function ApprovalGateTransition({
  status,
  label,
  enabled = true,
  qualityOverride,
  className = '',
}: ApprovalGateTransitionProps) {
  const { effectiveQuality } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality

  const styleMap = {
    pending: 'border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-300',
    approved: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300',
    rejected: 'border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-300',
  } as const

  const Icon = status === 'approved' ? ShieldCheck : status === 'rejected' ? ShieldX : ShieldAlert
  const text = label ?? (status === 'approved' ? 'Approved' : status === 'rejected' ? 'Rejected' : 'Approval Required')

  return (
    <span
      role="status"
      aria-live="polite"
      data-effect="approval-gate-transition"
      data-effect-number="86"
      data-quality={quality}
      data-status={status}
      style={{
        transition:
          quality === 'static'
            ? 'none'
            : `background-color 280ms ${CSS_EASE.emilSnappy}, border-color 280ms ${CSS_EASE.emilSnappy}, color 200ms ease`,
      }}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${styleMap[status]} ${className}`}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      <span>{text}</span>
    </span>
  )
}
