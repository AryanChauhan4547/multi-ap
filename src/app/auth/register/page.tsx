import Link from 'next/link'
import RegisterForm from '@/components/register-form'
import { OmniBrand } from '@/components/omni-logo'
import { isEmailDeliveryConfigured } from '@/lib/email'
import { isLocalEmailEnabled } from '@/lib/local-email'
import { ArrowLeft } from 'lucide-react'

export const dynamic = 'force-dynamic'

export default function RegisterPage() {
  const configured = Boolean(process.env.DATABASE_URL && (process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET) && process.env.AUTH_TRUST_HOST === 'true' && isEmailDeliveryConfigured())
  return (
    <main
      data-motion-id="MOTION-000201"
      className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-[var(--ds-bg)] px-5 py-12 text-[var(--ds-text)]"
    >
      <div className="relative z-10 w-full max-w-md">
        <div
          className="omni-card-stagger mb-6 flex items-center justify-between"
          style={{ animationDelay: '0ms' }}
        >
          <OmniBrand href="/" />
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--omni-text-muted)] transition-colors hover:text-[var(--omni-text)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Home
          </Link>
        </div>
        <div className="omni-card-stagger" style={{ animationDelay: '55ms' }}>
          {configured ? (
            <RegisterForm />
          ) : (
            <section className="omni-card p-6 sm:p-8">
              <h1 className="text-2xl font-semibold tracking-[-0.03em]">Registration unavailable</h1>
              <p className="mt-3 text-sm leading-6 text-[var(--omni-text-muted)]">
                Account creation requires a configured database, authentication secret, trusted host, and verification email delivery.
              </p>
            </section>
          )}
        </div>
        {configured && isLocalEmailEnabled() && (
          <p
            className="omni-card-stagger mt-4 text-center text-xs text-[var(--omni-text-muted)]"
            style={{ animationDelay: '110ms' }}
          >
            Local development: verification messages appear in the{' '}
            <Link href="/auth/local-inbox" className="font-medium text-[var(--omni-accent)] underline">
              local email inbox
            </Link>
            .
          </p>
        )}
      </div>
    </main>
  )
}
