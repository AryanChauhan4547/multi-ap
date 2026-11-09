import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/current-user'
import { getPrisma } from '@/lib/prisma'
import { selectRecentMessages } from '@/lib/chat-history'
import { recoverStaleChatRequests } from '@/lib/chat-recovery'
import { z } from 'zod'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { consumeRateLimit } from '@/lib/rate-limit'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })

  const url = new URL(request.url)
  const id = url.searchParams.get('id')
  const db = getPrisma()
  await recoverStaleChatRequests(db, user.id)
  if (id) {
    const conversation = await db.conversation.findFirst({
      where: { id, userId: user.id },
      select: { id: true, title: true, updatedAt: true },
    })
    if (!conversation) return NextResponse.json({ error: 'Conversation not found.' }, { status: 404 })
    const beforeId = url.searchParams.get('before')
    const cursor = beforeId ? await db.message.findFirst({
      where: { id: beforeId, conversationId: id },
      select: { id: true, createdAt: true },
    }) : null
    if (beforeId && !cursor) return NextResponse.json({ error: 'Message cursor not found.' }, { status: 404 })
    const page = await db.message.findMany({
      where: {
        conversationId: id,
        ...(cursor ? { OR: [
          { createdAt: { lt: cursor.createdAt } },
          { createdAt: cursor.createdAt, id: { lt: cursor.id } },
        ] } : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 101,
      select: {
        id: true,
        role: true,
        content: true,
        attachments: true,
        continuationOfId: true,
        isComplete: true,
        createdAt: true,
        model: { select: { id: true, displayName: true, provider: { select: { name: true } } } },
      },
    })
    const recent = selectRecentMessages(page, 100)
    const messages = recent.messages.map((message) => ({
      ...message,
      attachments: Array.isArray(message.attachments) ? message.attachments.map((item, index) => {
        if (item && typeof item === 'object' && !Array.isArray(item) && item.kind === 'image') {
          return { kind: 'image', name: item.name, mimeType: item.mimeType, url: `/api/conversations/attachments?messageId=${encodeURIComponent(message.id)}&index=${index}` }
        }
        return item
      }) : [],
    }))
    return NextResponse.json({ conversation: { ...conversation, messages }, hasMoreMessages: recent.hasMore })
  }

  const archived = url.searchParams.get('archived') === 'true'
  const cursorId = url.searchParams.get('cursor')
  if (cursorId && cursorId.length > 64) return NextResponse.json({ error: 'Invalid conversation cursor.' }, { status: 400 })
  const cursor = cursorId ? await db.conversation.findFirst({
    where: { id: cursorId, userId: user.id, archived },
    select: { id: true, pinned: true, updatedAt: true },
  }) : null
  if (cursorId && !cursor) return NextResponse.json({ error: 'Conversation cursor not found. Refresh saved chats.' }, { status: 404 })
  const page = await db.conversation.findMany({
    where: {
      userId: user.id, archived,
      ...(cursor ? { OR: [
        ...(cursor.pinned ? [{ pinned: false }] : []),
        { pinned: cursor.pinned, updatedAt: { lt: cursor.updatedAt } },
        { pinned: cursor.pinned, updatedAt: cursor.updatedAt, id: { lt: cursor.id } },
      ] } : {}),
    },
    orderBy: [{ pinned: 'desc' }, { updatedAt: 'desc' }, { id: 'desc' }],
    take: 51,
    select: { id: true, title: true, pinned: true, archived: true, updatedAt: true },
  })
  const conversations = page.slice(0, 50)
  return NextResponse.json({ conversations, nextCursor: page.length > 50 ? conversations[conversations.length - 1].id : null })
}

const updateSchema = z.object({
  id: z.string().min(1).max(64),
  title: z.string().trim().min(1).max(80).optional(),
  pinned: z.boolean().optional(),
  archived: z.boolean().optional(),
}).strict().refine((value) => value.title !== undefined || value.pinned !== undefined || value.archived !== undefined)

export async function PATCH(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  if (!(await consumeRateLimit('conversation-update', user.id, 120, 3600))) return NextResponse.json({ error: 'Too many conversation changes. Try again later.' }, { status: 429 })
  const body = await readBoundedJsonRequest(request, 2048)
  if (!body.ok) return NextResponse.json({ error: 'Invalid conversation update.' }, { status: body.reason === 'too_large' ? 413 : 400 })
  const parsed = updateSchema.safeParse(body.value)
  if (!parsed.success) return NextResponse.json({ error: 'Choose a title from 1 to 80 characters or a valid pin/archive setting.' }, { status: 400 })
  const { id, ...data } = parsed.data
  try {
    const result = await getPrisma().conversation.updateMany({
      where: { id, userId: user.id, user: { isActive: true, emailVerified: { not: null } } },
      data,
    })
    if (!result.count) return NextResponse.json({ error: 'Conversation not found.' }, { status: 404 })
    return NextResponse.json({ updated: true }, { headers: { 'cache-control': 'no-store' } })
  } catch {
    return NextResponse.json({ error: 'Could not update the conversation. Try again.' }, { status: 503 })
  }
}
