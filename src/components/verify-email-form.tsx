'use client'

import Link from 'next/link'
import { useState } from 'react'

export default function VerifyEmailForm({ email, token }: { email: string; token: string }) {
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function verify() {
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/auth/verify-email', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, token }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Verification failed.')
      setMessage(result.message)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Verification failed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--sidebar)] p-6 shadow-sm sm:p-8">
      <h1 className="text-2xl font-semibold">Verify your email</h1>
      <p className="mt-2 text-sm leading-6 text-[var(--text-secondary)]">Confirm {email} to activate the account.</p>
      <button type="button" disabled={busy || Boolean(message) || !token} onClick={verify} className="btn-primary mt-6 w-full">
        {busy ? 'Verifying…' : 'Verify email'}
      </button>
      {error && <p role="alert" className="mt-4 text-sm text-[var(--error)]">{error}</p>}
      {message && <div role="status" className="mt-4 rounded-lg border border-[var(--success)]/30 bg-emerald-50 p-3 text-sm text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-100">{message}<br /><Link href="/auth/signin" className="mt-2 inline-block font-medium underline">Sign in</Link></div>}
    </section>
  )
}
