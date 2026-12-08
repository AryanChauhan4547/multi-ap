import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/lib/current-user'
import { getPrisma } from '@/lib/prisma'
import { AgentsWorkspace } from '@/components/agents-workspace'

export const dynamic = 'force-dynamic'

export default async function AgentsPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/auth/signin')

  const db = getPrisma()
  const [customExperts, defaultExperts] = await Promise.all([
    db.expert.findMany({
      where: { userId: user.id },
      orderBy: [{ updatedAt: 'desc' }],
      select: {
        id: true,
        name: true,
        description: true,
        systemPrompt: true,
        category: true,
        isDefault: true,
        _count: { select: { usages: true } },
      },
    }),
    db.expert.findMany({
      where: { isDefault: true },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        name: true,
        description: true,
        systemPrompt: true,
        category: true,
        isDefault: true,
        _count: { select: { usages: true } },
      },
    }),
  ])

  return (
    <AgentsWorkspace
      initialCustomAgents={customExperts.map((e) => ({
        id: e.id,
        name: e.name,
        description: e.description,
        systemPrompt: e.systemPrompt,
        category: e.category,
        isDefault: e.isDefault,
        usageCount: e._count.usages,
      }))}
      defaultAgents={defaultExperts.map((e) => ({
        id: e.id,
        name: e.name,
        description: e.description,
        systemPrompt: e.systemPrompt,
        category: e.category,
        isDefault: e.isDefault,
        usageCount: e._count.usages,
      }))}
    />
  )
}
