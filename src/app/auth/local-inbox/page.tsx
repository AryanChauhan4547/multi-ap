import Link from 'next/link'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { isLocalEmailEnabled, readLocalEmails } from '@/lib/local-email'

export const dynamic = 'force-dynamic'
export const metadata = { robots: { index: false, follow: false }, referrer: 'no-referrer' as const }

export default async function LocalInboxPage() {
  if (!isLocalEmailEnabled()) notFound()
  const base = new URL(process.env.NEXTAUTH_URL!)
  if ((await headers()).get('host') !== base.host) notFound()
  const messages = await readLocalEmails()
  return <main className="min-h-screen bg-[var(--background)] p-6 text-[var(--foreground)]"><div className="mx-auto max-w-2xl space-y-5">
    <Link href="/auth/register" className="text-[var(--primary)]">← Create an account</Link>
    <h1 className="text-2xl font-semibold">Local development inbox</h1>
    <p className="text-sm text-[var(--text-secondary)]">Development messages stay on this computer. This inbox is disabled in production. Refresh to see new messages.</p>
    {messages.length === 0 && <p>No messages yet.</p>}
    {messages.map((message, index) => {
      const candidate = message.text.match(/http:\/\/[^\s]+/)?.[0]
      let link: string | null = null
      try { if (candidate && new URL(candidate).origin === base.origin) link = candidate } catch {}
      return <article key={index} className="rounded-xl border border-[var(--border)] p-5"><h2 className="font-semibold">{message.subject}</h2><p className="mt-2 text-sm">To: {message.email}</p><p className="mt-3 whitespace-pre-wrap break-words text-sm">{message.text}</p>{link && <a href={link} className="btn-primary mt-4 inline-block">Open confirmation link</a>}</article>
    })}
  </div></main>
}
