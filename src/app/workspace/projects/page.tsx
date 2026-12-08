import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/lib/current-user'
import { getPrisma } from '@/lib/prisma'
import { ProjectsWorkspace } from '@/components/projects-workspace'

export const dynamic = 'force-dynamic'

export default async function ProjectsPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/auth/signin')

  const projects = await getPrisma().project.findMany({
    where: { userId: user.id },
    orderBy: { updatedAt: 'desc' },
    include: {
      _count: { select: { conversations: { where: { deletedAt: null } } } },
    },
  })

  return (
    <ProjectsWorkspace
      initialProjects={projects.map((p) => ({
        id: p.id,
        name: p.name,
        description: p.description,
        instructions: p.instructions,
        color: p.color,
        updatedAt: p.updatedAt.toISOString(),
        _count: p._count,
      }))}
    />
  )
}
