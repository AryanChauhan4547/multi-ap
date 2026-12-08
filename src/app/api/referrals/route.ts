import { createHash } from 'node:crypto'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOrigin, isTrustedSameOriginRead } from '@/lib/http-security'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { getPrisma } from '@/lib/prisma'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const claimSchema = z.object({
  code: z.string().trim().regex(/^OMNI-[A-F0-9]{8}$/),
}).strict()

function codeForUser(userId: string): string {
  return `OMNI-${createHash('sha256').update(userId).digest('hex').slice(0, 8).toUpperCase()}`
}

export async function GET(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOriginRead(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })

  const code = codeForUser(user.id)
  const db = getPrisma()
  await db.systemSetting.upsert({
    where: { key: `referral-code:${code}` },
    create: { key: `referral-code:${code}`, value: { ownerId: user.id } as unknown as object },
    update: { value: { ownerId: user.id } as unknown as object },
  })
  const [statsRow, claimedRow] = await Promise.all([
    db.systemSetting.findUnique({ where: { key: `referral-stats:user:${user.id}` }, select: { value: true } }),
    db.systemSetting.findUnique({ where: { key: `referral-claimed:user:${user.id}` }, select: { value: true } }),
  ])
  const stats = (statsRow?.value ?? { count: 0, creditsAwarded: 0 }) as { count: number; creditsAwarded: number }
  return NextResponse.json({
    myCode: code,
    referralsCount: stats.count ?? 0,
    creditsAwarded: stats.creditsAwarded ?? 0,
    alreadyClaimed: Boolean(claimedRow?.value),
  }, { headers: { 'cache-control': 'no-store' } })
}

export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  if (!user.emailVerified) return NextResponse.json({ error: 'Verified email required before claiming referral.' }, { status: 403 })

  const body = await readBoundedJsonRequest(request, 1024)
  if (!body.ok) return NextResponse.json({ error: 'Invalid referral payload.' }, { status: 400 })
  const parsed = claimSchema.safeParse(body.value)
  if (!parsed.success) return NextResponse.json({ error: 'Enter a valid referral code (OMNI-XXXXXXXX).' }, { status: 400 })

  const db = getPrisma()
  const myCode = codeForUser(user.id)
  if (parsed.data.code === myCode) {
    return NextResponse.json({ error: 'Self-referral is not permitted.' }, { status: 400 })
  }

  const [codeRow, claimedRow] = await Promise.all([
    db.systemSetting.findUnique({ where: { key: `referral-code:${parsed.data.code}` }, select: { value: true } }),
    db.systemSetting.findUnique({ where: { key: `referral-claimed:user:${user.id}` }, select: { value: true } }),
  ])
  if (claimedRow?.value) {
    return NextResponse.json({ error: 'Referral code already claimed for this account.' }, { status: 409 })
  }
  const ownerId = (codeRow?.value as { ownerId?: string } | null)?.ownerId
  if (!ownerId || ownerId === user.id) {
    return NextResponse.json({ error: 'Referral code not found.' }, { status: 404 })
  }

  const bonusMinor = 500
  await db.$transaction(async (tx) => {
    await tx.systemSetting.create({
      data: { key: `referral-claimed:user:${user.id}`, value: { code: parsed.data.code, ownerId, claimedAt: new Date().toISOString() } as unknown as object },
    })
    const prevRow = await tx.systemSetting.findUnique({ where: { key: `referral-stats:user:${ownerId}` }, select: { value: true } })
    const prev = (prevRow?.value ?? { count: 0, creditsAwarded: 0 }) as { count: number; creditsAwarded: number }
    await tx.systemSetting.upsert({
      where: { key: `referral-stats:user:${ownerId}` },
      create: { key: `referral-stats:user:${ownerId}`, value: { count: 1, creditsAwarded: bonusMinor } as unknown as object },
      update: { value: { count: prev.count + 1, creditsAwarded: prev.creditsAwarded + bonusMinor } as unknown as object },
    })
    await tx.auditLog.create({
      data: { actorId: user.id, action: 'REFERRAL_CLAIMED', targetType: 'User', targetId: ownerId },
    })
  })

  return NextResponse.json({ claimed: true, code: parsed.data.code })
}
