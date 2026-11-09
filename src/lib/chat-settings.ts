export const DEFAULT_REPLY_TOKENS = 8192
export const MAX_REPLY_TOKENS = 65536
export const RESUME_PROMPT = 'Answer the previous unanswered user request. Continue from any saved answer context without repeating it.'
export const PAUSED_ERROR = 'GENERATION_PAUSED'
export const CONTINUATION_PROMPT = 'Continue the previous answer exactly where it stopped. Finish the remaining content without repeating what you already wrote.'

export function isReplyLimitError(code: unknown): boolean {
  return typeof code === 'string' && /^[A-Z0-9_]+_RESPONSE_INCOMPLETE_MAX_TOKENS$/.test(code)
}
