import Link from 'next/link'
import SignInForm from '@/components/sign-in-form'

export const dynamic = 'force-dynamic'

export default function SignInPage() {
  const configured = Boolean(process.env.DATABASE_URL && (process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET) && process.env.AUTH_TRUST_HOST === 'true')
  const googleEnabled = Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET)

  return (
    <main className="flex min-h-screen items-center justify-center bg-[var(--background)] px-5 py-12 text-[var(--foreground)]">
      <div className="w-full max-w-md">
        <Link href="/" className="mb-6 inline-flex text-sm font-medium text-[var(--primary)]">← OmniAI Studio</Link>
        <SignInForm configured={configured} googleEnabled={googleEnabled} />
      </div>
    </main>
  )
}
