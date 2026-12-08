'use client'

import { useState } from 'react'

export default function CheckoutButton({ planId, interval }: { planId: string; interval: 'MONTHLY' | 'YEARLY' }) {
  const [working, setWorking] = useState(false)
  const [error, setError] = useState('')

  async function startCheckout() {
    setWorking(true)
    setError('')
    try {
      const response = await fetch('/api/billing/checkout', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ planId, interval }),
      })
      const result = await response.json() as { url?: string; error?: string }
      if (!response.ok || !result.url) throw new Error(result.error || 'Checkout could not be started.')
      window.location.assign(result.url)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Checkout could not be started.')
      setWorking(false)
    }
  }

  return (
    <div data-motion-id="MOTION-000210" className="flex flex-col items-start">
      <button
        type="button"
        onClick={startCheckout}
        disabled={working}
        data-state={working ? 'pending' : 'idle'}
        className="omni-btn-primary relative h-9 overflow-hidden px-4 text-xs transition-transform duration-150 active:scale-[0.975] sm:text-sm"
      >
        {working && (
          <span
            aria-hidden="true"
            className="omni-progress-silk pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/25 to-transparent"
          />
        )}
        <span className="relative z-10 inline-flex items-center gap-2">
          {working && (
            <span
              className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent"
              aria-hidden="true"
            />
          )}
          <span>{working ? 'Connecting to Stripe…' : `Subscribe ${interval === 'MONTHLY' ? 'monthly' : 'yearly'}`}</span>
        </span>
      </button>
      {error && (
        <p
          role="alert"
          className="omni-shake-guard mt-2 rounded-lg border border-[var(--omni-danger)]/30 bg-[var(--omni-danger)]/10 px-2.5 py-1.5 text-xs text-[var(--omni-danger)]"
        >
          {error}
        </p>
      )}
    </div>
  )
}
