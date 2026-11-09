import 'server-only'
import type { PrismaClient } from '@/generated/prisma/client'
import { recoverStaleChatRequests } from '@/lib/chat-recovery'
import { recoverInterruptedComparisonResults } from '@/lib/comparison-recovery'

/** Recover each generation type through its own ledger settlement before quota checks. */
export async function recoverInterruptedGenerations(db: PrismaClient, userId: string, now = new Date()) {
  await recoverStaleChatRequests(db, userId, now)
  await recoverInterruptedComparisonResults(db, userId, new Date(now.getTime() - 15 * 60 * 1000))
}
