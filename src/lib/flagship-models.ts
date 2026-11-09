/** Curated product lineup, checked against official documentation on 2026-11-08. */
export const FLAGSHIP_MODELS = [
  { key: 'openai', label: 'OpenAI · GPT-6 Astra', modelId: 'gpt-6-astra' },
  { key: 'anthropic', label: 'Claude Fable 5.1', modelId: 'claude-fable-5-1' },
  // Temporary fallback explicitly approved by the user after Argon's free-tier quota refusal.
  { key: 'gemini', label: 'Gemini 3.5 Flash', modelId: 'gemini-3.5-flash' },
  { key: 'xai', label: 'Grok 4.7', modelId: 'grok-4.7' },
  { key: 'deepseek', label: 'DeepSeek V4 Pro', modelId: 'deepseek-v4-pro' },
] as const
export function isFlagshipModel(provider: string, modelId: string): boolean {
  return FLAGSHIP_MODELS.some((model) => model.key === provider && model.modelId === modelId)
}

/** Explicitly requested anonymous gateway; names describe the actual open model. */
export const GATEWAY_MODELS = [
  { key: 'freellmapi', label: 'Qwen 3.5 397B · FreeLLMAPI', modelId: 'qwen3.5-397b' },
  { key: 'freellmapi', label: 'Dots3 Note Preview · Free via Kilo', modelId: 'dots3-note-preview' },
] as const
export const MODEL_LINEUP = [...FLAGSHIP_MODELS, ...GATEWAY_MODELS] as const
export function isAllowedChatModel(provider: string, modelId: string): boolean {
  return MODEL_LINEUP.some((model) => model.key === provider && model.modelId === modelId)
}
/** Requires deliberate manual-chat selection and explicit per-request consent. */
export function requiresTrainingConsent(provider: string, modelId: string): boolean {
  return provider === 'freellmapi' && modelId === 'dots3-note-preview'
}
