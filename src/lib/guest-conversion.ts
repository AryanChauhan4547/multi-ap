import 'server-only'
import type { PrismaClient } from '@/generated/prisma/client'
import { hashGuestToken, guestIpDigest } from '@/lib/guest-session-token'

/** Import only a proved, unexpired guest session into the authenticated user's account. */
export async function convertGuestHistory(db: PrismaClient, input: { token: string; identity: string; secret: string; userId: string }) {
  const tokenHash = hashGuestToken(input.token)
  if (!tokenHash) throw new Error('GUEST_SESSION_INVALID')
  return db.$transaction(async (tx) => {
    // Same lock as reservations prevents new or concurrent turns from racing import.
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended('omniai-guest-reservations', 0))::text`
    await tx.$queryRaw`SELECT id FROM users WHERE id = ${input.userId} FOR UPDATE`
    const user = await tx.user.findUnique({ where: { id: input.userId }, select: { isActive: true, emailVerified: true } })
    if (!user?.isActive || !user.emailVerified) throw new Error('GUEST_ACCOUNT_UNAVAILABLE')
    const [{ now }] = await tx.$queryRaw<Array<{ now: Date }>>`SELECT clock_timestamp() AT TIME ZONE 'UTC' AS now`
    const session = await tx.guestSession.findFirst({ where: { tokenHash, ipHash: guestIpDigest(input.identity, input.secret), expiresAt: { gt: now } } })
    if (!session) throw new Error('GUEST_SESSION_INVALID')
    if (session.convertedAt) {
      if (session.convertedUserId !== input.userId) throw new Error('GUEST_SESSION_INVALID')
      const ids = Array.isArray(session.importedConversationIds) ? session.importedConversationIds.filter((id): id is string => typeof id === 'string') : []
      // Deleted conversations stay deleted; a replay cannot resurrect them.
      const conversations = await tx.conversation.findMany({ where: { id: { in: ids }, userId: input.userId }, select: { id: true } })
      return { conversationIds: conversations.map((conversation) => conversation.id), alreadyImported: true }
    }
    if (session.blocked) throw new Error('GUEST_SESSION_INVALID')
    if (await tx.guestRequest.count({ where: { sessionId: session.id, status: 'reserved' } })) throw new Error('GUEST_GENERATION_ACTIVE')
    const turns = await tx.guestRequest.findMany({ where: { sessionId: session.id, status: 'finished', prompt: { not: null } }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], take: 100 })
    if (!turns.length) throw new Error('GUEST_NOTHING_TO_IMPORT')
    const models = await tx.aIModel.findMany({ where: { id: { in: turns.map((turn) => turn.modelId) } }, select: { id: true } })
    const modelIds = new Set(models.map((model) => model.id)), conversationIds: string[] = []
    // Guest turns are currently independent requests. Preserve that context
    // boundary by importing each turn as its own conversation.
    for (const turn of turns) {
      const modelId = modelIds.has(turn.modelId) ? turn.modelId : null
      const conversation = await tx.conversation.create({ data: { userId: input.userId, title: `Guest: ${turn.prompt!.trim().slice(0, 90)}`, messages: { create: [
        { role: 'USER', content: turn.prompt!, modelId, createdAt: turn.createdAt },
        ...(turn.responseText ? [{ role: 'ASSISTANT' as const, content: turn.responseText, modelId, isComplete: turn.success === true, createdAt: new Date(Math.max(turn.completedAt?.getTime() ?? now.getTime(), turn.createdAt.getTime() + 1)) }] : []),
      ] } }, select: { id: true } })
      conversationIds.push(conversation.id)
    }
    await tx.guestSession.update({ where: { id: session.id }, data: { blocked: true, convertedAt: now, convertedUserId: input.userId, importedConversationIds: conversationIds } })
    await tx.auditLog.create({ data: { actorId: input.userId, action: 'GUEST_HISTORY_IMPORTED', targetType: 'guest_session', targetId: session.id, metadata: { conversationCount: conversationIds.length } } })
    return { conversationIds, alreadyImported: false }
  })
}
