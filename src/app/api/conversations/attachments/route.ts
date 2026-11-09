import { getCurrentUser } from '@/lib/current-user'
import { getPrisma } from '@/lib/prisma'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const user = await getCurrentUser()
  if (!user) return Response.json({ error: 'Authentication required.' }, { status: 401 })
  const params = new URL(request.url).searchParams
  const messageId = params.get('messageId')
  const at = params.get('index')
  if (!messageId || messageId.length > 64 || !at || !/^[0-9]$/.test(at)) return Response.json({ error: 'Invalid attachment.' }, { status: 400 })
  const message = await getPrisma().message.findFirst({
    where: { id: messageId, conversation: { userId: user.id } },
    select: { attachments: true },
  })
  const item = Array.isArray(message?.attachments) ? message.attachments[Number(at)] : null
  if (!item || typeof item !== 'object' || Array.isArray(item) || item.kind !== 'image' || item.mimeType !== 'image/jpeg' || typeof item.data !== 'string') return Response.json({ error: 'Attachment not found.' }, { status: 404 })
  return new Response(Buffer.from(item.data, 'base64'), { headers: {
    'content-type': 'image/jpeg',
    'cache-control': 'private, no-store',
    'x-content-type-options': 'nosniff',
    'content-security-policy': "default-src 'none'; sandbox",
  } })
}
