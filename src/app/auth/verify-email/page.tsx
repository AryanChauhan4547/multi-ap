import Link from 'next/link'
import type { Metadata } from 'next'
import VerifyEmailForm from '@/components/verify-email-form'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: 'no-referrer' }

export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<{ email?: string; token?: string }> }) {
  const params = await searchParams
  const email = params.email?.slice(0, 254) ?? ''
  const token = params.token?.slice(0, 128) ?? ''
  return (
    <main
      data-motion-id="MOTION-000206"
      className="flex min-h-screen items-center justify-center bg-[var(--background)] px-5 py-12 text-[var(--foreground)]"
    >
      <div className="w-full max-w-md">
        <Link
          href="/"
          className="omni-card-stagger mb-6 inline-flex text-sm font-medium text-[var(--primary)] transition-opacity hover:opacity-80"
          style={{ animationDelay: '0ms' }}
        >
          ← OmniAI Studio
        </Link>
        <div className="omni-card-stagger" style={{ animationDelay: '55ms' }}>
          <VerifyEmailForm email={email} token={token} />
        </div>
      </div>
    </main>
  )
}
