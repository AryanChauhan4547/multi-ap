import type { PrismaClient } from '@/generated/prisma/client'
import { PAUSED_ERROR } from './chat-settings.ts'

export async function requestGenerationPause(db: PrismaClient, userId: string, requestId: string) {
  const result = await db.usageReservation.updateMany({
    where: { requestId, userId, expiresAt: { gt: new Date() } },
    data: { pauseRequestedAt: new Date() },
  })
  return result.count > 0
}

/** A shared database flag works when the pause and stream requests reach different workers. */
export function watchGenerationPause(readPaused: () => Promise<boolean>, controller: AbortController, intervalMs = 750) {
  let stopped = false, checking = false
  const check = async () => {
    if (stopped || checking || controller.signal.aborted) return
    checking = true
    try {
      if (await readPaused() && !stopped) controller.abort(new Error(PAUSED_ERROR))
    } catch {
      if (!stopped) controller.abort(new Error('GENERATION_STATE_UNAVAILABLE'))
    } finally { checking = false }
  }
  const timer = setInterval(() => { void check() }, intervalMs)
  timer.unref?.()
  return { check, stop: () => { stopped = true; clearInterval(timer) } }
}
