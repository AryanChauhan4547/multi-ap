import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/current-user'
import { getPrisma } from '@/lib/prisma'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Read-only archive export for legacy Coding Workspace projects.
 * Preserves historical user data after the Coding Workspace retirement
 * without exposing any code execution or write endpoints.
 */
export async function GET() {
  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  }

  const row = await getPrisma().systemSetting.findUnique({
    where: { key: `coding-projects:user:${user.id}` },
    select: { value: true, updatedAt: true },
  })

  const projects = Array.isArray(row?.value) ? row.value : []

  return NextResponse.json(
    {
      archived: true,
      exportedAt: new Date().toISOString(),
      updatedAt: row?.updatedAt?.toISOString() ?? null,
      count: projects.length,
      projects,
    },
    {
      headers: {
        'cache-control': 'no-store',
        'content-disposition': 'attachment; filename="omniai-legacy-coding-projects.json"',
      },
    },
  )
}
