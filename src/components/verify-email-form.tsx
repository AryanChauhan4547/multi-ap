'use client'

import Link from 'next/link'
import { useState } from 'react'

export default function VerifyEmailForm({ email, token }: { email: string; token: string }) {
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const [errorCount, setErrorCount] = useState(0)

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
      setErrorCount((c) => c + 1)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section
      data-motion-id="MOTION-000207"
      className="omni-card w-full max-w-md p-6 sm:p-8"
    >
      <h1 className="text-2xl font-semibold text-[var(--omni-text)]">Verify your email</h1>
      <p className="mt-2 text-sm leading-6 text-[var(--omni-text-muted)]">Confirm {email} to activate the account.</p>
      <button
        type="button"
        disabled={busy || Boolean(message) || !token}
        onClick={verify}
        data-state={busy ? 'verifying' : message ? 'verified' : 'idle'}
        className="omni-btn-primary relative mt-6 w-full overflow-hidden transition-transform duration-150 active:scale-[0.985]"
      >
        {busy && (
          <span
            aria-hidden="true"
            className="omni-progress-silk pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/25 to-transparent"
          />
        )}
        <span className="relative z-10 inline-flex items-center gap-2">
          {busy && (
            <span
              className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent"
              aria-hidden="true"
            />
          )}
          <span>{busy ? 'Verifying…' : message ? 'Email verified' : 'Verify email'}</span>
        </span>
      </button>
      {error && (
        <p
          key={`err-${errorCount}`}
          role="alert"
          className="omni-shake-guard mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-[var(--omni-danger)]"
        >
          {error}
        </p>
      )}
      {message && (
        <div role="status" className="omni-tab-enter mt-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-300">
          {message}
          <br />
          <Link href="/auth/signin" className="mt-2 inline-block font-medium underline">Sign in</Link>
        </div>
      )}
    </section>
  )
}
