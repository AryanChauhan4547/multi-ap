/** Strip provider-noise suffixes such as `:free`, `(Free)`, `(Latest)`, `(Local)`. */
export function chatModelLabel(name: string): string {
  return name.replace(/:free\b|\s*\((?:latest|local|free)\)|\s*·\s*(?:local|free)\b/gi, '').trim()
}

/**
 * Interpret persisted model capabilities conservatively while preserving
 * compatibility with older registry rows that predate capability metadata.
 */
export function supportsTextStreaming(capabilities: unknown): boolean {
  if (typeof capabilities !== 'object' || capabilities === null || Array.isArray(capabilities)) return true
  const value = capabilities as Record<string, unknown>
  if (typeof value.streaming === 'boolean') return value.streaming
  if (value.imageGeneration === true || value.videoGeneration === true || value.audioGeneration === true) return false
  return true
}

export type EffortLevel = 'minimal' | 'light' | 'medium' | 'high' | 'maximum'
export type SpeedPreference = 'fast' | 'balanced' | 'quality'

export interface ModelControlCapabilities {
  supportsEffort: boolean
  effortLevels: EffortLevel[]
  defaultEffort: EffortLevel
  supportsSpeed: boolean
  defaultSpeed: SpeedPreference
  supportsThinking: boolean
}

export const EFFORT_LEVEL_META: Record<EffortLevel, { label: string; shortLabel: string; description: string; tokenFactor: number; maxCap: number; levelIndex: number }> = {
  minimal: { label: 'Low', shortLabel: 'Low', description: 'Ultra-concise, direct answers with minimal token budget.', tokenFactor: 0.5, maxCap: 1024, levelIndex: 0 },
  light: { label: 'Mid', shortLabel: 'Mid', description: 'Balanced depth and speed for everyday conversations.', tokenFactor: 0.85, maxCap: 2048, levelIndex: 1 },
  medium: { label: 'High', shortLabel: 'High', description: 'Thorough, well-structured analysis with expanded output.', tokenFactor: 1.5, maxCap: 4096, levelIndex: 2 },
  high: { label: 'Very High', shortLabel: 'V.High', description: 'Deep multi-angle reasoning and edge-case verification.', tokenFactor: 2.5, maxCap: 8192, levelIndex: 3 },
  maximum: { label: 'Max', shortLabel: 'Max', description: 'Exhaustive expert depth and maximum supported output.', tokenFactor: 4, maxCap: 16384, levelIndex: 4 },
}

export const SPEED_PREFERENCE_META: Record<SpeedPreference, { label: string; description: string }> = {
  fast: { label: 'Fast', description: 'Prioritize low latency' },
  balanced: { label: 'Balanced', description: 'Default speed & depth' },
  quality: { label: 'Quality', description: 'Prioritize thoroughness' },
}

export function getModelControlCapabilities(providerKey?: string, providerModelId?: string): ModelControlCapabilities {
  const key = (providerKey || '').toLowerCase()
  const model = (providerModelId || '').toLowerCase()

  const isReasoningModel =
    model.includes('qwen3') ||
    model.includes('deepseek') ||
    model.includes('claude') ||
    model.includes('gemini') ||
    model.includes('gpt-5') ||
    model.includes('gpt-6') ||
    model.includes('gpt-oss') ||
    model.includes('grok') ||
    model.includes('kimi') ||
    model.includes('glm') ||
    model.includes('nemotron') ||
    model.includes('reasoning') ||
    model.includes('minimax') ||
    model.includes('step-5') ||
    model.includes('muse')

  if (key === 'ollama') {
    return {
      supportsEffort: true,
      effortLevels: ['minimal', 'light', 'medium', 'high', 'maximum'],
      defaultEffort: 'light',
      supportsSpeed: true,
      defaultSpeed: 'balanced',
      supportsThinking: model.includes('qwen3.5') || model.includes('deepseek'),
    }
  }

  return {
    supportsEffort: true,
    effortLevels: ['minimal', 'light', 'medium', 'high', 'maximum'],
    defaultEffort: 'light',
    supportsSpeed: true,
    defaultSpeed: 'balanced',
    supportsThinking: isReasoningModel,
  }
}

export function resolveEffectiveOutputTokens(
  baseTokens: number,
  effort: EffortLevel = 'medium',
  speed: SpeedPreference = 'balanced',
  maxAllowed = 65536,
): number {
  const meta = EFFORT_LEVEL_META[effort] ?? EFFORT_LEVEL_META.medium
  let target = Math.max(meta.maxCap, Math.round(baseTokens * meta.tokenFactor))
  if (speed === 'fast') target = Math.round(target * 0.75)
  if (speed === 'quality') target = Math.round(target * 1.25)
  return Math.min(maxAllowed, Math.max(256, target))
}
