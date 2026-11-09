import 'server-only'
import type { PrismaClient } from '@/generated/prisma/client'
import { estimateTokenUnits } from '@/lib/chat-accounting'
import { buildConsensusSynthesisPrompt, CONSENSUS_SYNTHESIS_SYSTEM_PROMPT } from '@/lib/consensus-prompt'

/** Settle stale streamed results exactly once after a worker or server restart. */
export async function recoverInterruptedComparisonResults(db: PrismaClient, userId: string, cutoff: Date) {
  const staleResults = await db.comparisonResult.findMany({
    where: {
      status: 'RUNNING',
      createdAt: { lt: cutoff },
      comparisonRun: { userId },
    },
    select: { id: true },
  })

  let recovered = 0
  for (const stale of staleResults) {
    const didRecover = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${userId}, 0))::text`
      const result = await tx.comparisonResult.findFirst({
        where: { id: stale.id, status: 'RUNNING', createdAt: { lt: cutoff }, comparisonRun: { userId } },
        select: {
          requestId: true,
          modelId: true,
          providerKey: true,
          providerModelId: true,
          responseText: true,
          latencyMs: true,
          platformBillingExempt: true,
          kind: true,
          comparisonRunId: true,
          comparisonRun: {
            select: {
              prompt: true,
              results: {
                where: { kind: 'MODEL', status: 'SUCCESS' },
                select: { modelName: true, providerName: true, responseText: true },
              },
            },
          },
          createdAt: true,
        },
      })
      if (!result) return false

      let inputText = result.comparisonRun.prompt
      if (result.kind === 'SYNTHESIS') {
        try {
          inputText = `${CONSENSUS_SYNTHESIS_SYSTEM_PROMPT}\n${buildConsensusSynthesisPrompt(result.comparisonRun.prompt, result.comparisonRun.results.map((answer) => ({
            model: answer.modelName,
            provider: answer.providerName,
            text: answer.responseText,
          })))}`
        } catch {
          // Preserve a conservative prompt estimate when source answers are no longer reconstructable.
        }
      }

      const inputTokens = estimateTokenUnits(inputText)
      const outputTokens = estimateTokenUnits(result.responseText)
      const now = new Date()
      const updated = await tx.comparisonResult.updateMany({
        where: { id: stale.id, status: 'RUNNING', createdAt: { lt: cutoff } },
        data: {
          status: 'ERROR',
          error: 'COMPARISON_INTERRUPTED',
          inputTokens,
          outputTokens,
          cachedInputTokens: null,
          reasoningTokens: null,
          tokenCountsEstimated: true,
          providerCost: null,
          providerCostCurrency: null,
          latencyMs: Math.max(result.latencyMs, Math.max(0, now.getTime() - result.createdAt.getTime())),
        },
      })
      if (!updated.count) return false

      if (result.requestId) {
        const priorUsage = await tx.usageRecord.findUnique({ where: { requestId: result.requestId }, select: { id: true } })
        if (!priorUsage) {
          await tx.usageRecord.create({
            data: {
              requestId: result.requestId,
              userId,
              modelId: result.modelId,
              providerKey: result.providerKey,
              providerModelId: result.providerModelId,
              inputTokens,
              outputTokens,
              tokenCountsEstimated: true,
              billableUnits: inputTokens + outputTokens,
              platformBillingExempt: result.platformBillingExempt,
              latencyMs: Math.max(0, now.getTime() - result.createdAt.getTime()),
              success: false,
            },
          })
        }
        await tx.usageReservation.deleteMany({ where: { requestId: result.requestId, userId } })
      }
      return true
    })
    if (didRecover) recovered += 1
  }

  return recovered
}
