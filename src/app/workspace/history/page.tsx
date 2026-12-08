import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/lib/current-user'
import { getPrisma } from '@/lib/prisma'
import { HistoryWorkspace } from '@/components/history-workspace'

export const dynamic = 'force-dynamic'

export default async function HistoryPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/auth/signin?callbackUrl=/workspace/history')

  const conversations = await getPrisma().conversation.findMany({
    where: { userId: user.id, archived: false, deletedAt: null },
    orderBy: [{ pinned: 'desc' }, { updatedAt: 'desc' }],
    take: 50,
    select: { id: true, title: true, pinned: true, archived: true, updatedAt: true },
  })

  return (
    <HistoryWorkspace
      initialConversations={conversations.map((c) => ({
        id: c.id,
        title: c.title,
        pinned: c.pinned,
        archived: c.archived,
        updatedAt: c.updatedAt.toISOString(),
      }))}
    />
  )
}
