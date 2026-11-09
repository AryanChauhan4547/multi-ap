import type { ProviderUsage } from '@/lib/providers/types'

/** Conservative monthly-quota reservation: at most one token per UTF-8 byte, plus message framing. */
export function upperBoundTokenUnits(messages: string[]): bigint {
  return messages.reduce((total, message) => total + BigInt(Buffer.byteLength(message, 'utf8') + 8), BigInt(0))
}

/** Approximate display/accounting value; never use this for quota reservations. */
export function estimateTokenUnits(text: string): bigint {
  return BigInt(Math.ceil(Buffer.byteLength(text, 'utf8') / 4))
}

/** Account for a prompt that was dispatched but failed before usage was returned. */
export function estimateFailedRequestUsage(prompt: string) {
  return {
    inputTokens: estimateTokenUnits(prompt),
    outputTokens: BigInt(0),
    cachedInputTokens: null,
    reasoningTokens: null,
    estimated: true,
  }
}

export function resolveChatUsage(prompt: string, response: string, providerUsage?: ProviderUsage) {
  if (providerUsage) {
    return {
      inputTokens: BigInt(providerUsage.inputTokens),
      outputTokens: BigInt(providerUsage.outputTokens),
      cachedInputTokens: providerUsage.cachedInputTokens === undefined ? null : BigInt(providerUsage.cachedInputTokens),
      reasoningTokens: providerUsage.reasoningTokens === undefined ? null : BigInt(providerUsage.reasoningTokens),
      estimated: false,
    }
  }

  return {
    inputTokens: estimateTokenUnits(prompt),
    outputTokens: estimateTokenUnits(response),
    cachedInputTokens: null,
    reasoningTokens: null,
    estimated: true,
  }
}
