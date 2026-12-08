'use client'

import { FormEvent, useState } from 'react'

export default function RequestPasswordResetForm() {
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const [errorCount, setErrorCount] = useState(0)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const response = await fetch('/api/auth/request-password-reset', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Request could not be processed.')
      setMessage(result.message)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Request could not be processed.')
      setErrorCount((c) => c + 1)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section
      data-motion-id="MOTION-000203"
      className="omni-card w-full p-6 shadow-[var(--omni-shadow-lg)] sm:p-8"
    >
      <h1 className="text-2xl font-semibold tracking-[-0.03em] text-[var(--omni-text)]">
        Reset your password
      </h1>
      <p className="mt-1.5 text-sm leading-6 text-[var(--omni-text-muted)]">
        Enter your account email. If it can be reset, we will send a one-time recovery link.
      </p>
      <form onSubmit={submit} className="mt-6 space-y-4">
        <label className="omni-focus-sweep block rounded-xl text-xs font-medium text-[var(--omni-text-muted)]">
          Email address
          <input
            className="omni-input mt-1.5"
            type="email"
            autoComplete="email"
            placeholder="you@company.com"
            required
            maxLength={254}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </label>
        {error && (
          <p
            key={`err-${errorCount}`}
            role="alert"
            className="omni-shake-guard rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-600 dark:text-rose-300"
          >
            {error}
          </p>
        )}
        {message && (
          <p
            role="status"
            className="omni-tab-enter rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs leading-5 text-emerald-700 dark:text-emerald-300"
          >
            {message}
          </p>
        )}
        <button
          type="submit"
          disabled={busy}
          data-state={busy ? 'submitting' : message ? 'sent' : 'idle'}
          className="omni-btn-primary relative w-full overflow-hidden transition-transform duration-150 active:scale-[0.985]"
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
            <span>{busy ? 'Sending…' : message ? 'Send another link' : 'Send reset link'}</span>
          </span>
        </button>
      </form>
    </section>
  )
}
