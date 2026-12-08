'use client'

import Link from 'next/link'
import { useEffect } from 'react'
import { OmniBrand } from '@/components/omni-logo'
import { AlertTriangle, ArrowLeft, RotateCcw } from 'lucide-react'

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error('Application error boundary:', error)
  }, [error])

  return (
    <main className="omni-shell flex min-h-screen flex-col items-center justify-center px-5 py-12">
      <div className="omni-card w-full max-w-md p-7 text-center">
        <div className="mb-6 flex justify-center">
          <OmniBrand href="/" />
        </div>

        <div className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)] text-[var(--omni-danger)]">
          <AlertTriangle className="h-5 w-5" aria-hidden="true" />
        </div>

        <h1 className="text-xl font-semibold tracking-tight text-[var(--omni-text)]">
          Something went wrong
        </h1>
        <p className="mt-2 text-sm leading-6 text-[var(--omni-text-muted)]">
          An unexpected error interrupted this view. You can retry the action or return to your workspace.
        </p>

        {error.digest && (
          <p className="mt-3 rounded-lg border border-[var(--omni-border)] bg-[var(--omni-surface-2)] px-3 py-1.5 font-mono text-[11px] text-[var(--omni-text-subtle)]">
            Reference: {error.digest}
          </p>
        )}

        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={reset}
            className="omni-btn-primary h-9 px-4 text-xs"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Try again
          </button>
          <Link href="/workspace" className="omni-btn-secondary h-9 px-4 text-xs">
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to workspace
          </Link>
        </div>
      </div>
    </main>
  )
}
