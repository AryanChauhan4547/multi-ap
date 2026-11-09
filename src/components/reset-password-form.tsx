'use client'

import Link from 'next/link'
import { FormEvent, useState } from 'react'

export default function ResetPasswordForm({ email, token }: { email: string; token: string }) {
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setMessage('')
    if (password !== confirmation) {
      setError('The passwords do not match.')
      return
    }
    setBusy(true)
    try {
      const response = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, token, password }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Password reset failed.')
      setMessage(result.message)
      setPassword('')
      setConfirmation('')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Password reset failed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--sidebar)] p-6 shadow-sm sm:p-8">
      <h1 className="text-2xl font-semibold">Choose a new password</h1>
      {!email || !token ? (
        <p role="alert" className="mt-4 text-sm text-[var(--error)]">This reset link is incomplete. Request a new one.</p>
      ) : (
        <>
          <p className="mt-2 text-sm leading-6 text-[var(--text-secondary)]">The link is single-use and expires after 30 minutes.</p>
          <form onSubmit={submit} className="mt-6 space-y-4">
            <label className="block text-sm font-medium">New password
              <input className="input mt-1.5" type="password" autoComplete="new-password" required minLength={12} maxLength={72} value={password} onChange={(event) => setPassword(event.target.value)} />
            </label>
            <label className="block text-sm font-medium">Confirm new password
              <input className="input mt-1.5" type="password" autoComplete="new-password" required minLength={12} maxLength={72} value={confirmation} onChange={(event) => setConfirmation(event.target.value)} />
            </label>
            <p className="text-xs text-[var(--text-secondary)]">At least 12 characters; at most 72 UTF-8 bytes.</p>
            {error && <p role="alert" className="text-sm text-[var(--error)]">{error}</p>}
            {message && <p role="status" className="rounded-lg border border-[var(--success)]/30 p-3 text-sm">{message} <Link href="/auth/signin" className="font-medium underline">Sign in</Link></p>}
            <button type="submit" disabled={busy || Boolean(message)} className="btn-primary w-full">{busy ? 'Updating...' : 'Update password'}</button>
          </form>
        </>
      )}
    </section>
  )
}
