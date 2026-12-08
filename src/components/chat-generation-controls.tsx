'use client'

import { ArrowUp } from 'lucide-react'
import { useMotion } from '@/providers/MotionProvider'

export default function ChatGenerationControls({
  busy,
  sendDisabled,
  sendLabel,
}: {
  busy: boolean
  sendDisabled: boolean
  sendLabel: string
}) {
  const { effectiveQuality } = useMotion()
  const isStatic = effectiveQuality === 'static'
  const label = busy ? 'Generating reply' : sendLabel
  const isDisabled = busy || sendDisabled
  return (
    <button
      type="submit"
      data-motion-id="MOTION-000223"
      className={`relative inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-[var(--ds-accent)] text-white shadow-[var(--ds-shadow-xs)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ds-accent)] focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:bg-[var(--ds-panel-2)] disabled:text-[var(--ds-text-3)] disabled:shadow-none ${
        !isStatic
          ? 'transition-[transform,background-color,box-shadow] duration-200 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:scale-[1.04] hover:bg-[var(--ds-accent-hover)] active:scale-[0.94] disabled:hover:scale-100 disabled:active:scale-100'
          : 'transition-colors duration-150 hover:bg-[var(--ds-accent-hover)]'
      }`}
      disabled={isDisabled}
      aria-label={label}
      title={label}
    >
      {busy && !isStatic && (
        <span
          aria-hidden="true"
          className="omni-heartbeat pointer-events-none absolute -inset-1 rounded-xl border border-[var(--ds-accent)]/60"
        />
      )}
      {busy || sendLabel !== 'Send' ? (
        <span
          key="busy"
          className={`h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent ${
            !isStatic ? 'omni-tab-enter' : ''
          }`}
          aria-hidden="true"
        />
      ) : (
        <ArrowUp
          key="idle"
          className={`h-4 w-4 ${!isStatic ? 'omni-tab-enter' : ''}`}
          strokeWidth={2}
          aria-hidden="true"
        />
      )}
    </button>
  )
}
