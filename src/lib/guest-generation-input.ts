import { z } from 'zod'

// No client-supplied prices, token counts, roles, credentials, or output limits.
export const guestGenerationInputSchema = z.object({
  modelId: z.string().min(1).max(128),
  requestId: z.string().regex(/^[a-zA-Z0-9_-]{16,128}$/),
  prompt: z.string().min(1).max(8000).refine((value) => value.trim().length > 0),
}).strict()

/** Conservative single-message quota bound, including protocol framing allowance. */
export function prepareGuestGenerationInput(value: unknown) {
  const parsed = guestGenerationInputSchema.parse(value)
  const inputTokens = Buffer.byteLength(parsed.prompt, 'utf8') + 8
  if (inputTokens > 8000) throw new Error('GUEST_INPUT_LIMIT')
  return { ...parsed, inputTokens }
}
