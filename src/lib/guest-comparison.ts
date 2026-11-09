import 'server-only'
import type { PrismaClient } from '@/generated/prisma/client'
import { prepareGuestGenerationInput } from '@/lib/guest-generation-input'
import { reserveGuestRequest } from '@/lib/guest-reservations'

/** Prepare a guest comparison reservation for a single model; each model reserves independently. */
export async function prepareGuestComparison(db: PrismaClient, identity: {
  token: string; identity: string; secret: string
}, input: { modelId: string; requestId: string; inputTokens: number; prompt: string }) {
  const body = { modelId: input.modelId, requestId: input.requestId, prompt: input.prompt }
  const prepared = prepareGuestGenerationInput(body)
  const reservation = await reserveGuestRequest(db, {
    ...identity, modelId: input.modelId, requestId: input.requestId, inputTokens: prepared.inputTokens, prompt: input.prompt,
  })
  return { ...reservation, modelId: input.modelId, prompt: input.prompt }
}
