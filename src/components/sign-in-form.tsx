'use client'

import { FormEvent, useState } from 'react'
import { signIn } from 'next-auth/react'
import Link from 'next/link'

export default function SignInForm({
  configured,
  googleEnabled,
}: {
  configured: boolean
  googleEnabled: boolean
}) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setMessage('')
    setBusy(true)
    const result = await signIn('credentials', {
      email,
      password,
      redirect: false,
      redirectTo: '/workspace',
    })
    setBusy(false)
    if (result?.error) {
      setMessage('Sign-in failed. Check your details and email verification, then try again.')
      return
    }
    window.location.assign(result?.url ?? '/workspace')
  }

  async function signInWithGoogle() {
    setBusy(true)
    await signIn('google', { redirectTo: '/workspace' })
  }

  return (
    <section className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--sidebar)] p-6 shadow-sm sm:p-8">
      <h1 className="text-2xl font-semibold tracking-[-0.03em]">Sign in to OmniAI Studio</h1>
      <p className="mt-2 text-sm leading-6 text-[var(--text-secondary)]">Use an existing account to open your workspace.</p>
      {!configured && (
        <p role="status" className="mt-5 rounded-lg border border-[var(--warning)]/40 bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950/30 dark:text-amber-100">
          Authentication is not configured yet. Add the database URL and Auth.js secret before enabling sign-in.
        </p>
      )}
      {googleEnabled && (
        <button type="button" onClick={signInWithGoogle} disabled={!configured || busy} className="btn-outline mt-6 w-full">
          Continue with Google
        </button>
      )}
      <div className="my-6 flex items-center gap-3 text-xs text-[var(--text-secondary)]"><span className="h-px flex-1 bg-[var(--border)]" /><span>Email and password</span><span className="h-px flex-1 bg-[var(--border)]" /></div>
      <form onSubmit={submit} className="space-y-4">
        <label className="block text-sm font-medium">Email
          <input className="input mt-1.5" type="email" autoComplete="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} />
        </label>
        <label className="block text-sm font-medium">Password
          <input className="input mt-1.5" type="password" autoComplete="current-password" required maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} />
        </label>
        {message && <p role="alert" className="text-sm text-[var(--error)]">{message}</p>}
        <button type="submit" disabled={!configured || busy} className="btn-primary w-full">
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
      <p className="mt-3 text-sm text-[var(--text-secondary)]"><Link href="/auth/forgot-password" className="font-medium text-[var(--primary)]">Forgot password?</Link></p>
      <p className="mt-5 text-sm text-[var(--text-secondary)]">Need an account? <Link href="/auth/register" className="font-medium text-[var(--primary)]">Create one</Link></p>
      <p className="mt-3 text-xs leading-5 text-[var(--text-secondary)]">
        New accounts require an enabled email verification flow or a configured OAuth provider. Public registration cannot assign administrative roles.
      </p>
    </section>
  )
}
