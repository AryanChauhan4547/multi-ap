import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/lib/current-user'
import { UsageDashboard } from '@/components/UsageDashboard'

export const dynamic = 'force-dynamic'

function UsagePageContent() {
  return <UsageDashboard />
}

export default async function UsagePage() {
  const user = await getCurrentUser()
  if (!user) redirect('/auth/signin?callbackUrl=/workspace/usage')

  return (
    <Suspense
      fallback={
        <div className="omni-shell min-h-screen px-4 py-8 sm:px-8">
          <div className="mx-auto max-w-6xl space-y-6">
            <div className="grid gap-4 sm:grid-cols-4">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="omni-card p-5">
                  <div className="omni-skeleton h-4 w-24 rounded" />
                  <div className="omni-skeleton mt-4 h-7 w-20 rounded" />
                </div>
              ))}
            </div>
          </div>
        </div>
      }
    >
      <UsagePageContent />
    </Suspense>
  )
}