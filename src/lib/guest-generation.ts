import 'server-only'
import type { PrismaClient } from '@/generated/prisma/client'
import { prepareGuestGenerationInput } from '@/lib/guest-generation-input'
import { reserveGuestRequest } from '@/lib/guest-reservations'

/** Prepare a single guest turn; public transport must supply a validated cookie/network identity. */
export async function prepareGuestTurn(db: PrismaClient, identity: {
  token: string; identity: string; secret: string
}, body: unknown) {
  const input = prepareGuestGenerationInput(body)
  const reservation = await reserveGuestRequest(db, {
    ...identity, modelId: input.modelId, requestId: input.requestId, inputTokens: input.inputTokens, prompt: input.prompt,
  })
  return { ...reservation, modelId: input.modelId, prompt: input.prompt }
}
