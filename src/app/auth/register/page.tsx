import Link from 'next/link'
import RegisterForm from '@/components/register-form'
import { isEmailDeliveryConfigured } from '@/lib/email'
import { isLocalEmailEnabled } from '@/lib/local-email'

export const dynamic = 'force-dynamic'

export default function RegisterPage() {
  const configured = Boolean(process.env.DATABASE_URL && (process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET) && process.env.AUTH_TRUST_HOST === 'true' && isEmailDeliveryConfigured())
  return (
    <main className="flex min-h-screen items-center justify-center bg-[var(--background)] px-5 py-12 text-[var(--foreground)]">
      <div className="w-full max-w-md">
        <Link href="/" className="mb-6 inline-flex text-sm font-medium text-[var(--primary)]">← OmniAI Studio</Link>
        {configured ? <RegisterForm /> : <section className="rounded-2xl border border-[var(--border)] bg-[var(--sidebar)] p-6"><h1 className="text-2xl font-semibold">Registration unavailable</h1><p className="mt-3 text-sm leading-6 text-[var(--text-secondary)]">Account creation requires a configured database, authentication secret, trusted host, and verification email delivery.</p></section>}
        {configured && isLocalEmailEnabled() && <p className="mt-4 text-sm">Local development: verification messages appear in the <Link href="/auth/local-inbox" className="text-[var(--primary)] underline">local email inbox</Link>. No email is sent externally.</p>}
      </div>
    </main>
  )
}
