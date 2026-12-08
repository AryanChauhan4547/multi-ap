'use client'

import { useState } from 'react'
import { signOut } from 'next-auth/react'
import { AlertTriangle } from 'lucide-react'

export default function AccountDeletionForm({
  email,
  isOwner,
  hasActiveStripeSubscription,
  hasPendingCheckout,
  token,
}: {
  email: string
  isOwner: boolean
  hasActiveStripeSubscription: boolean
  hasPendingCheckout: boolean
  token: string
}) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  async function requestDeletion() {
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch('/api/auth/request-account-deletion', { method: 'POST', cache: 'no-store' })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error || 'Could not request account deletion.')
      setMessage(body.message)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not request account deletion.')
    } finally {
      setBusy(false)
    }
  }

  async function confirmDeletion() {
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch('/api/auth/confirm-account-deletion', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({ token }),
      })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error || 'Could not delete this account.')
      await signOut({ redirectTo: '/?accountDeleted=1' })
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not delete this account.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section id="danger-zone" data-motion-id="MOTION-000303" className="omni-card omni-section-settle overflow-hidden border-rose-500/25">
      <div className="flex items-center gap-2.5 border-b border-rose-500/20 bg-rose-500/5 px-5 py-4 sm:px-6">
        <AlertTriangle className="h-4 w-4 text-rose-500" />
        <div>
          <h2 className="text-sm font-semibold tracking-tight text-rose-500">Danger zone</h2>
          <p className="text-xs text-[var(--omni-text-muted)]">Permanent, irreversible account removal</p>
        </div>
      </div>

      <div className="p-5 sm:p-6">
        <h3 className="text-sm font-semibold text-[var(--omni-text)]">Delete account</h3>
        <p className="mt-1.5 text-xs leading-5 text-[var(--omni-text-muted)]">
          This permanently removes your profile, sign-in methods, subscriptions, conversations, comparisons, and saved workspace data. Accounting usage rows are retained without your email or profile so provider costs and quota records remain consistent.
        </p>

        {isOwner ? (
          <p className="mt-4 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)]/60 p-3.5 text-xs text-[var(--omni-text-muted)]">
            The configured Super Admin owner account is protected from self-service deletion.
          </p>
        ) : token ? (
          <div className="mt-4 space-y-3">
            <p className="text-xs text-[var(--omni-text)]">
              Confirmation link for <strong>{email}</strong>. This link is single-use and expires after one hour.
            </p>
            <button
              type="button"
              className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-rose-700 disabled:opacity-45"
              disabled={busy || hasActiveStripeSubscription || hasPendingCheckout}
              onClick={() => void confirmDeletion()}
            >
              {busy ? 'Deleting…' : 'Confirm permanent account deletion'}
            </button>
            {hasActiveStripeSubscription && (
              <p className="text-xs text-amber-500">
                Cancel your active Stripe subscription first. Deletion stays disabled until Stripe confirms cancellation.
              </p>
            )}
            {hasPendingCheckout && (
              <p className="text-xs text-amber-500">
                A Stripe checkout is still open for this account. Complete or wait for it to expire before deleting the account.
              </p>
            )}
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            <p className="text-xs text-[var(--omni-text-muted)]">
              We will send a single-use confirmation link to <strong className="text-[var(--omni-text)]">{email}</strong>. You must sign back into this account to confirm.
            </p>
            {hasActiveStripeSubscription && (
              <p className="text-xs text-amber-500">
                Your account has an active Stripe subscription. You must cancel it and wait for Stripe to confirm cancellation before deletion can complete.
              </p>
            )}
            {hasPendingCheckout && (
              <p className="text-xs text-amber-500">
                A Stripe checkout is still open for this account. Complete or wait for it to expire before requesting deletion.
              </p>
            )}
            <button
              type="button"
              className="omni-btn-secondary h-9 border-rose-500/30 px-4 text-xs text-rose-500 hover:bg-rose-500/10"
              disabled={busy || hasActiveStripeSubscription || hasPendingCheckout}
              onClick={() => void requestDeletion()}
            >
              {busy ? 'Sending…' : 'Email me a deletion confirmation link'}
            </button>
          </div>
        )}

        {message && (
          <p role="status" className="mt-4 text-xs font-medium text-[var(--omni-text-muted)]">
            {message}
          </p>
        )}
      </div>
    </section>
  )
}
