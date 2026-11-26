import { attachmentPrompt, attachmentImages, attachmentVideos, mediaTokenReserve, type ChatAttachment } from './chat-attachments.ts'

export type StoredChatMessage = {
  id: string
  role: 'USER' | 'ASSISTANT' | 'SYSTEM'
  content: string
  createdAt: Date
  isComplete: boolean
  attachments?: unknown
  continuationOfId?: string | null
}

export type ProviderChatMessage = { role: 'user' | 'assistant'; content: string; videos?: Array<{ mimeType: string; data: string }>; images?: Array<{ mimeType: string; data: string }> }

export type FittedChatContext = { history: ProviderChatMessage[]; estimatedInputTokens: number; droppedMessages: number }

function estimateMessageTokens(content: string): number {
  return Math.ceil(new TextEncoder().encode(content).length / 4) + 8
}

/** Drop the oldest context until the prompt and requested output fit the model window. */
export function fitChatContext(
  history: ProviderChatMessage[],
  prompt: string,
  contextWindow: number,
  maxOutputTokens: number,
  currentMediaTokens = 0,
): FittedChatContext | null {
  if (!Number.isSafeInteger(contextWindow) || contextWindow < 1 || !Number.isSafeInteger(maxOutputTokens) || maxOutputTokens < 1) return null
  const safetyMargin = Math.max(32, Math.ceil(contextWindow * 0.05))
  const inputBudget = contextWindow - maxOutputTokens - safetyMargin
  if (inputBudget < 1) return null

  let start = 0
  const currentTokens = estimateMessageTokens(prompt) + currentMediaTokens
  if (currentTokens > inputBudget) return null
  let estimatedInputTokens = currentTokens + history.reduce((sum, message) => sum + estimateMessageTokens(message.content) + mediaTokenReserve(message.images, message.videos), 0)
  while (estimatedInputTokens > inputBudget && start < history.length) {
    estimatedInputTokens -= estimateMessageTokens(history[start].content) + mediaTokenReserve(history[start].images, history[start].videos)
    start += 1
  }
  // Providers such as Anthropic require conversations to begin with a user turn.
  while (history[start]?.role === 'assistant') {
    estimatedInputTokens -= estimateMessageTokens(history[start].content) + mediaTokenReserve(history[start].images, history[start].videos)
    start += 1
  }
  return {
    history: history.slice(start),
    estimatedInputTokens,
    droppedMessages: start,
  }
}

export function selectRecentMessages<T>(newestFirst: T[], limit: number): { messages: T[]; hasMore: boolean } {
  const bounded = newestFirst.slice(0, limit)
  return { messages: bounded.reverse(), hasMore: newestFirst.length > limit }
}

/** Convert the bounded database window into chronological provider context. */
export function selectConversationHistory(messages: StoredChatMessage[]): ProviderChatMessage[] {
  const continuedIds = new Set(messages.filter((message) => message.role === 'USER' && message.isComplete && message.continuationOfId).map((message) => message.continuationOfId))
  return messages
    .filter((message) => message.role !== 'SYSTEM' && (message.isComplete || (message.role === 'ASSISTANT' && continuedIds.has(message.id))))
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id))
    .map(({ role, content, attachments }) => {
      const files = role === 'USER' && Array.isArray(attachments) ? attachments as ChatAttachment[] : []
      const images = attachmentImages(files)
      const videos = attachmentVideos(files)
      return { role: role === 'ASSISTANT' ? 'assistant' as const : 'user' as const, content: attachmentPrompt(content, files), ...(images.length ? { images } : {}), ...(videos.length ? { videos } : {}) }
    })
}
