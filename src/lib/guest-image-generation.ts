import 'server-only'
import type { PrismaClient } from '@/generated/prisma/client'
import { prepareGuestImageGenerationInput } from '@/lib/guest-image-generation-input'
import { reserveGuestRequest } from '@/lib/guest-reservations'

/** Prepare a single guest image generation turn; public transport must supply a validated cookie/network identity. */
export async function prepareGuestImageTurn(db: PrismaClient, identity: {
  token: string; identity: string; secret: string
}, body: unknown) {
  const input = prepareGuestImageGenerationInput(body)
  const reservation = await reserveGuestRequest(db, {
    ...identity, modelId: input.modelId, requestId: input.requestId, inputTokens: input.inputTokens, prompt: input.prompt, imageMode: true,
  })
  return { ...reservation, modelId: input.modelId, prompt: input.prompt }
}