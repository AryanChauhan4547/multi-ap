'use client'

import Link from 'next/link'
import { FormEvent, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { useMotion } from '@/providers/MotionProvider'

export default function RegisterForm() {
  const { effectiveQuality } = useMotion()
  const isStatic = effectiveQuality === 'static'

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [errorShakeKey, setErrorShakeKey] = useState(0)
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
      setErrorShakeKey((k) => k + 1)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="omni-card w-full p-6 shadow-[var(--omni-shadow-lg)] sm:p-8">
      <h1 className="text-2xl font-semibold tracking-[-0.03em] text-[var(--omni-text)]">
        Create your account
      </h1>
      <p className="mt-1.5 text-sm leading-6 text-[var(--omni-text-muted)]">
        Verify your email before signing in. New accounts receive the trial and model entitlements configured by the owner.
      </p>

      <form onSubmit={submit} className="mt-6 space-y-4">
        <label
          data-motion-id="MOTION-000173"
          style={!isStatic ? { animationDelay: '35ms' } : undefined}
          className={`block text-xs font-medium text-[var(--omni-text-muted)] ${!isStatic ? 'omni-card-stagger' : ''}`}
        >
          Full name
          <input
            className="omni-input mt-1.5 transition-[border-color,box-shadow] duration-200"
            autoComplete="name"
            placeholder="Alex Rivera"
            required
            maxLength={80}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>

        <label
          data-motion-id="MOTION-000173"
          style={!isStatic ? { animationDelay: '90ms' } : undefined}
          className={`block text-xs font-medium text-[var(--omni-text-muted)] ${!isStatic ? 'omni-card-stagger' : ''}`}
        >
          Email address
          <input
            className="omni-input mt-1.5 transition-[border-color,box-shadow] duration-200"
            type="email"
            autoComplete="email"
            placeholder="you@company.com"
            required
            maxLength={254}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </label>

        <label
          data-motion-id="MOTION-000173"
          style={!isStatic ? { animationDelay: '145ms' } : undefined}
          className={`block text-xs font-medium text-[var(--omni-text-muted)] ${!isStatic ? 'omni-card-stagger' : ''}`}
        >
          Password
          <input
            className="omni-input mt-1.5 transition-[border-color,box-shadow] duration-200"
            type="password"
            autoComplete="new-password"
            placeholder="At least 12 characters"
            required
            minLength={12}
            maxLength={72}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <span className="mt-1.5 block text-[11px] font-normal text-[var(--omni-text-subtle)]">
            Minimum 12 characters; maximum 72 UTF-8 bytes.
          </span>
        </label>

        {error && (
          <p
            key={errorShakeKey}
            role="alert"
            data-motion-id="MOTION-000174"
            className={`rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-600 dark:text-rose-300 ${
              !isStatic ? 'omni-shake-guard' : ''
            }`}
          >
            {error}
          </p>
        )}
        {message && (
          <p
            role="status"
            className={`rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs leading-5 text-emerald-700 dark:text-emerald-300 ${
              !isStatic ? 'omni-tab-enter' : ''
            }`}
          >
            {message}
          </p>
        )}

        <button
          type="submit"
          disabled={busy}
          data-motion-id="MOTION-000175"
          className="omni-btn-primary relative w-full overflow-hidden transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 active:scale-[0.98] disabled:hover:translate-y-0 motion-reduce:transform-none"
        >
          {busy && !isStatic && (
            <span
              aria-hidden="true"
              className="omni-progress-silk pointer-events-none absolute inset-x-0 bottom-0 h-[2px] w-2/5 bg-white/70"
            />
          )}
          <span className="inline-flex items-center justify-center gap-2">
            {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
            <span>{busy ? 'Creating account…' : 'Create account'}</span>
          </span>
        </button>
      </form>

      <p className="mt-6 border-t border-[var(--omni-border)] pt-5 text-center text-xs text-[var(--omni-text-muted)]">
        Already registered?{' '}
        <Link href="/auth/signin" className="font-semibold text-[var(--omni-accent)] hover:underline">
          Sign in
        </Link>
      </p>
    </section>
  )
}
