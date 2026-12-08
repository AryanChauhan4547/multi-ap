'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { CreditCard } from 'lucide-react'

export default function StripeCancellationForm() {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  async function cancel() {
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch('/api/billing/cancel', { method: 'POST', cache: 'no-store' })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error || 'Stripe cancellation could not be scheduled.')
      setMessage('Stripe cancellation is scheduled for the end of the current billing period. No future renewal is scheduled; deleting the OmniAI account does not issue a refund for the current period.')
      router.refresh()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Stripe cancellation could not be scheduled.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section data-motion-id="MOTION-000308" className="omni-card omni-section-settle overflow-hidden">
      <div className="flex items-center gap-2.5 border-b border-[var(--omni-border)] px-5 py-4 sm:px-6">
        <CreditCard className="h-4 w-4 text-[var(--omni-text-muted)]" />
        <div>
          <h2 className="text-sm font-semibold tracking-tight text-[var(--omni-text)]">Stripe subscription</h2>
          <p className="text-xs text-[var(--omni-text-muted)]">Manage active recurring billing</p>
        </div>
      </div>
      <div className="p-5 sm:p-6">
        <p className="text-xs leading-5 text-[var(--omni-text-muted)]">
          Schedule cancellation at the end of your current period. Stripe controls the effective date. The current paid period is not refunded by account deletion.
        </p>
        <button type="button" className="omni-btn-secondary mt-4 h-9 px-4 text-xs" disabled={busy} onClick={() => void cancel()}>
          {busy ? 'Contacting Stripe…' : 'Cancel Stripe subscription at period end'}
        </button>
        {message && <p role="status" className="mt-3 text-xs text-[var(--omni-text-muted)]">{message}</p>}
      </div>
    </section>
  )
}
