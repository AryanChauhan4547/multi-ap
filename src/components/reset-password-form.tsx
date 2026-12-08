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
    <section
      data-motion-id="MOTION-000205"
      className="omni-card w-full max-w-md p-6 sm:p-8"
    >
      <h1 className="text-2xl font-semibold text-[var(--omni-text)]">Choose a new password</h1>
      {!email || !token ? (
        <p role="alert" className="omni-shake-guard mt-4 text-sm text-[var(--omni-danger)]">This link is incomplete. Open the full link in your latest reset message or <Link href="/auth/forgot-password" className="font-medium underline">request a new link</Link>.</p>
      ) : (
        <>
          <p className="mt-2 text-sm leading-6 text-[var(--omni-text-muted)]">The link is single-use and expires after 30 minutes.</p>
          <form action={submit} className="mt-6 space-y-4">
            <label className="omni-focus-sweep block rounded-xl text-sm font-medium text-[var(--omni-text)]">New password
              <input className="omni-input mt-1.5" type="password" autoComplete="new-password" required minLength={12} maxLength={72} name="password" />
            </label>
            <label className="omni-focus-sweep block rounded-xl text-sm font-medium text-[var(--omni-text)]">Confirm new password
              <input className="omni-input mt-1.5" type="password" autoComplete="new-password" required minLength={12} maxLength={72} name="confirmation" />
            </label>
            <p className="text-xs text-[var(--omni-text-muted)]">At least 12 characters; at most 72 UTF-8 bytes.</p>
            {error && (
              <p
                role="alert"
                className="omni-shake-guard rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-[var(--omni-danger)]"
              >
                {error}
              </p>
            )}
            <button
              type="submit"
              className="omni-btn-primary w-full transition-transform duration-150 active:scale-[0.985]"
            >
              Update password
            </button>
          </form>
        </>
      )}
    </section>
  )
}
