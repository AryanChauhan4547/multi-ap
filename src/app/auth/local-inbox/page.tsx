import Link from 'next/link'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { isLocalEmailEnabled, readLocalEmails } from '@/lib/local-email'

export const dynamic = 'force-dynamic'
export const metadata = { robots: { index: false, follow: false }, referrer: 'no-referrer' as const }

export default async function LocalInboxPage() {
  if (!isLocalEmailEnabled()) notFound()
  const base = new URL(process.env.NEXTAUTH_URL!)
  const requestHost = (await headers()).get('host') ?? ''
  const isLoopbackHost = (h: string) => h === '127.0.0.1' || h === 'localhost' || h === '[::1]'
  const expectedPort = base.port || (base.protocol === 'https:' ? '443' : '80')
  let hostAllowed = requestHost === base.host
  if (!hostAllowed && isLoopbackHost(base.hostname) && requestHost) {
    try {
      const parsedReq = new URL(`${base.protocol}//${requestHost}`)
      const reqPort = parsedReq.port || (base.protocol === 'https:' ? '443' : '80')
      hostAllowed = isLoopbackHost(parsedReq.hostname) && reqPort === expectedPort
    } catch {
      hostAllowed = false
    }
  }
  if (!hostAllowed) notFound()
  const messages = await readLocalEmails()
  return <main data-motion-id="MOTION-000208" className="min-h-screen bg-[var(--background)] p-6 text-[var(--foreground)]"><div className="mx-auto max-w-2xl space-y-5">
    <Link href="/auth/register" className="omni-card-stagger inline-flex text-[var(--primary)]" style={{ animationDelay: '0ms' }}>← Create an account</Link>
    <h1 className="omni-card-stagger text-2xl font-semibold" style={{ animationDelay: '35ms' }}>Local development inbox</h1>
    <p className="omni-card-stagger text-sm text-[var(--text-secondary)]" style={{ animationDelay: '65ms' }}>Development messages stay on this computer. This inbox is disabled in production. Refresh to see new messages.</p>
    {messages.length === 0 && <p className="omni-card-stagger" style={{ animationDelay: '95ms' }}>No messages yet.</p>}
    {messages.map((message, index) => {
      const candidate = message.text.match(/http:\/\/[^\s]+/)?.[0]
      let link: string | null = null
      try { if (candidate && new URL(candidate).origin === base.origin) link = candidate } catch {}
      return <article key={index} className="omni-card-stagger rounded-xl border border-[var(--border)] p-5 transition-colors hover:border-[var(--primary)]/40" style={{ animationDelay: `${Math.min(index, 10) * 45 + 90}ms` }}><h2 className="font-semibold">{message.subject}</h2><p className="mt-2 text-sm">To: {message.email}</p><p className="mt-3 whitespace-pre-wrap break-words text-sm">{message.text}</p>{link && <a href={link} className="btn-primary mt-4 inline-block transition-transform duration-150 active:scale-[0.98]">Open confirmation link</a>}</article>
    })}
  </div></main>
}
