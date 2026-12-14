import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOrigin, isTrustedSameOriginRead } from '@/lib/http-security'
import { getPrisma } from '@/lib/prisma'
import { readNotificationMetaMap, readUserTelemetryRecord } from '@/lib/user-telemetry'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const readSchema = z.object({ notificationId: z.string().min(1).max(64) }).strict()

export async function GET(request: Request) {
  if (!isTrustedSameOriginRead(request)) {
    return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  }
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })

  const now = new Date()
  const db = getPrisma()
  const [items, telemetry] = await Promise.all([
    db.notification.findMany({
      where: {
        isActive: true,
        AND: [
          { OR: [{ userId: null }, { userId: user.id }] },
          { OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
        ],
      },
      orderBy: { createdAt: 'desc' },
      take: 25,
      select: {
        id: true,
        userId: true,
        title: true,
        body: true,
        category: true,
        severity: true,
        createdAt: true,
        reads: { where: { userId: user.id }, select: { readAt: true } },
      },
    }),
    readUserTelemetryRecord(db, user.id),
  ])

  const metaMap = await readNotificationMetaMap(db, items.map((n) => n.id))
  const adsOptedOut = telemetry.consent.acknowledgedAt !== null && telemetry.consent.personalizedAdsAndPush === false
  const userInterests = new Set(telemetry.profile.interests)

  const filtered = items.filter((n) => {
    const isPromo = n.category === 'ad' || n.category === 'promotion'
    if (isPromo && adsOptedOut) return false
    const meta = metaMap.get(n.id)
    if (isPromo && meta?.targetInterest && n.userId !== user.id) {
      return userInterests.has(meta.targetInterest)
    }
    return true
  })

  return NextResponse.json(
    {
      notifications: filtered.map((n) => {
        const meta = metaMap.get(n.id)
        return {
          id: n.id,
          title: n.title,
          body: n.body,
          category: n.category,
          severity: n.severity,
          ctaLabel: meta?.ctaLabel ?? null,
          ctaUrl: meta?.ctaUrl ?? null,
          targetInterest: meta?.targetInterest ?? null,
          createdAt: n.createdAt.toISOString(),
          read: n.reads.length > 0,
        }
      }),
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

  const body = await request.json().catch(() => null)
  const parsed = readSchema.safeParse(body)
  if (!parsed.success) return NextResponse.json({ error: 'Invalid notificationId.' }, { status: 400 })

  await getPrisma().notificationRead.upsert({
    where: { notificationId_userId: { notificationId: parsed.data.notificationId, userId: user.id } },
    create: { notificationId: parsed.data.notificationId, userId: user.id },
    update: { readAt: new Date() },
  })

  return NextResponse.json({ read: true }, { headers: { 'cache-control': 'no-store' } })
}
