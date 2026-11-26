import { redirect } from 'next/navigation'
import Link from 'next/link'
import WorkspaceShell from '@/components/workspace-shell'
import { hasFeatureEntitlement, hasPlatformAccess, isOwnerAccount } from '@/lib/access-control'
import { getCurrentUser } from '@/lib/current-user'
import { getPrisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'

export default async function WorkspacePage() {
  const user = await getCurrentUser()
  if (!user) redirect('/auth/signin?callbackUrl=/workspace')
  const generationEnabled = hasPlatformAccess(user)

  const conversations = await getPrisma().conversation.findMany({
    where: { userId: user.id, archived: false, deletedAt: null },
    orderBy: [{ pinned: 'desc' }, { updatedAt: 'desc' }],
    take: 8,
    select: { id: true, title: true, updatedAt: true },
  })

  return (
    <>
    {!generationEnabled && <section role="status" className="border-b border-[var(--border)] bg-[var(--sidebar)] px-6 py-4 text-sm text-[var(--foreground)]">Your workspace is ready. AI generation requires an active trial or plan and configured models. <Link className="font-semibold text-[var(--primary)] underline" href="/billing">View access options</Link></section>}
    <WorkspaceShell
      viewer={{
        name: user.name,
        email: user.email,
        role: user.role,
        isOwner: isOwnerAccount(user),
        canCompare: generationEnabled && (isOwnerAccount(user) || hasFeatureEntitlement(user.subscriptions[0]?.plan.featureEntitlements, 'compare')),
      }}
      conversations={conversations}
    />
    </>
  )
}
