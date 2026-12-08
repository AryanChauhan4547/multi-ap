import { redirect } from 'next/navigation'
import Link from 'next/link'
import WorkspaceShell from '@/components/workspace-shell'
import { hasPlatformAccess, isOwnerAccount } from '@/lib/access-control'
import { canEnterAdminPanel } from '@/lib/admin-permissions'
import { getCurrentUser } from '@/lib/current-user'
import { getPrisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'

export default async function WorkspacePage() {
  const user = await getCurrentUser()
  if (!user) redirect('/auth/signin?callbackUrl=/workspace')
  const generationEnabled = hasPlatformAccess(user)
  const prisma = getPrisma()

  const [rawConversations, rawProjects] = await Promise.all([
    prisma.conversation.findMany({
      where: { userId: user.id, archived: false, deletedAt: null },
      orderBy: [{ pinned: 'desc' }, { updatedAt: 'desc' }],
      take: 6,
      select: {
        id: true,
        title: true,
        updatedAt: true,
        messages: {
          where: { role: 'ASSISTANT', modelId: { not: null } },
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: {
            model: {
              select: { displayName: true },
            },
          },
        },
      },
    }),
    prisma.project
      .findMany({
        where: { userId: user.id },
        orderBy: { updatedAt: 'desc' },
        take: 4,
        select: {
          id: true,
          name: true,
          description: true,
          updatedAt: true,
          _count: { select: { conversations: true } },
        },
      })
      .catch(() => []),
  ])

  const conversations = rawConversations.map((c) => ({
    id: c.id,
    title: c.title,
    updatedAt: c.updatedAt,
    modelName: c.messages[0]?.model?.displayName ?? null,
  }))

  const projects = rawProjects.map((p) => ({
    id: p.id,
    name: p.name,
    description: p.description,
    updatedAt: p.updatedAt,
    conversationCount: p._count.conversations,
  }))

  const activePlanKey = user.subscriptions[0]?.plan?.key ?? null
  const activePlanName = activePlanKey ? activePlanKey.charAt(0).toUpperCase() + activePlanKey.slice(1) : null
  const owner = isOwnerAccount(user)

  return (
    <>
      {!generationEnabled && (
        <section
          role="status"
          className="border-b border-[var(--ds-line)] bg-[var(--ds-panel)] px-6 py-3 text-xs text-[var(--ds-text-2)]"
        >
          Your workspace is ready. AI generation requires an active trial or plan and configured models.{' '}
          <Link className="font-medium text-[var(--ds-text)] underline underline-offset-2" href="/billing">
            View access options
          </Link>
        </section>
      )}
      <WorkspaceShell
        viewer={{
          name: user.name,
          email: user.email,
          role: user.role,
          isOwner: owner,
          canAccessAdmin: canEnterAdminPanel(user),
          generationEnabled,
          planName: activePlanName,
        }}
        conversations={conversations}
        projects={projects}
      />
    </>
  )
}
