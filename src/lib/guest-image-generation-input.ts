import 'server-only'
import { z } from 'zod'

// No client-supplied prices, sizes, credentials, or output limits.
export const guestImageGenerationInputSchema = z.object({
  modelId: z.string().min(1).max(128),
  requestId: z.string().regex(/^[a-zA-Z0-9_-]{16,128}$/),
  prompt: z.string().min(1).max(8000).refine((value) => value.trim().length > 0),
}).strict()

/** Conservative single-image quota bound, including protocol framing allowance. */
export function prepareGuestImageGenerationInput(value: unknown) {
  const parsed = guestImageGenerationInputSchema.parse(value)
  const inputTokens = Buffer.byteLength(parsed.prompt, 'utf8') + 8
  if (inputTokens > 8000) throw new Error('GUEST_IMAGE_INPUT_LIMIT')
  return { ...parsed, inputTokens }
}
