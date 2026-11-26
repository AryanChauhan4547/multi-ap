import Link from 'next/link'
import RequestPasswordResetForm from '@/components/request-password-reset-form'
import { isEmailDeliveryConfigured } from '@/lib/email'

export const dynamic = 'force-dynamic'

export default function ForgotPasswordPage() {
  const configured = Boolean(process.env.DATABASE_URL && (process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET) && process.env.AUTH_TRUST_HOST === 'true' && isEmailDeliveryConfigured())
  return (
    <main className="flex min-h-screen items-center justify-center bg-[var(--background)] px-5 py-12 text-[var(--foreground)]">
      <div className="w-full max-w-md">
        <Link href="/auth/signin" className="mb-6 inline-flex text-sm font-medium text-[var(--primary)]">← Sign in</Link>
        {configured ? <RequestPasswordResetForm /> : <section className="rounded-2xl border border-[var(--border)] bg-[var(--sidebar)] p-6"><h1 className="text-2xl font-semibold">Password recovery unavailable</h1><p className="mt-3 text-sm leading-6 text-[var(--text-secondary)]">The database, authentication, and email delivery settings are required.</p></section>}
      </div>
    </main>
  )
}
