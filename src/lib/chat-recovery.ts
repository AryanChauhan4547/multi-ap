import 'server-only'
import { Prisma, type PrismaClient } from '@/generated/prisma/client'
import { estimateTokenUnits } from '@/lib/chat-accounting'
import { isOwnerAccount } from '@/lib/access-control'
import { estimateProviderTokenCost } from '@/lib/provider-cost'

/** Settle abandoned chat reservations after the provider timeout window has elapsed. */
export async function recoverStaleChatRequests(db: PrismaClient, userId: string, now = new Date()) {
  let recovered = 0
  while (true) {
    const staleRequests = await db.usageReservation.findMany({
      where: { userId, conversationId: { not: null }, expiresAt: { lte: now } },
      select: { requestId: true },
      orderBy: { expiresAt: 'asc' },
      take: 50,
    })
    if (!staleRequests.length) break

    for (const stale of staleRequests) {
      const wasRecovered = await db.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${userId}, 0))::text`
        const reservation = await tx.usageReservation.findFirst({
          where: { requestId: stale.requestId, userId, conversationId: { not: null }, expiresAt: { lte: now } },
          select: {
            requestId: true,
            modelId: true,
            providerKey: true,
            providerModelId: true,
            estimatedInputTokens: true,
            createdAt: true,
            userMessageId: true,
            userMessage: { select: { content: true } },
            user: { select: { email: true, emailVerified: true, role: true, isActive: true, billingExempt: true } },
            model: {
              select: {
                inputPricePerMTok: true,
                outputPricePerMTok: true,
                provider: { select: { costCurrency: true } },
              },
            },
          },
        })
        if (!reservation) return false

        const existingUsage = await tx.usageRecord.findUnique({ where: { requestId: reservation.requestId }, select: { id: true } })
        if (existingUsage) {
          await tx.usageReservation.delete({ where: { requestId: reservation.requestId } })
          return true
        }

        // Older reservations do not have the fitted history estimate.
        const inputTokens = reservation.estimatedInputTokens ?? estimateTokenUnits(reservation.userMessage?.content ?? '')
        const providerCost = reservation.model
          ? estimateProviderTokenCost(Number(inputTokens), 0, reservation.model.inputPricePerMTok, reservation.model.outputPricePerMTok)
          : null
        if (reservation.userMessageId) {
          await tx.message.updateMany({
            where: { id: reservation.userMessageId },
            data: { isComplete: false },
          })
        }
        await tx.usageRecord.create({
          data: {
            requestId: reservation.requestId,
            userId,
            modelId: reservation.modelId,
            providerKey: reservation.providerKey || 'unknown',
            providerModelId: reservation.providerModelId || 'unknown',
            inputTokens,
            outputTokens: BigInt(0),
            tokenCountsEstimated: true,
            providerCost: providerCost ? new Prisma.Decimal(providerCost) : null,
            providerCostCurrency: providerCost ? reservation.model?.provider.costCurrency ?? null : null,
            billableUnits: inputTokens,
            platformBillingExempt: isOwnerAccount(reservation.user),
            latencyMs: Math.max(0, now.getTime() - reservation.createdAt.getTime()),
            success: false,
          },
        })
        await tx.usageReservation.delete({ where: { requestId: reservation.requestId } })
        return true
      })
      if (wasRecovered) recovered += 1
    }
  }
  return recovered
}
