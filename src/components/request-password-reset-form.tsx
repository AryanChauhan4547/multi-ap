'use client'

import { FormEvent, useState } from 'react'

export default function RequestPasswordResetForm() {
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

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
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--sidebar)] p-6 shadow-sm sm:p-8">
      <h1 className="text-2xl font-semibold">Reset your password</h1>
      <p className="mt-2 text-sm leading-6 text-[var(--text-secondary)]">Enter your account email. If it can be reset, we will send a one-time link.</p>
      <form onSubmit={submit} className="mt-6 space-y-4">
        <label className="block text-sm font-medium">Email
          <input className="input mt-1.5" type="email" autoComplete="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} />
        </label>
        {error && <p role="alert" className="text-sm text-[var(--error)]">{error}</p>}
        {message && <p role="status" className="rounded-lg border border-[var(--success)]/30 p-3 text-sm">{message}</p>}
        <button type="submit" disabled={busy} className="btn-primary w-full">{busy ? 'Sending...' : 'Send reset link'}</button>
      </form>
    </section>
  )
}
