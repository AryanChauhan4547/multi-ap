import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { getPrisma } from '@/lib/prisma'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })

  await getPrisma().user.update({
    where: { id: user.id },
    data: { sessionVersion: { increment: 1 } },
  })

  return NextResponse.json({ revoked: true, message: 'All active sessions have been signed out.' })
}
