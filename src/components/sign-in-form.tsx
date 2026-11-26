import { AuthError, CredentialsSignin } from 'next-auth'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { signIn } from '@/lib/auth'

export default function SignInForm({ configured, googleEnabled, destination, failed, limited }: {
  configured: boolean
  googleEnabled: boolean
  destination: string
  failed: boolean
  limited: boolean
}) {
  async function submit(data: FormData) {
    'use server'
    try {
      await signIn('credentials', {
        email: data.get('email'),
        password: data.get('password'),
        redirectTo: destination,
      })
    } catch (error) {
      if (!(error instanceof AuthError)) throw error
      redirect('/auth/signin?' + new URLSearchParams({ error: error instanceof CredentialsSignin && error.code === 'login_rate_limited' ? 'limited' : 'signin', callbackUrl: destination }))
    }
  }

  async function signInWithGoogle() {
    'use server'
    await signIn('google', { redirectTo: destination })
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
        <form action={signInWithGoogle}><button type="submit" disabled={!configured} className="btn-outline mt-6 w-full">
          Continue with Google
        </button></form>
      )}
      <div className="my-6 flex items-center gap-3 text-xs text-[var(--text-secondary)]"><span className="h-px flex-1 bg-[var(--border)]" /><span>Email and password</span><span className="h-px flex-1 bg-[var(--border)]" /></div>
      <form action={submit} className="space-y-4">
        <label className="block text-sm font-medium">Email
          <input className="input mt-1.5" type="email" autoComplete="email" required maxLength={254} name="email" />
        </label>
        <label className="block text-sm font-medium">Password
          <input className="input mt-1.5" type="password" autoComplete="current-password" required maxLength={128} name="password" />
        </label>
        {limited && <p role="alert" className="mt-4 text-sm text-[var(--error)]">Too many sign-in attempts. Please wait up to 10 minutes before trying again.</p>}
        {failed && !limited && <p role="alert" className="text-sm text-[var(--error)]">Sign-in failed. Check your email and password, or use Forgot password to recover your account.</p>}
        <button type="submit" disabled={!configured} className="btn-primary w-full">
          Sign in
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
