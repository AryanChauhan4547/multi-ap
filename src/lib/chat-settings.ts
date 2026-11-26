export const DEFAULT_REPLY_TOKENS = 2048
export const MAX_REPLY_TOKENS = 65536

// Reply length options - hidden from UI, auto-selected by system based on chat context
// Only visible to owner in admin settings
export const REPLY_LENGTH_OPTIONS = [
  { label: 'Brief', value: 512 },
  { label: 'Concise', value: 1024 },
  { label: 'Normal', value: 2048 },
  { label: 'Detail', value: 4096 },
  { label: 'Very Detail', value: 8192 },
  { label: 'Comprehensive', value: 16384 },
] as const

export type ReplyLengthKey = 'brief' | 'concise' | 'normal' | 'detail' | 'very_detail' | 'comprehensive'
export const RESUME_PROMPT = 'Answer the previous unanswered user request. Continue from any saved answer context without repeating it.'
export const PAUSED_ERROR = 'GENERATION_PAUSED'
export const CONTINUATION_PROMPT = 'Continue the previous answer exactly where it stopped. Finish the remaining content without repeating what you already wrote.'

export function isReplyLimitError(code: unknown): boolean {
  return typeof code === 'string' && /^[A-Z0-9_]+_RESPONSE_INCOMPLETE_MAX_TOKENS$/.test(code)
}
