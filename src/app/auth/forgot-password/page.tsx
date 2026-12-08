import Link from 'next/link'
import RequestPasswordResetForm from '@/components/request-password-reset-form'
import { isEmailDeliveryConfigured } from '@/lib/email'
import { OmniBrand } from '@/components/omni-logo'
import { ArrowLeft } from 'lucide-react'

export const dynamic = 'force-dynamic'

export default function ForgotPasswordPage() {
  const configured = Boolean(process.env.DATABASE_URL && (process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET) && process.env.AUTH_TRUST_HOST === 'true' && isEmailDeliveryConfigured())
  return (
    <main
      data-motion-id="MOTION-000202"
      className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-[var(--ds-bg)] px-5 py-12 text-[var(--ds-text)]"
    >
      <div className="relative z-10 w-full max-w-md">
        <div
          className="omni-card-stagger mb-6 flex items-center justify-between"
          style={{ animationDelay: '0ms' }}
        >
          <OmniBrand href="/" />
          <Link
            href="/auth/signin"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--omni-text-muted)] transition-colors hover:text-[var(--omni-text)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Sign in
          </Link>
        </div>
        <div className="omni-card-stagger" style={{ animationDelay: '55ms' }}>
          {configured ? (
            <RequestPasswordResetForm />
          ) : (
            <section className="omni-card p-6 sm:p-8">
              <h1 className="text-2xl font-semibold tracking-[-0.03em]">Password recovery unavailable</h1>
              <p className="mt-3 text-sm leading-6 text-[var(--omni-text-muted)]">
                The database, authentication, and email delivery settings are required.
              </p>
            </section>
          )}
        </div>
      </div>
    </main>
  )
}
