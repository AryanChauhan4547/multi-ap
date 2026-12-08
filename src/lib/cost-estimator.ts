export interface CostEstimateInput {
  promptChars: number
  expectedOutputTokens?: number
  inputPricePerMTok?: number | null
  outputPricePerMTok?: number | null
  isLocal?: boolean
}

export interface CostEstimateResult {
  estimatedInputTokens: number
  estimatedOutputTokens: number
  estimatedUsd: number
  isFreeLocal: boolean
  label: string
}

export function estimateTokensFromText(text: string): number {
  const clean = text.trim()
  if (!clean) return 0
  return Math.max(1, Math.ceil(clean.length / 4))
}

export function estimateRequestCost(input: CostEstimateInput): CostEstimateResult {
  const estimatedInputTokens = Math.max(1, Math.ceil(Math.max(0, input.promptChars) / 4))
  const estimatedOutputTokens = Math.max(64, Math.min(8192, input.expectedOutputTokens ?? 512))
  const inRate = Number(input.inputPricePerMTok ?? 0)
  const outRate = Number(input.outputPricePerMTok ?? 0)
  const isFreeLocal = Boolean(input.isLocal) || (inRate === 0 && outRate === 0)

  if (isFreeLocal) {
    return {
      estimatedInputTokens,
      estimatedOutputTokens,
      estimatedUsd: 0,
      isFreeLocal: true,
      label: `$0.0000 · ~${estimatedInputTokens} in / ~${estimatedOutputTokens} out tok (local)`,
    }
  }

  const usd = Number((((estimatedInputTokens / 1_000_000) * inRate) + ((estimatedOutputTokens / 1_000_000) * outRate)).toFixed(6))
  return {
    estimatedInputTokens,
    estimatedOutputTokens,
    estimatedUsd: usd,
    isFreeLocal: false,
    label: `~$${usd.toFixed(4)} · ~${estimatedInputTokens} in / ~${estimatedOutputTokens} out tok`,
  }
}
