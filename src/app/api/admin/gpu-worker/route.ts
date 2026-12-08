import { NextResponse } from 'next/server'
import { jsonNoStore, requireAdminApi } from '@/lib/admin-auth'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  const authz = await requireAdminApi({
    request,
    permission: 'analytics.read',
    isRead: false,
    rateLimitScope: 'admin-gpu-worker',
    rateLimitMax: 30,
  })
  if ('response' in authz) return authz.response

  const body = await request.json().catch(() => ({}))
  const action = body?.action
  if (action !== 'start' && action !== 'stop') {
    return NextResponse.json({ error: 'Invalid action.' }, { status: 400 })
  }

  const webhookUrl = process.env.CLOUD_GPU_CONTROL_WEBHOOK_URL
  const token = process.env.CLOUD_GPU_CONTROL_TOKEN
  if (!webhookUrl || !token) {
    return NextResponse.json(
      { configured: false, message: 'Cloud GPU control hook not configured in server environment.' },
      { status: 501 }
    )
  }

  // Trigger server-side hook (credentials never exposed to client)
  try {
    await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ action }),
    })
    return jsonNoStore({ configured: true, status: action === 'start' ? 'starting' : 'stopping' })
  } catch {
    return NextResponse.json({ configured: true, message: 'Cloud GPU hook invocation failed.' }, { status: 502 })
  }
}
