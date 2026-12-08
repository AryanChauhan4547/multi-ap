import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/lib/current-user'
import { AIStudioWorkspace } from '@/components/ai-studio/AIStudioWorkspace'

export const dynamic = 'force-dynamic'

export default async function AIStudioPage() {
  const user = await getCurrentUser()
  if (!user) {
    redirect('/auth/signin?callbackUrl=/workspace/ai-studio')
  }

  return (
    <Suspense fallback={<div className="p-6 text-xs text-[var(--ds-text-2)]">Loading AI Studio…</div>}>
      <AIStudioWorkspace />
    </Suspense>
  )
}
