import { CreateProjectForm } from '@/components/create-project-form'
import { getCurrentUser } from '@/lib/current-user'
import { getPrisma } from '@/lib/prisma'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { FolderIcon, PlusIcon, ArrowLeftIcon } from '@heroicons/react/24/outline'

export const dynamic = 'force-dynamic'

export default async function ProjectsPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/auth/signin')

  const projects = await getPrisma().project.findMany({
    where: { userId: user.id },
    orderBy: { updatedAt: 'desc' },
    include: {
      _count: { select: { conversations: { where: { deletedAt: null } } } }
    }
  })

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="flex h-16 items-center justify-between border-b border-border bg-sidebar px-6">
        <div className="flex items-center gap-3">
          <Link
            href="/workspace"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-text-secondary hover:bg-background-hover hover:text-text-primary transition-colors"
          >
            <ArrowLeftIcon className="h-5 w-5" />
          </Link>
          <h1 className="text-lg font-semibold text-text-primary">Projects</h1>
        </div>
        <Link
          href="/workspace/chat"
          className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
        >
          <PlusIcon className="h-4 w-4" />
          New Chat
        </Link>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-8">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h2 className="text-2xl font-bold text-text-primary">Your Projects</h2>
            <p className="mt-1 text-sm text-text-secondary">
              Organize conversations, store custom instructions, and keep context isolated.
            </p>
          </div>
        </div>

        <CreateProjectForm />
        {projects.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border p-12 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-primary-light text-primary">
              <FolderIcon className="h-6 w-6" />
            </div>
            <h3 className="mt-4 text-lg font-semibold text-text-primary">No projects created yet</h3>
            <p className="mt-2 text-sm text-text-secondary max-w-sm mx-auto">
              Use the form above to create a project and group your conversations.
            </p>
            <Link
              href="/workspace/chat"
              className="mt-6 inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
            >
              Go to Chat
            </Link>
          </div>
        ) : (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {projects.map((project) => (
              <div
                key={project.id}
                className="group relative flex flex-col justify-between rounded-xl border border-border bg-card p-5 transition-all hover:border-primary/50 hover:shadow-md"
              >
                <div>
                  <div className="flex items-center gap-3">
                    <span className={`flex h-3 w-3 rounded-full bg-${project.color}-500`} />
                    <h3 className="font-semibold text-text-primary group-hover:text-primary transition-colors">
                      {project.name}
                    </h3>
                  </div>
                  {project.description && (
                    <p className="mt-2 text-sm text-text-secondary line-clamp-2">
                      {project.description}
                    </p>
                  )}
                  {project.instructions && (
                    <div className="mt-3 rounded-lg bg-background-hover p-2.5 text-xs text-text-tertiary">
                      <p className="font-medium text-text-secondary mb-0.5">Instructions:</p>
                      <p className="line-clamp-2">{project.instructions}</p>
                    </div>
                  )}
                </div>

                <div className="mt-6 flex items-center justify-between border-t border-border pt-4 text-xs text-text-tertiary">
                  <span>{project._count.conversations} conversation{project._count.conversations !== 1 ? 's' : ''}</span>
                  <Link
                    href={`/workspace/chat?projectId=${project.id}`}
                    className="font-medium text-primary hover:underline"
                  >
                    Open Project →
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  )
}