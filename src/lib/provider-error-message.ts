/** Explain sanitized provider codes without exposing upstream response bodies. */
export function providerErrorMessage(code: string): string {
  if (code.startsWith('FREELLMAPI_') && /429|RATE|COOLDOWN|EXHAUST|503|NO_AVAILABLE|NO_ELIGIBLE/.test(code)) return 'The free gateway is temporarily rate limited or has no available route. The anonymous OVH route permits two requests per minute per IP and model. Wait before retrying; free access remains limited.'
  if (code === 'GEMINI_UNAVAILABLE' || code === 'GEMINI_HTTP_503') return 'Google temporarily could not serve this Gemini request. Retry shortly; a service-unavailable response does not mean the file or message limit was exceeded.'
  if (['DEEPSEEK_HTTP_402', 'DEEPSEEK_INSUFFICIENT_BALANCE'].includes(code)) return 'DeepSeek rejected generation because the account has insufficient API balance. Add balance in the DeepSeek platform, then retry verification. A valid key alone does not provide funded generation access.'
  if (code === 'GEMINI_RESOURCE_EXHAUSTED') return 'Google blocked generation because the Gemini project/model quota is unavailable or exhausted. Check this model\'s request and token quotas in Google AI Studio. Listing models does not guarantee generation quota; changing keys in the same project does not increase it.'
  if (code === 'OPENAI_CREDIT_BALANCE_EXHAUSTED') return 'OpenAI API credit balance is exhausted for this key\'s organization. Add API credits in OpenAI billing, then retry the generation test. Saving a key or loading model names does not enable generation.'
  if (['OPENAI_INSUFFICIENT_QUOTA', 'OPENAI_BILLING_HARD_LIMIT_REACHED', 'OPENAI_ORGANIZATION_SPEND_LIMIT_EXCEEDED', 'OPENAI_PROJECT_SPEND_LIMIT_EXCEEDED'].includes(code)) {
    return 'OpenAI API credit or spending limit blocks this request. Check billing, available credit, and spending limits for the organization/project that owns this key, then retry verification. Saving a key or loading model names does not enable generation.'
  }
  if (code === 'OPENAI_INVALID_API_KEY') return 'OpenAI rejected this API key. Replace it with a valid OpenAI API key, then retry verification.'
  if (code.startsWith('POLLINATIONS_') && /402|BALANCE|INSUFFICIENT/.test(code)) {
    return 'Pollinations Pollen balance is $0.0000 for this key (HTTP 402). Complete a Quest or add balance at enter.pollinations.ai, or select Auto route / Cohere / Groq / Gemini / NVIDIA / OpenRouter.'
  }
  if (code.startsWith('CLOUDFLARE_') && /429|LIMIT|NEURON|QUOTA/.test(code)) {
    return 'Cloudflare Workers AI daily 10,000 Neurons free pool is exhausted (HTTP 429). Resets on Cloudflare daily cycle; switch to Auto route or any unbadged model.'
  }
  if (code.startsWith('OVHCLOUD_') && /429|RATE|LIMIT/.test(code)) {
    return 'OVHcloud anonymous endpoint hit its IP rate limit (HTTP 429). Switch to Auto route or Cohere / Groq / Gemini / NVIDIA / OpenRouter.'
  }
  if (code.startsWith('OPENROUTER_') && /429|RATE|LIMIT/.test(code)) {
    return 'OpenRouter free-tier rate limit reached (HTTP 429). Wait briefly or use Auto route / Cohere / Groq / Gemini / NVIDIA.'
  }
  if (code.startsWith('MISTRAL_') && /402|BUDGET|BILLING/.test(code)) {
    return 'Mistral API returned HTTP 402 (billing_no_api_budget_configured). Activate the Experiment plan/budget on console.mistral.ai.'
  }
  if (code.startsWith('SAMBANOVA_') && /402|PAYMENT|BALANCE/.test(code)) {
    return 'SambaNova Cloud returned HTTP 402 (balance_units: 0, payment method required on cloud.sambanova.ai).'
  }
  if ((code.startsWith('OLLAMA-CLOUD_') || code.startsWith('OLLAMA_CLOUD_')) && /402|CREDIT|PLAN/.test(code)) {
    return 'Ollama Cloud returned HTTP 402 (usage credits or subscription required at ollama.com/plans).'
  }
  return code
}
