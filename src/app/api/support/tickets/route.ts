import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOrigin, isTrustedSameOriginRead } from '@/lib/http-security'
import { getPrisma } from '@/lib/prisma'
import { isRateLimitAllowed } from '@/lib/admin-auth'
import { consumeRateLimit } from '@/lib/rate-limit'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const createTicketSchema = z.object({
  subject: z.string().trim().min(3).max(160),
  category: z.enum(['billing', 'technical', 'account', 'abuse', 'general']).default('general'),
  priority: z.enum(['low', 'normal', 'high']).default('normal'),
  body: z.string().trim().min(5).max(4000),
}).strict()

export async function GET(request: Request) {
  if (!isTrustedSameOriginRead(request)) {
    return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  }
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })

  const tickets = await getPrisma().supportTicket.findMany({
    where: { userId: user.id },
    orderBy: { updatedAt: 'desc' },
    take: 25,
    select: {
      id: true,
      subject: true,
      category: true,
      priority: true,
      status: true,
      createdAt: true,
      updatedAt: true,
      messages: {
        where: { isInternal: false },
        orderBy: { createdAt: 'asc' },
        select: { id: true, body: true, createdAt: true },
      },
    },
  })

  return NextResponse.json(
    {
      tickets: tickets.map((t) => ({
        ...t,
        createdAt: t.createdAt.toISOString(),
        updatedAt: t.updatedAt.toISOString(),
        messages: t.messages.map((m) => ({ ...m, createdAt: m.createdAt.toISOString() })),
      })),
    },
    { headers: { 'cache-control': 'no-store' } },
  )
}

export async function POST(request: Request) {
  if (!isTrustedSameOrigin(request)) {
    return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  }
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })

  const rate = isRateLimitAllowed(await consumeRateLimit('support-ticket-create', user.id, 10, 3600))
  if (rate === 'limited') return NextResponse.json({ error: 'Support ticket limit reached.' }, { status: 429 })
  if (rate === 'unavailable') return NextResponse.json({ error: 'Rate limiting unavailable.' }, { status: 503 })

  const raw = await readBoundedJsonRequest(request, 8192)
  if (!raw.ok) return NextResponse.json({ error: 'Invalid ticket payload.' }, { status: 400 })
  const parsed = createTicketSchema.safeParse(raw.value)
  if (!parsed.success) return NextResponse.json({ error: 'Provide a valid subject and message.' }, { status: 400 })

  const created = await getPrisma().$transaction(async (tx) => {
    const ticket = await tx.supportTicket.create({
      data: {
        userId: user.id,
        subject: parsed.data.subject,
        category: parsed.data.category,
        priority: parsed.data.priority,
        messages: {
          create: {
            senderId: user.id,
            isInternal: false,
            body: parsed.data.body,
          },
        },
      },
      select: { id: true, subject: true, status: true, createdAt: true },
    })
    return ticket
  })

  return NextResponse.json(
    { ...created, createdAt: created.createdAt.toISOString() },
    { status: 201, headers: { 'cache-control': 'no-store' } },
  )
}
