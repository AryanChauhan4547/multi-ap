import { AuthError, CredentialsSignin } from 'next-auth'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { signIn } from '@/lib/auth'
import { PasskeySignInButton } from '@/components/PasskeySignInButton'
import { MaskedTextReveal } from '@/components/motion/typography/MaskedTextReveal'
import { TextOutlineDraw } from '@/components/motion/typography/TextOutlineDraw'

export default function SignInForm({ configured, googleEnabled, destination, failed, limited }: {
  configured: boolean
  googleEnabled: boolean
  destination: string
  failed: boolean
  limited: boolean
}) {
  async function submit(data: FormData) {
    'use server'
    let signedIn = false
    try {
      await signIn('credentials', {
        email: data.get('email'),
        password: data.get('password'),
        redirect: false,
      })
      signedIn = true
    } catch (error) {
      if (!(error instanceof AuthError)) throw error
      redirect('/auth/signin?' + new URLSearchParams({ error: error instanceof CredentialsSignin && error.code === 'login_rate_limited' ? 'limited' : 'signin', callbackUrl: destination }))
    }
    if (signedIn) redirect(destination)
  }

  async function signInWithGoogle() {
    'use server'
    await signIn('google', { redirectTo: destination })
  }

  return (
    <section className="omni-card w-full p-6 shadow-[var(--omni-shadow-lg)] sm:p-8">
      <TextOutlineDraw text="OMNIAI" fontSize={18} align="left" className="mb-2 opacity-80" />
      <MaskedTextReveal
        as="h1"
        lines={['Welcome back']}
        className="text-2xl font-semibold tracking-[-0.03em] text-[var(--omni-text)]"
      />
      <p className="mt-1.5 text-sm leading-6 text-[var(--omni-text-muted)]">
        Sign in to access your OmniAI Studio workspace.
      </p>

      {!configured && (
        <p role="status" className="mt-5 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3.5 text-xs leading-5 text-amber-900 dark:text-amber-200">
          Authentication is not configured yet. Add the database URL and Auth.js secret before enabling sign-in.
        </p>
      )}

      {googleEnabled && (
        <form action={signInWithGoogle}>
          <button type="submit" disabled={!configured} className="omni-btn-secondary mt-6 w-full">
            Continue with Google
          </button>
        </form>
      )}

      <div className="my-6 flex items-center gap-3 text-[11px] font-medium uppercase tracking-wider text-[var(--omni-text-subtle)]">
        <span className="h-px flex-1 bg-[var(--omni-border)]" />
        <span>Email or username</span>
        <span className="h-px flex-1 bg-[var(--omni-border)]" />
      </div>

      <form action={submit} className="space-y-4">
        <label
          data-motion-id="MOTION-000173"
          style={{ animationDelay: '40ms' }}
          className="omni-card-stagger block text-xs font-medium text-[var(--omni-text-muted)]"
        >
          Email or username
          <input
            className="omni-input mt-1.5 transition-[border-color,box-shadow] duration-200"
            type="text"
            autoComplete="username"
            placeholder="you@company.com or username"
            required
            maxLength={254}
            name="email"
          />
        </label>

        <label
          data-motion-id="MOTION-000173"
          style={{ animationDelay: '105ms' }}
          className="omni-card-stagger block text-xs font-medium text-[var(--omni-text-muted)]"
        >
          <span className="flex items-center justify-between">
            <span>Password</span>
            <Link
              href="/auth/forgot-password"
              className="font-medium text-[var(--omni-accent)] hover:underline"
            >
              Forgot password?
            </Link>
          </span>
          <input
            className="omni-input mt-1.5 transition-[border-color,box-shadow] duration-200"
            type="password"
            autoComplete="current-password"
            placeholder="••••••••••••"
            required
            maxLength={128}
            name="password"
          />
        </label>

        {limited && (
          <p
            role="alert"
            data-motion-id="MOTION-000174"
            className="omni-shake-guard rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-600 dark:text-rose-300"
          >
            Too many sign-in attempts. Please wait up to 10 minutes before trying again.
          </p>
        )}
        {failed && !limited && (
          <p
            role="alert"
            data-motion-id="MOTION-000174"
            className="omni-shake-guard rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-600 dark:text-rose-300"
          >
            Sign-in failed. Check your email and password, or use Forgot password to recover your account.
          </p>
        )}

        <button
          type="submit"
          disabled={!configured}
          data-motion-id="MOTION-000175"
          className="omni-btn-primary w-full transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 active:scale-[0.98] disabled:hover:translate-y-0 motion-reduce:transform-none"
        >
          Sign in
        </button>
      </form>

      <PasskeySignInButton destination={destination} disabled={!configured} />

      <div className="mt-6 border-t border-[var(--omni-border)] pt-5 text-center">
        <p className="text-xs text-[var(--omni-text-muted)]">
          Need an account?{' '}
          <Link href="/auth/register" className="font-semibold text-[var(--omni-accent)] hover:underline">
            Create one
          </Link>
        </p>
        <p className="mt-3 text-[11px] leading-5 text-[var(--omni-text-subtle)]">
          New accounts require email verification or configured OAuth. The verified configured owner address receives admin access; other signups remain regular accounts.
        </p>
      </div>
    </section>
  )
}
