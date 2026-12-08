import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/lib/current-user'
import { getPrisma } from '@/lib/prisma'
import { KnowledgeWorkspace } from '@/components/knowledge-workspace'

export const dynamic = 'force-dynamic'

export default async function KnowledgePage() {
  const user = await getCurrentUser()
  if (!user) redirect('/auth/signin')

  const bases = await getPrisma().knowledgeBase.findMany({
    where: { userId: user.id },
    orderBy: [{ updatedAt: 'desc' }],
    select: {
      id: true,
      name: true,
      description: true,
      embeddingModel: true,
      chunkSize: true,
      chunkOverlap: true,
      updatedAt: true,
      _count: { select: { documents: true } },
    },
  })

  return (
    <KnowledgeWorkspace
      initialBases={bases.map((b) => ({
        ...b,
        updatedAt: b.updatedAt.toISOString(),
      }))}
    />
  )
}
