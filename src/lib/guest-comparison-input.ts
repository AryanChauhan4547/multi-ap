import 'server-only'
import { z } from 'zod'

// No client-supplied prices, token counts, roles, credentials, or output limits.
export const guestComparisonInputSchema = z.object({
  modelIds: z.array(z.string().min(1).max(128)).min(1).max(4),
  prompt: z.string().min(1).max(8000).refine((value) => value.trim().length > 0),
  requestId: z.string().regex(/^[a-zA-Z0-9_-]{16,128}$/),
}).strict()

export function prepareGuestComparisonInput(value: unknown) {
  const parsed = guestComparisonInputSchema.parse(value)
  const inputTokens = Buffer.byteLength(parsed.prompt, 'utf8') + 8
  if (inputTokens > 8000) throw new Error('GUEST_INPUT_LIMIT')
  return { ...parsed, inputTokens }
}
