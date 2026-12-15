import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOrigin, isTrustedSameOriginRead } from '@/lib/http-security'
import { getPrisma } from '@/lib/prisma'
import { consumeRateLimit } from '@/lib/rate-limit'
import { isRateLimitAllowed } from '@/lib/admin-auth'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { getClientAddress } from '@/lib/client-address'
import { readUserMemoryStore } from '@/lib/ai-memory'
import {
  clearUserTelemetryHistory,
  readUserTelemetryRecord,
  recordUserTelemetryEvent,
  saveUserConsentAndProfile,
} from '@/lib/user-telemetry'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const preferencesSchema = z.object({
  consent: z.object({
    acknowledge: z.boolean().optional(),
    usageAndRouteTracking: z.boolean().optional(),
    deviceAndEnvironment: z.boolean().optional(),
    personalProfileAndInterests: z.boolean().optional(),
    personalizedAdsAndPush: z.boolean().optional(),
  }).strict().optional(),
  profile: z.object({
    fullName: z.string().max(120).optional(),
    phone: z.string().max(32).optional(),
    city: z.string().max(80).optional(),
    country: z.string().max(80).optional(),
    occupation: z.string().max(80).optional(),
    organization: z.string().max(120).optional(),
    ageGroup: z.string().max(40).optional(),
    preferredLanguage: z.string().max(40).optional(),
    marketingSource: z.string().max(80).optional(),
    interests: z.array(z.string().max(64)).max(20).optional(),
  }).strict().optional(),
}).strict()

const eventSchema = z.object({
  type: z.enum([
    'page_view',
    'feature_use',
    'chat_activity',
    'model_switch',
    'image_generate',
    'dwell_heartbeat',
    'search_query',
    'error_encountered',
    'cta_click',
    'plan_view',
    'ad_impression',
    'ad_click',
  ]),
  path: z.string().trim().min(1).max(200),
  label: z.string().trim().min(1).max(160),
  metadata: z.record(z.string().max(64), z.union([z.string().max(200), z.number(), z.boolean(), z.null()])).optional(),
  device: z.object({
    screenResolution: z.string().max(32).optional(),
    viewport: z.string().max(32).optional(),
    language: z.string().max(32).optional(),
    timezone: z.string().max(64).optional(),
    colorScheme: z.string().max(24).optional(),
    connectionType: z.string().max(32).nullable().optional(),
    referrerHost: z.string().max(120).nullable().optional(),
    cpuCores: z.number().int().min(1).max(256).nullable().optional(),
    memoryGb: z.number().min(0.25).max(1024).nullable().optional(),
    gpuRenderer: z.string().max(140).nullable().optional(),
    pixelRatio: z.number().min(0.5).max(8).nullable().optional(),
    downlinkMbps: z.number().min(0).max(10000).nullable().optional(),
    rttMs: z.number().int().min(0).max(60000).nullable().optional(),
    platform: z.string().max(48).nullable().optional(),
    touchPoints: z.number().int().min(0).max(32).nullable().optional(),
    utmSource: z.string().max(80).nullable().optional(),
    utmCampaign: z.string().max(80).nullable().optional(),
  }).strict().optional(),
}).strict()

const clearSchema = z.object({
  includeProfile: z.boolean().optional(),
}).strict().optional()

export async function GET(request: Request) {
  if (!isTrustedSameOriginRead(request)) {
    return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  }
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })

  const db = getPrisma()
  const [record, conversationsCount, messagesCount, usageAgg, memoryStore, dbUser] = await Promise.all([
    readUserTelemetryRecord(db, user.id),
    db.conversation.count({ where: { userId: user.id, deletedAt: null } }),
    db.message.count({ where: { conversation: { userId: user.id, deletedAt: null } } }),
    db.usageRecord.aggregate({
      where: { userId: user.id },
      _sum: { billableUnits: true },
      _count: { _all: true },
    }),
    readUserMemoryStore(db, user.id),
    db.user.findUnique({
      where: { id: user.id },
      select: { createdAt: true, emailVerified: true, ageVerified: true },
    }),
  ])

  const payload = {
    account: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      emailVerified: Boolean(dbUser?.emailVerified),
      ageVerified: Boolean(dbUser?.ageVerified),
      createdAt: dbUser?.createdAt.toISOString() ?? null,
      planName: user.subscriptions[0]?.plan.key ?? 'Free',
      conversationsCount,
      messagesCount,
      totalRequests: usageAgg._count._all,
      totalTokensUsed: (usageAgg._sum.billableUnits ?? BigInt(0)).toString(),
      memoriesCount: memoryStore.items.length,
      memoryEnabled: memoryStore.enabled,
    },
    ...record,
  }

  const exportFlag = new URL(request.url).searchParams.get('export')
  if (exportFlag === '1') {
    return new NextResponse(JSON.stringify(payload, null, 2), {
      status: 200,
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'content-disposition': 'attachment; filename="omniai-user-data.json"',
        'cache-control': 'no-store',
      },
    })
  }

  return NextResponse.json(payload, { headers: { 'cache-control': 'no-store' } })
}

export async function PUT(request: Request) {
  if (!isTrustedSameOrigin(request)) {
    return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  }
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })

  const rate = isRateLimitAllowed(await consumeRateLimit('user-telemetry-prefs', user.id, 60, 3600))
  if (rate === 'limited') return NextResponse.json({ error: 'Too many preference updates. Try again later.' }, { status: 429 })
  if (rate === 'unavailable') return NextResponse.json({ error: 'Rate limiting is temporarily unavailable.' }, { status: 503 })

  const body = await readBoundedJsonRequest(request, 8192)
  if (!body.ok) return NextResponse.json({ error: 'Invalid preference payload.' }, { status: 400 })

  const parsed = preferencesSchema.safeParse(body.value)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Provide valid consent flags or personal profile fields.' }, { status: 400 })
  }

  const updated = await saveUserConsentAndProfile(getPrisma(), user.id, parsed.data)
  return NextResponse.json(updated, { headers: { 'cache-control': 'no-store' } })
}

export async function POST(request: Request) {
  if (!isTrustedSameOrigin(request)) {
    return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  }
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })

  const rate = isRateLimitAllowed(await consumeRateLimit('user-telemetry-events', user.id, 900, 3600))
  if (rate === 'limited') return NextResponse.json({ ok: false, tracked: false }, { status: 429 })
  if (rate === 'unavailable') return NextResponse.json({ ok: false, tracked: false }, { status: 503 })

  const body = await readBoundedJsonRequest(request, 4096)
  if (!body.ok) return NextResponse.json({ error: 'Invalid telemetry event.' }, { status: 400 })

  const parsed = eventSchema.safeParse(body.value)
  if (!parsed.success) return NextResponse.json({ error: 'Invalid telemetry event fields.' }, { status: 400 })

  const userAgent = request.headers.get('user-agent') ?? ''
  const clientIp = getClientAddress(request.headers)
  const result = await recordUserTelemetryEvent(getPrisma(), user.id, {
    ...parsed.data,
    userAgent,
    clientIp,
  })

  return NextResponse.json(
    { ok: true, tracked: result.tracked, counters: result.record.counters },
    { headers: { 'cache-control': 'no-store' } },
  )
}

export async function DELETE(request: Request) {
  if (!isTrustedSameOrigin(request)) {
    return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  }
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })

  const rate = isRateLimitAllowed(await consumeRateLimit('user-telemetry-clear', user.id, 20, 3600))
  if (rate === 'limited') return NextResponse.json({ error: 'Too many clear requests.' }, { status: 429 })
  if (rate === 'unavailable') return NextResponse.json({ error: 'Rate limiting is temporarily unavailable.' }, { status: 503 })

  const rawBody = await request.json().catch(() => ({}))
  const parsed = clearSchema.safeParse(rawBody)
  const includeProfile = parsed.success ? parsed.data?.includeProfile === true : false

  const db = getPrisma()
  const updated = await clearUserTelemetryHistory(db, user.id, includeProfile)
  await db.auditLog
    .create({
      data: {
        actorId: user.id,
        action: 'USER_TELEMETRY_CLEARED',
        targetType: 'user',
        targetId: user.id,
        metadata: { includeProfile },
      },
    })
    .catch(() => undefined)

  return NextResponse.json(updated, { headers: { 'cache-control': 'no-store' } })
}
