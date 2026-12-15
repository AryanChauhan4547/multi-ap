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
  { key: 'gemini', label: 'Gemini 3 Flash Preview', modelId: 'gemini-3-flash-preview' },
  { key: 'gemini', label: 'Gemini 3.5 Flash Lite', modelId: 'gemini-3.5-flash-lite' },
  { key: 'gemini', label: 'Gemini 3.1 Flash Lite', modelId: 'gemini-3.1-flash-lite' },
  { key: 'gemini', label: 'Gemini Flash-Lite Latest', modelId: 'gemini-flash-lite-latest' },
  { key: 'groq', label: 'Groq · GPT-OSS 120B', modelId: 'openai/gpt-oss-120b' },
  { key: 'groq', label: 'Groq · GPT-OSS 20B', modelId: 'openai/gpt-oss-20b' },
  { key: 'groq', label: 'Groq · Qwen 3.8 27B', modelId: 'qwen/qwen3.8-27b' },
  { key: 'groq', label: 'Groq · GPT-OSS Safeguard 20B', modelId: 'openai/gpt-oss-safeguard-20b' },
  { key: 'openrouter', label: 'OpenRouter · Nemotron 3 Ultra 550B', modelId: 'nvidia/nemotron-3-ultra-550b-a55b:free' },
  { key: 'openrouter', label: 'OpenRouter · Nemotron 3.5 Lightning', modelId: 'nvidia/nemotron-3.5-lightning:free' },
  { key: 'openrouter', label: 'OpenRouter · Meta Muse Ember 1.1', modelId: 'meta/muse-ember-1.1:free' },
  { key: 'openrouter', label: 'OpenRouter · Recursive Flint 1.1', modelId: 'recursive/flint-v1.1:free' },
  { key: 'nvidia', label: 'NVIDIA · Nemotron 3 Ultra 550B', modelId: 'nvidia/nemotron-3-ultra-550b-a55b' },
  { key: 'nvidia', label: 'NVIDIA · Nemotron 3.5 Lightning 30B', modelId: 'nvidia/nemotron-3.5-lightning-30b-a3b' },
  { key: 'cohere', label: 'Cohere · Command A', modelId: 'command-a-03-2025' },
  { key: 'cohere', label: 'Cohere · Command R+', modelId: 'command-r-plus-08-2024' },
  { key: 'cohere', label: 'Cohere · Aya Expanse 32B', modelId: 'c4ai-aya-expanse-32b' },
  { key: 'sambanova', label: 'SambaNova · Gemma 4 31B', modelId: 'gemma-4-31B-it' },
  { key: 'sambanova', label: 'SambaNova · GPT-OSS 120B', modelId: 'gpt-oss-120b' },
  { key: 'mistral', label: 'Mistral · Medium 3.5', modelId: 'mistral-medium-latest' },
  { key: 'mistral', label: 'Mistral · Codestral', modelId: 'codestral-latest' },
  { key: 'ollama-cloud', label: 'Ollama Cloud · DeepSeek V4.1 Flash', modelId: 'deepseek-v4.1-flash' },
  { key: 'ollama-cloud', label: 'Ollama Cloud · Kimi K3.1 Pro', modelId: 'kimi-k3.1-pro' },
  { key: 'cloudflare', label: 'Cloudflare · Llama 3.3 70B', modelId: '@cf/meta/llama-3.3-70b-instruct-fp8-fast' },
  { key: 'gemini', label: 'Gemma 4 26B', modelId: 'gemma-4-26b-a4b-it' },
  { key: 'gemini', label: 'Gemini 3.1 Flash Lite Preview', modelId: 'gemini-3.1-flash-lite-preview' },
  { key: 'gemini', label: 'Gemini 3.5 Flash', modelId: 'gemini-3.5-flash' },
  { key: 'gemini', label: 'Gemini 3.6 Flash', modelId: 'gemini-3.6-flash' },
  { key: 'openrouter', label: 'OpenRouter · Nemotron 3.5 Super VL', modelId: 'nvidia/nemotron-3.5-super-vl:free' },
  { key: 'openrouter', label: 'OpenRouter · Nemotron 3 Nano Omni', modelId: 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free' },
  { key: 'openrouter', label: 'OpenRouter · Liquid LFM 3 1.7B', modelId: 'liquid/lfm-3-1.7b:free' },
  { key: 'nvidia', label: 'NVIDIA · MiniMax M3.1 Flash', modelId: 'minimaxai/minimax-m3.1-flash' },
  { key: 'nvidia', label: 'NVIDIA · Nemotron 3 Nano Omni', modelId: 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning' },
  { key: 'nvidia', label: 'NVIDIA · Nemotron 3.5 Super VL 120B', modelId: 'nvidia/nemotron-3.5-super-vl-120b-a12b' },
  { key: 'nvidia', label: 'NVIDIA · Laguna XS 2.1', modelId: 'poolside/laguna-xs-2.1' },
  { key: 'nvidia', label: 'NVIDIA · Step 5 Preview', modelId: 'stepfun-ai/step-5-preview' },
  { key: 'nvidia', label: 'NVIDIA · Inkling 2 Mini', modelId: 'thinkingmachines/inkling-2-mini' },
  { key: 'nvidia', label: 'NVIDIA · Inkling 2 Small', modelId: 'thinkingmachines/inkling-2-small' },
  { key: 'cohere', label: 'Cohere · Command A Plus', modelId: 'command-a-plus-05-2026' },
  { key: 'cohere', label: 'Cohere · Command A Reasoning', modelId: 'command-a-reasoning-08-2025' },
  { key: 'cohere', label: 'Cohere · Command R', modelId: 'command-r-08-2024' },
  { key: 'cohere', label: 'Cohere · Command R7B', modelId: 'command-r7b-12-2024' },
  { key: 'nvidia', label: 'NVIDIA · Riva Translate 4B V2', modelId: 'nvidia/riva-translate-4b-instruct-v2' },
  { key: 'openrouter', label: 'OpenRouter · Recursive Flint Latest', modelId: '~recursive/flint-latest:free' },
  { key: 'openrouter', label: 'OpenRouter · Smart Router', modelId: 'openrouter/free' },
  { key: 'cohere', label: 'Cohere · Aya Vision 32B', modelId: 'c4ai-aya-vision-32b' },
  { key: 'cohere', label: 'Cohere · Command A Vision', modelId: 'command-a-vision-07-2025' },
  { key: 'cohere', label: 'Cohere · Command A Translate', modelId: 'command-a-translate-08-2025' },
  { key: 'cohere', label: 'Cohere · Command R7B Arabic', modelId: 'command-r7b-arabic-02-2025' },
  { key: 'cohere', label: 'Cohere · North Mini Code 1.0', modelId: 'north-mini-code-1.0' },
  { key: 'cohere', label: 'Cohere · North Small Translate 1.0', modelId: 'north-small-translate-1.0' },
  { key: 'cohere', label: 'Cohere · Tiny Aya Global', modelId: 'tiny-aya-global' },
  { key: 'cohere', label: 'Cohere · Tiny Aya Earth', modelId: 'tiny-aya-earth' },
  { key: 'cohere', label: 'Cohere · Tiny Aya Fire', modelId: 'tiny-aya-fire' },
  { key: 'cohere', label: 'Cohere · Tiny Aya Water', modelId: 'tiny-aya-water' },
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
