import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/current-user'
import { getBrowserSessionManager } from '@/lib/browser-session-manager'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })

  const { searchParams } = new URL(request.url)
  const tabId = searchParams.get('tabId')?.trim()
  if (!tabId) return NextResponse.json({ error: 'tabId is required.' }, { status: 400 })

  try {
    const frame = await getBrowserSessionManager().captureFrame(user.id, tabId)
    return NextResponse.json(frame)
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Frame capture failed.' },
      { status: 404 },
    )
  }
}
