import 'server-only'
import type { PrismaClient } from '@/generated/prisma/client'
import { findGuestSession, readGuestPolicy } from '@/lib/guest-sessions'
import { guestIpDigest } from '@/lib/guest-session-token'

/** History and counters are always scoped to the validated cookie AND network. */
export async function readGuestHistory(db: PrismaClient, identity: { token: string; identity: string; secret: string }) {
  return db.$transaction(async (tx) => {
    const session = await findGuestSession(tx, identity.token, identity.identity, identity.secret)
    if (!session) throw new Error('GUEST_SESSION_INVALID')
    const policy = await readGuestPolicy(tx)
    const now = new Date(), dayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
    const [messages, networkCount] = await Promise.all([
      tx.guestRequest.findMany({ where: { sessionId: session.id, prompt: { not: null } }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], take: 100, select: { id: true, modelId: true, prompt: true, responseText: true, success: true, errorCode: true, createdAt: true, completedAt: true, inputTokens: true, outputTokens: true, tokenCountsEstimated: true } }),
      tx.guestRequest.count({ where: { createdAt: { gte: dayStart }, session: { ipHash: guestIpDigest(identity.identity, identity.secret) } } }),
    ])
    return { messages, expiresAt: session.expiresAt, remainingRequests: Math.max(0, policy.requestsPerSession - session.requestCount), remainingDailyRequests: Math.max(0, policy.dailyRequestsPerIp - networkCount), maxInputTokens: policy.maxInputTokens, maxOutputTokens: policy.maxOutputTokens }
  })
}

