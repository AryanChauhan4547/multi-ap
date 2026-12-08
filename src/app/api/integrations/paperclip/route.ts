import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/current-user'
import { getPaperclipConnection, paperclipEnabledForUser, revokePaperclipConnection } from '@/lib/paperclip-integration'
import { isTrustedSameOrigin } from '@/lib/http-security'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET() {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  const enabled = await paperclipEnabledForUser(user.id, user.role)
  const connection = enabled ? await getPaperclipConnection(user.id) : null
  return NextResponse.json({
    enabled,
    connected: Boolean(connection),
    connection: connection ? {
      companyId: connection.companyId,
      companyName: connection.companyName,
      issuePrefix: connection.issuePrefix,
      scopes: connection.scope.split(/\s+/).filter(Boolean),
      expiresAt: new Date(connection.expiresAt).toISOString(),
    } : null,
  })
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  try {
    await revokePaperclipConnection(user.id)
    return NextResponse.json({ connected: false })
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Could not disconnect Paperclip.' }, { status: 502 })
  }
}
