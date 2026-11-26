import { Suspense } from 'react'
import { UsageDashboard } from '@/components/UsageDashboard'

function UsagePageContent() {
  return <UsageDashboard />
}

export default function UsagePage() {
  return (
    <Suspense fallback={<div className="space-y-6 animate-pulse">
      <div className="grid gap-4 sm:grid-cols-4">
        {[1, 2, 3, 4].map(i => (
          <div key={i} className="rounded-xl border border-[var(--border)] bg-[var(--sidebar)] p-5">
            <div className="h-4 w-3/4 bg-[var(--border)] rounded animate-pulse" />
            <div className="mt-4 h-8 w-1/2 bg-[var(--border)] rounded animate-pulse" />
          </div>
        ))}
      </div>
    </div>}>
      <UsagePageContent />
    </Suspense>
  )
}