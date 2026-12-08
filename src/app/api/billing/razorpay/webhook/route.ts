import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto'
import { NextResponse } from 'next/server'
import { getPrisma } from '@/lib/prisma'
import { razorpayStatus } from '@/lib/razorpay'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function verifyWebhookSignature(rawBody: string, signature: string, secret: string): boolean {
  if (!rawBody || !signature || !secret) return false
  const expected = createHmac('sha256', secret).update(rawBody).digest('hex')
  if (expected.length !== signature.length) return false
  try {
    return timingSafeEqual(Buffer.from(signature, 'utf-8'), Buffer.from(expected, 'utf-8'))
  } catch {
    return false
  }
}

export async function POST(request: Request) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET
  if (!secret) {
    return NextResponse.json({ error: 'Razorpay webhook secret is not configured.' }, { status: 503 })
  }

  const signature = request.headers.get('x-razorpay-signature') ?? ''
  const eventId = request.headers.get('x-razorpay-event-id') ?? ''
  const rawBody = await request.text()

  if (!verifyWebhookSignature(rawBody, signature, secret)) {
    return NextResponse.json({ error: 'Invalid webhook signature.' }, { status: 400 })
  }

  let payload: {
    event?: string
    payload?: {
      payment?: { entity?: { id?: string; notes?: { userId?: string; planId?: string; interval?: string } } }
      subscription?: { entity?: { id?: string; status?: string; notes?: { userId?: string; planId?: string } } }
    }
  }
  try {
    payload = JSON.parse(rawBody)
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 })
  }

  const resolvedEventId =
    eventId ||
    payload.payload?.payment?.entity?.id ||
    payload.payload?.subscription?.entity?.id ||
    createHmac('sha256', secret).update(rawBody).digest('hex').slice(0, 32)
  const eventType = payload.event ?? 'unknown'

  const db = getPrisma()
  try {
    const duplicate = await db.$transaction(async (tx) => {
      const existing = await tx.paymentWebhookEvent.findUnique({
        where: { eventId: resolvedEventId },
        select: { id: true },
      })
      if (existing) return true

      await tx.paymentWebhookEvent.create({
        data: {
          id: randomUUID(),
          provider: 'RAZORPAY',
          eventId: resolvedEventId,
          eventType,
        },
      })

      const paymentNotes = payload.payload?.payment?.entity?.notes
      const subEntity = payload.payload?.subscription?.entity
      const userId = paymentNotes?.userId ?? subEntity?.notes?.userId
      const planId = paymentNotes?.planId ?? subEntity?.notes?.planId

      if (userId && planId && (eventType === 'payment.captured' || eventType === 'subscription.activated')) {
        const mappedStatus = razorpayStatus(subEntity?.status) ?? 'ACTIVE'
        const periodEnd = new Date(Date.now() + (paymentNotes?.interval === 'YEARLY' ? 365 : 30) * 86_400_000)

        await tx.subscription.upsert({
          where: { providerSubscriptionId: subEntity?.id ?? `rzp_${userId}_${planId}` },
          create: {
            id: randomUUID(),
            userId,
            planId,
            paymentProvider: 'RAZORPAY',
            providerSubscriptionId: subEntity?.id ?? `rzp_${userId}_${planId}`,
            billingInterval: paymentNotes?.interval === 'YEARLY' ? 'YEARLY' : 'MONTHLY',
            status: mappedStatus,
            currentPeriodEndsAt: periodEnd,
          },
          update: {
            planId,
            status: mappedStatus,
            currentPeriodEndsAt: periodEnd,
          },
        })

        await tx.auditLog.create({
          data: {
            id: randomUUID(),
            actorId: userId,
            action: 'razorpay.webhook.entitlement_updated',
            targetType: 'Subscription',
            targetId: planId,
            metadata: { eventId: resolvedEventId, eventType, status: mappedStatus },
          },
        })
      }
      return false
    })

    return NextResponse.json({ received: true, duplicate, event: eventType })
  } catch {
    return NextResponse.json({ error: 'Webhook processing failed.' }, { status: 500 })
  }
}
