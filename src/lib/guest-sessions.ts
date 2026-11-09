import 'server-only'
import type { PrismaClient } from '@/generated/prisma/client'
import { guestPolicySchema, DEFAULT_GUEST_POLICY } from '@/lib/guest-policy'
import { newGuestToken, hashGuestToken, guestIpDigest } from '@/lib/guest-session-token'

type GuestStore = Pick<PrismaClient, 'guestPolicy' | 'guestSession'>

export async function readGuestPolicy(db: GuestStore) {
  const row = await db.guestPolicy.findUnique({ where: { id: 'global' }, select: { settings: true } })
  // Missing configuration always disables anonymous generation.
  return guestPolicySchema.parse(row?.settings ?? DEFAULT_GUEST_POLICY)
}

/** Internal helper: public issuance must additionally enforce IP/session creation limits. */
export async function createGuestSession(db: GuestStore, identity: string, secret: string, now = new Date()) {
  const policy = await readGuestPolicy(db)
  if (!policy.enabled) throw new Error('GUEST_MODE_DISABLED')
  const ipHash = guestIpDigest(identity, secret)
  const token = newGuestToken()
  const expiresAt = new Date(now.getTime() + policy.sessionHours * 60 * 60 * 1000)
  const session = await db.guestSession.create({
    data: { tokenHash: hashGuestToken(token)!, ipHash, expiresAt },
    select: { id: true },
  })
  return { token, expiresAt, sessionId: session.id }
}

export async function findGuestSession(db: GuestStore, token: string, identity: string, secret: string, now = new Date()) {
  const tokenHash = hashGuestToken(token)
  if (!tokenHash) return null
  const policy = await readGuestPolicy(db)
  if (!policy.enabled) return null
  return db.guestSession.findFirst({
    where: { tokenHash, ipHash: guestIpDigest(identity, secret), blocked: false, expiresAt: { gt: now } },
    select: { id: true, expiresAt: true, requestCount: true },
  })
}

/** Serialize issuance across app workers so clearing cookies cannot create unlimited sessions. */
export async function createLimitedGuestSession(db: PrismaClient, identity: string, secret: string) {
  const ipHash = guestIpDigest(identity, secret)
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`guest-issuance:${ipHash}`}, 0))::text`
    const policy = await readGuestPolicy(tx)
    if (!policy.enabled) throw new Error('GUEST_MODE_DISABLED')
    const now = new Date()
    const count = await tx.guestSession.count({ where: { ipHash, createdAt: { gte: new Date(now.getTime() - 86_400_000) } } })
    // Blocked and expired rows still count; rotation cannot reset the network budget.
    if (count >= policy.dailyRequestsPerIp) throw new Error('GUEST_SESSION_LIMIT')
    return createGuestSession(tx, identity, secret, now)
  })
}
