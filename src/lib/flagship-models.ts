/** Curated product lineup, checked against official documentation on 2026-11-22. */
export const FLAGSHIP_MODELS = [
  { key: 'openai', label: 'OpenAI · GPT-6.2 Astra', modelId: 'gpt-6.2-astra' },
  { key: 'anthropic', label: 'Claude Fable 5.2', modelId: 'claude-fable-5-2' },
  { key: 'gemini', label: 'Gemini 4 Argon', modelId: 'gemini-4-argon' },
  { key: 'xai', label: 'Grok 4.7', modelId: 'grok-4.7' },
  { key: 'deepseek', label: 'DeepSeek V4 Pro', modelId: 'deepseek-v4-pro' },
  { key: 'replicate', label: 'LTX-2.5 Fast', modelId: 'lightricks/ltx-2.5-fast' },
] as const
export function isFlagshipModel(provider: string, modelId: string): boolean {
  return FLAGSHIP_MODELS.some((model) => model.key === provider && model.modelId === modelId)
}

export const MODEL_LINEUP = [
  ...FLAGSHIP_MODELS,
  { key: 'freellmapi', label: 'Qwen 3.5 9B · Free', modelId: 'qwen3.5-9b' },
  { key: 'freellmapi', label: 'Qwen 3.5 4B · Free', modelId: 'qwen3.5-4b' },
] as const

export function isAllowedChatModel(provider: string, modelId: string): boolean {
  // Allow all MeshAPI models (they're dynamically discovered)
  if (provider === 'meshapi') return true
  return MODEL_LINEUP.some(model => model.key === provider && model.modelId === modelId)
}

// Require consent by default for any future FreeLLMAPI route.
export function requiresTrainingConsent(provider: string, modelId: string): boolean {
  return provider === 'freellmapi' && modelId !== 'qwen3.5-397b'
}
