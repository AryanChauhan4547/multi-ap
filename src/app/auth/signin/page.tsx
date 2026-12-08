import Link from 'next/link'
import SignInForm from '@/components/sign-in-form'
import { OmniBrand } from '@/components/omni-logo'
import { ArrowLeft } from 'lucide-react'

export const dynamic = 'force-dynamic'

export default async function SignInPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const params = await searchParams
  const destination = typeof params.callbackUrl === 'string' && /^\/(?:workspace|admin)(?:\/[a-zA-Z0-9_-]+)*$/.test(params.callbackUrl)
    ? params.callbackUrl : '/workspace'
  const configured = Boolean(process.env.DATABASE_URL && (process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET) && process.env.AUTH_TRUST_HOST === 'true')
  const googleEnabled = Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET)

  return (
    <main className="omni-shell relative flex min-h-screen flex-col items-center justify-center overflow-hidden px-5 py-12">
      <div className="relative z-10 w-full max-w-md">
        <div className="mb-6 flex items-center justify-between">
          <OmniBrand href="/" />
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--omni-text-muted)] transition-colors hover:text-[var(--omni-text)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Home
          </Link>
        </div>
        {params.reset === 'complete' && (
          <p role="status" className="mb-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs font-medium text-emerald-700 dark:text-emerald-300">
            Password updated. Sign in with your new password.
          </p>
        )}
        <SignInForm limited={params.error === 'limited'} failed={Boolean(params.error)} destination={destination} configured={configured} googleEnabled={googleEnabled} />
      </div>
    </main>
  )
}
