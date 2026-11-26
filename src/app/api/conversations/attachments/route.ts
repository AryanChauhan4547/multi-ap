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
    where: { id: messageId, conversation: { userId: user.id, deletedAt: null } },
    select: { attachments: true },
  })
  const item = Array.isArray(message?.attachments) ? message.attachments[Number(at)] : null
  if (!item || typeof item !== 'object' || Array.isArray(item) || !(item.kind === 'image' && item.mimeType === 'image/jpeg' || item.kind === 'video' && item.mimeType === 'video/mp4') || typeof item.data !== 'string') return Response.json({ error: 'Attachment not found.' }, { status: 404 })
  const bytes = Buffer.from(item.data, 'base64')
  const headers = new Headers({
    'content-type': item.mimeType,
    'cache-control': 'private, no-store',
    'x-content-type-options': 'nosniff',
    'content-security-policy': "default-src 'none'; sandbox",
    'content-length': String(bytes.length),
  })
  if (item.kind === 'video') {
    headers.set('accept-ranges', 'bytes')
    const range = request.headers.get('range')
    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range)
      const suffix = match?.[1] === '' && match[2] !== ''
      const start = suffix ? Math.max(0, bytes.length - Number(match[2])) : Number(match?.[1])
      const end = suffix || !match?.[2] ? bytes.length - 1 : Math.min(Number(match[2]), bytes.length - 1)
      if (!match || (!match[1] && !match[2]) || !Number.isSafeInteger(start) || start > end) {
        return new Response(null, { status: 416, headers: { 'content-range': `bytes */${bytes.length}`, 'cache-control': 'private, no-store' } })
      }
      headers.set('content-range', `bytes ${start}-${end}/${bytes.length}`)
      headers.set('content-length', String(end - start + 1))
      return new Response(bytes.subarray(start, end + 1), { status: 206, headers })
    }
  }
  return new Response(bytes, { headers })
}
