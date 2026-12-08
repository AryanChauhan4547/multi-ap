import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOriginRead } from '@/lib/http-security'
import { getPrisma } from '@/lib/prisma'
import { listUserJobs } from '@/lib/job-queue'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOriginRead(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })

  const q = (new URL(request.url).searchParams.get('q') ?? '').trim().slice(0, 120)
  const db = getPrisma()
  if (!q) {
    return NextResponse.json({ results: [] }, { headers: { 'cache-control': 'no-store' } })
  }

  const [projects, chats, bases, experts, jobs] = await Promise.all([
    db.project.findMany({
      where: {
        userId: user.id,
        OR: [
          { name: { contains: q, mode: 'insensitive' } },
          { description: { contains: q, mode: 'insensitive' } },
        ],
      },
      take: 6,
      select: { id: true, name: true, description: true },
    }),
    db.conversation.findMany({
      where: { userId: user.id, deletedAt: null, title: { contains: q, mode: 'insensitive' } },
      take: 6,
      orderBy: { updatedAt: 'desc' },
      select: { id: true, title: true },
    }),
    db.knowledgeBase.findMany({
      where: { userId: user.id, name: { contains: q, mode: 'insensitive' } },
      take: 6,
      select: { id: true, name: true },
    }),
    db.expert.findMany({
      where: {
        OR: [{ userId: user.id }, { isDefault: true }],
        name: { contains: q, mode: 'insensitive' },
      },
      take: 6,
      select: { id: true, name: true, category: true },
    }),
    listUserJobs(db, user.id),
  ])

  const qLower = q.toLowerCase()
  const results = [
    ...projects.map((p) => ({
      id: `project-${p.id}`,
      type: 'Project' as const,
      title: p.name,
      subtitle: p.description ?? 'OMNI Canvas & Project',
      href: '/workspace/projects',
    })),
    ...chats.map((c) => ({
      id: `chat-${c.id}`,
      type: 'Chat' as const,
      title: c.title || 'Untitled conversation',
      subtitle: 'Conversation thread',
      href: `/workspace/chat?id=${encodeURIComponent(c.id)}`,
    })),
    ...bases.map((b) => ({
      id: `kb-${b.id}`,
      type: 'Knowledge Base' as const,
      title: b.name,
      subtitle: 'Hybrid RAG collection',
      href: '/workspace/knowledge',
    })),
    ...experts.map((e) => ({
      id: `agent-${e.id}`,
      type: 'Agent' as const,
      title: e.name,
      subtitle: `${e.category} expert persona`,
      href: '/workspace/agents',
    })),
    ...jobs
      .filter((j) => j.title.toLowerCase().includes(qLower) || j.kind.toLowerCase().includes(qLower))
      .slice(0, 4)
      .map((j) => ({
        id: `job-${j.id}`,
        type: 'Background Job' as const,
        title: `[${j.kind}] ${j.title}`,
        subtitle: `Status: ${j.status}`,
        href: '/workspace/usage',
      })),
  ]

  return NextResponse.json({ results }, { headers: { 'cache-control': 'no-store' } })
}
