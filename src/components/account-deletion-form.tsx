'use client'

import { useState } from 'react'
import { signOut } from 'next-auth/react'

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
    <section className="mt-8 rounded-2xl border border-rose-300 bg-[var(--sidebar)] p-6 dark:border-rose-900">
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-rose-700 dark:text-rose-300">Danger zone</p>
      <h2 className="mt-2 text-lg font-semibold">Delete account</h2>
      <p className="mt-2 text-sm leading-6 text-[var(--text-secondary)]">This permanently removes your profile, sign-in methods, subscriptions, conversations, comparisons, and saved workspace data. Accounting usage rows are retained without your email or profile so provider costs and quota records remain consistent.</p>
      {isOwner ? (
        <p className="mt-4 rounded-lg border border-[var(--border)] p-3 text-sm">The configured Super Admin owner account is protected from self-service deletion.</p>
      ) : token ? (
        <div className="mt-4">
          <p className="text-sm">Confirmation link for <strong>{email}</strong>. This link is single-use and expires after one hour.</p>
          <button type="button" className="btn-primary mt-4 bg-rose-700 hover:bg-rose-800" disabled={busy || hasActiveStripeSubscription || hasPendingCheckout} onClick={() => void confirmDeletion()}>{busy ? 'Deleting…' : 'Confirm permanent account deletion'}</button>
          {hasActiveStripeSubscription && <p className="mt-3 text-sm text-amber-700 dark:text-amber-300">Cancel your active Stripe subscription first. Deletion stays disabled until Stripe confirms cancellation.</p>}
          {hasPendingCheckout && <p className="mt-3 text-sm text-amber-700 dark:text-amber-300">A Stripe checkout is still open for this account. Complete or wait for it to expire before deleting the account.</p>}
        </div>
      ) : (
        <div className="mt-4">
          <p className="text-sm">We will send a single-use confirmation link to <strong>{email}</strong>. You must sign back into this account to confirm.</p>
          {hasActiveStripeSubscription && <p className="mt-3 text-sm text-amber-700 dark:text-amber-300">Your account has an active Stripe subscription. You must cancel it and wait for Stripe to confirm cancellation before deletion can complete.</p>}
          {hasPendingCheckout && <p className="mt-3 text-sm text-amber-700 dark:text-amber-300">A Stripe checkout is still open for this account. Complete or wait for it to expire before requesting deletion.</p>}
          <button type="button" className="btn-outline mt-4 border-rose-300 text-rose-700 dark:border-rose-900 dark:text-rose-300" disabled={busy || hasActiveStripeSubscription || hasPendingCheckout} onClick={() => void requestDeletion()}>{busy ? 'Sending…' : 'Email me a deletion confirmation link'}</button>
        </div>
      )}
      {message && <p role="status" className="mt-4 text-sm text-[var(--text-secondary)]">{message}</p>}
    </section>
  )
}
