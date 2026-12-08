import { randomUUID } from 'node:crypto'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { getPrisma } from '@/lib/prisma'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const actionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('create_team'), name: z.string().trim().min(2).max(80) }),
  z.object({
    action: z.literal('invite'),
    teamId: z.string().min(1).max(64),
    email: z.string().trim().email().max(254),
    role: z.enum(['EDITOR', 'VIEWER']).default('VIEWER'),
  }),
  z.object({
    action: z.literal('remove_member'),
    teamId: z.string().min(1).max(64),
    memberId: z.string().min(1).max(64),
  }),
])

interface TeamMember {
  id: string
  email: string
  role: 'OWNER' | 'EDITOR' | 'VIEWER'
  status: 'ACTIVE' | 'INVITED'
  addedAt: string
}

interface TeamWorkspace {
  id: string
  name: string
  createdAt: string
  members: TeamMember[]
}

function keyFor(userId: string) {
  return `teams:user:${userId}`
}

export async function GET() {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  const row = await getPrisma().systemSetting.findUnique({ where: { key: keyFor(user.id) }, select: { value: true } })
  return NextResponse.json({ teams: Array.isArray(row?.value) ? row.value : [] })
}

export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })

  const body = await readBoundedJsonRequest(request, 4096)
  if (!body.ok) return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
  const parsed = actionSchema.safeParse(body.value)
  if (!parsed.success) return NextResponse.json({ error: 'Invalid team action.' }, { status: 400 })

  const db = getPrisma()
  const row = await db.systemSetting.findUnique({ where: { key: keyFor(user.id) }, select: { value: true } })
  const teams: TeamWorkspace[] = Array.isArray(row?.value) ? (row.value as unknown as TeamWorkspace[]) : []
  const payload = parsed.data

  if (payload.action === 'create_team') {
    teams.unshift({
      id: randomUUID(),
      name: payload.name,
      createdAt: new Date().toISOString(),
      members: [{
        id: user.id,
        email: user.email ?? 'owner',
        role: 'OWNER',
        status: 'ACTIVE',
        addedAt: new Date().toISOString(),
      }],
    })
  } else if (payload.action === 'invite') {
    const team = teams.find((t) => t.id === payload.teamId)
    if (!team) return NextResponse.json({ error: 'Team not found.' }, { status: 404 })
    const email = payload.email.toLowerCase()
    if (!team.members.some((m) => m.email === email)) {
      team.members.push({
        id: randomUUID(),
        email,
        role: payload.role,
        status: 'INVITED',
        addedAt: new Date().toISOString(),
      })
    }
  } else if (payload.action === 'remove_member') {
    const team = teams.find((t) => t.id === payload.teamId)
    if (!team) return NextResponse.json({ error: 'Team not found.' }, { status: 404 })
    team.members = team.members.filter((m) => m.id !== payload.memberId || m.role === 'OWNER')
  }

  await db.systemSetting.upsert({
    where: { key: keyFor(user.id) },
    create: { key: keyFor(user.id), value: teams as unknown as object },
    update: { value: teams as unknown as object },
  })
  return NextResponse.json({ teams })
}
