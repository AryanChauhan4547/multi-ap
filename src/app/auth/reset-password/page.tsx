import Link from 'next/link'
import type { Metadata } from 'next'
import ResetPasswordForm from '@/components/reset-password-form'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: 'no-referrer' }

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const params = await searchParams
  const email = typeof params.email === 'string' ? params.email : ''
  const token = typeof params.token === 'string' ? params.token : ''
  return (
    <main className="flex min-h-screen items-center justify-center bg-[var(--background)] px-5 py-12 text-[var(--foreground)]">
      <div className="w-full max-w-md">
        <Link href="/auth/signin" className="mb-6 inline-flex text-sm font-medium text-[var(--primary)]">← Sign in</Link>
        <ResetPasswordForm email={email} token={token} />
      </div>
    </main>
  )
}
