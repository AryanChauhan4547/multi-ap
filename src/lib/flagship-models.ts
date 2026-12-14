/** Curated product lineup, checked against official documentation on 2026-11-22. */
export const FLAGSHIP_MODELS = [
  { key: 'openai', label: 'OpenAI · GPT-6.2 Astra', modelId: 'gpt-6.2-astra' },
  { key: 'anthropic', label: 'Claude Fable 5.2', modelId: 'claude-fable-5-2' },
  { key: 'gemini', label: 'Gemini 4 Argon', modelId: 'gemini-4-argon' },
  { key: 'deepseek', label: 'DeepSeek V4 Pro', modelId: 'deepseek-v4-pro' },
] as const
export function isFlagshipModel(provider: string, modelId: string): boolean {
  return FLAGSHIP_MODELS.some((model) => model.key === provider && model.modelId === modelId)
}

export const FREE_TIER_MODELS = [
  { key: 'gemini', label: 'Gemini 3 Flash Preview · Free', modelId: 'gemini-3-flash-preview' },
  { key: 'gemini', label: 'Gemini 3.5 Flash Lite · Free', modelId: 'gemini-3.5-flash-lite' },
  { key: 'gemini', label: 'Gemini 3.1 Flash Lite · Free', modelId: 'gemini-3.1-flash-lite' },
  { key: 'gemini', label: 'Gemini Flash-Lite Latest · Free', modelId: 'gemini-flash-lite-latest' },
  { key: 'groq', label: 'Groq · GPT-OSS 120B (Free)', modelId: 'openai/gpt-oss-120b' },
  { key: 'groq', label: 'Groq · GPT-OSS 20B (Free)', modelId: 'openai/gpt-oss-20b' },
  { key: 'groq', label: 'Groq · Qwen 3.8 27B (Free)', modelId: 'qwen/qwen3.8-27b' },
  { key: 'groq', label: 'Groq · GPT-OSS Safeguard 20B (Free)', modelId: 'openai/gpt-oss-safeguard-20b' },
] as const

export const MODEL_LINEUP = [
  ...FLAGSHIP_MODELS,
  ...FREE_TIER_MODELS,
  { key: 'ollama', label: 'Qwen 3.5 4B · Local', modelId: 'qwen3.5:4b' },
] as const

export function isAllowedChatModel(provider: string, modelId: string): boolean {
  return MODEL_LINEUP.some(model => model.key === provider && model.modelId === modelId)
}

export function requiresTrainingConsent(_provider: string, _modelId: string): boolean {
  return false
}
