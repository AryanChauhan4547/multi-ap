import Link from 'next/link'
import SignInForm from '@/components/sign-in-form'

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
    <main className="flex min-h-screen items-center justify-center bg-[var(--background)] px-5 py-12 text-[var(--foreground)]">
      <div className="w-full max-w-md">
        <Link href="/" className="mb-6 inline-flex text-sm font-medium text-[var(--primary)]">← OmniAI Studio</Link>
        {params.reset === 'complete' && <p role="status" className="mb-4">Password updated. Sign in with your new password.</p>}
        <SignInForm limited={params.error === 'limited'} failed={Boolean(params.error)} destination={destination} configured={configured} googleEnabled={googleEnabled} />
      </div>
    </main>
  )
}
