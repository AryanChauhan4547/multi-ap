import Link from 'next/link'
import { OmniBrand } from '@/components/omni-logo'
import { ArrowLeft, Compass } from 'lucide-react'

export default function NotFound() {
  return (
    <main className="omni-shell flex min-h-screen flex-col items-center justify-center px-5 py-12">
      <div className="omni-card w-full max-w-md p-7 text-center">
        <div className="mb-6 flex justify-center">
          <OmniBrand href="/" />
        </div>

        <span className="inline-flex items-center rounded-full border border-[var(--omni-border)] bg-[var(--omni-surface-2)] px-2.5 py-0.5 font-mono text-[11px] font-medium text-[var(--omni-text-muted)]">
          404
        </span>

        <h1 className="mt-3 text-xl font-semibold tracking-tight text-[var(--omni-text)]">
          Page not found
        </h1>
        <p className="mt-2 text-sm leading-6 text-[var(--omni-text-muted)]">
          The route you requested does not exist or has been moved.
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          <Link href="/workspace" className="omni-btn-primary h-9 px-4 text-xs">
            <Compass className="h-3.5 w-3.5" aria-hidden="true" />
            Open workspace
          </Link>
          <Link href="/" className="omni-btn-secondary h-9 px-4 text-xs">
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Home
          </Link>
        </div>
      </div>
    </main>
  )
}
