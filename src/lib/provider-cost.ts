type Price = { toString(): string } | string | number | null

/** Normalize provider-reported USD costs to the usage ledger's DECIMAL(24,12) range. */
export function normalizeProviderUsdCost(value: unknown): string | null {
  let decimal: string
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value < 0 || value >= 1_000_000_000_000) return null
    decimal = value.toFixed(12)
  } else if (typeof value === 'string') {
    if (value.length > 128) return null
    decimal = value.replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '')
  } else {
    return null
  }

  const match = /^(0|[1-9]\d{0,11})(?:\.(\d{1,12}))?$/.exec(decimal)
  if (!match) return null
  const fraction = (match[2] ?? '').replace(/0+$/, '')
  return fraction ? `${match[1]}.${fraction}` : match[1]
}

/** Calculate provider-priced cost without passing through imprecise JS float arithmetic. */
export function estimateProviderTokenCost(
  inputTokens: number,
  outputTokens: number,
  inputPricePerMTok: Price,
  outputPricePerMTok: Price,
): string | null {
  if (inputPricePerMTok === null || outputPricePerMTok === null) return null
  if (!Number.isSafeInteger(inputTokens) || inputTokens < 0 || !Number.isSafeInteger(outputTokens) || outputTokens < 0) return null
  const inputRate = microRate(inputPricePerMTok.toString())
  const outputRate = microRate(outputPricePerMTok.toString())
  if (inputRate === null || outputRate === null) return null
  const scale = BigInt('1000000000000')
  const scaledCost = BigInt(inputTokens) * inputRate + BigInt(outputTokens) * outputRate
  const whole = scaledCost / scale
  const fraction = (scaledCost % scale).toString().padStart(12, '0').replace(/0+$/, '')
  return fraction ? `${whole}.${fraction}` : whole.toString()
}

function microRate(value: string): bigint | null {
  const match = /^(0|[1-9]\d{0,7})(?:\.(\d{1,6}))?$/.exec(value)
  if (!match) return null
  return BigInt(match[1]) * BigInt('1000000') + BigInt((match[2] ?? '').padEnd(6, '0') || '0')
}
