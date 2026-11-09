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
    <div className="mt-4">
      <button type="button" onClick={startCheckout} disabled={working} className="rounded-lg bg-[var(--primary)] px-4 py-2 text-sm font-medium text-white disabled:opacity-60">
        {working ? 'Connecting to Stripe…' : `Subscribe ${interval === 'MONTHLY' ? 'monthly' : 'yearly'}`}
      </button>
      {error && <p role="alert" className="mt-2 text-xs text-[var(--error)]">{error}</p>}
    </div>
  )
}
