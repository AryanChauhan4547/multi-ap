'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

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
    <section className="mt-8 rounded-2xl border border-[var(--border)] bg-[var(--sidebar)] p-6">
      <h2 className="font-semibold">Stripe subscription</h2>
      <p className="mt-2 text-sm leading-6 text-[var(--text-secondary)]">Schedule cancellation at the end of your current period. Stripe controls the effective date. The current paid period is not refunded by account deletion.</p>
      <button type="button" className="btn-outline mt-4" disabled={busy} onClick={() => void cancel()}>{busy ? 'Contacting Stripe…' : 'Cancel Stripe subscription at period end'}</button>
      {message && <p role="status" className="mt-3 text-sm text-[var(--text-secondary)]">{message}</p>}
    </section>
  )
}
