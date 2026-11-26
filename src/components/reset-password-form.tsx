import Link from 'next/link'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { POST as completeReset } from '@/app/api/auth/reset-password/route'

export default function ResetPasswordForm({ email, token, error }: { email: string; token: string; error?: string }) {
  async function submit(form: FormData) {
    'use server'
    const password = form.get('password')
    let failure = 'The passwords do not match.'
    if (password === form.get('confirmation')) {
      const incoming = new Headers(await headers())
      incoming.delete('content-length')
      incoming.set('content-type', 'application/json')
      const response = await completeReset(new Request('http://localhost/api/auth/reset-password', {
        method: 'POST', headers: incoming, body: JSON.stringify({ email, token, password }),
      }))
      if (response.ok) redirect('/auth/signin?reset=complete')
      failure = (await response.json()).error || 'Password reset failed.'
    }
    redirect('/auth/reset-password?' + new URLSearchParams({ email, token, error: failure }))
  }

  return (
    <section className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--sidebar)] p-6 shadow-sm sm:p-8">
      <h1 className="text-2xl font-semibold">Choose a new password</h1>
      {!email || !token ? (
        <p role="alert" className="mt-4 text-sm text-[var(--error)]">This link is incomplete. Open the full link in your latest reset message or <Link href="/auth/forgot-password" className="font-medium underline">request a new link</Link>.</p>
      ) : (
        <>
          <p className="mt-2 text-sm leading-6 text-[var(--text-secondary)]">The link is single-use and expires after 30 minutes.</p>
          <form action={submit} className="mt-6 space-y-4">
            <label className="block text-sm font-medium">New password
              <input className="input mt-1.5" type="password" autoComplete="new-password" required minLength={12} maxLength={72} name="password" />
            </label>
            <label className="block text-sm font-medium">Confirm new password
              <input className="input mt-1.5" type="password" autoComplete="new-password" required minLength={12} maxLength={72} name="confirmation" />
            </label>
            <p className="text-xs text-[var(--text-secondary)]">At least 12 characters; at most 72 UTF-8 bytes.</p>
            {error && <p role="alert" className="text-sm text-[var(--error)]">{error}</p>}
            <button type="submit" className="btn-primary w-full">Update password</button>
          </form>
        </>
      )}
    </section>
  )
}
