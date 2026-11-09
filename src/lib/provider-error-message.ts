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
  return code
}
