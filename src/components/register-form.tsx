'use client'

import Link from 'next/link'
import { FormEvent, useState } from 'react'

export default function RegisterForm() {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const response = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name, email, password }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Registration could not be completed.')
      setMessage(result.message)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Registration could not be completed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--sidebar)] p-6 shadow-sm sm:p-8">
      <h1 className="text-2xl font-semibold tracking-[-0.03em]">Create an account</h1>
      <p className="mt-2 text-sm leading-6 text-[var(--text-secondary)]">Verify your email before signing in. New accounts receive only the trial and model entitlements configured by the owner.</p>
      <form onSubmit={submit} className="mt-6 space-y-4">
        <label className="block text-sm font-medium">Name
          <input className="input mt-1.5" autoComplete="name" required maxLength={80} value={name} onChange={(event) => setName(event.target.value)} />
        </label>
        <label className="block text-sm font-medium">Email
          <input className="input mt-1.5" type="email" autoComplete="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} />
        </label>
        <label className="block text-sm font-medium">Password
          <input className="input mt-1.5" type="password" autoComplete="new-password" required minLength={12} maxLength={72} value={password} onChange={(event) => setPassword(event.target.value)} />
          <span className="mt-1 block text-xs font-normal text-[var(--text-secondary)]">At least 12 characters; at most 72 UTF-8 bytes.</span>
        </label>
        {error && <p role="alert" className="text-sm text-[var(--error)]">{error}</p>}
        {message && <p role="status" className="rounded-lg border border-[var(--success)]/30 bg-emerald-50 p-3 text-sm text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-100">{message}</p>}
        <button type="submit" disabled={busy} className="btn-primary w-full">{busy ? 'Creating account…' : 'Create account'}</button>
      </form>
      <p className="mt-5 text-sm text-[var(--text-secondary)]">Already registered? <Link href="/auth/signin" className="font-medium text-[var(--primary)]">Sign in</Link></p>
    </section>
  )
}
