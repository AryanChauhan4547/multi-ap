import 'server-only'
import type { ChatInputMessage, TextProviderAdapter } from './types.ts'
import { getProviderErrorCode } from './errors.ts'
import { consumeProviderEventStream } from './sse.ts'

const DEFAULT_BASE_URL = 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1'
const TIMEOUT_MS = 90_000

export function getDashScopeBaseUrl() {
  const configured = process.env.DASHSCOPE_BASE_URL?.trim() || DEFAULT_BASE_URL
  let url: URL
  try {
    url = new URL(configured)
  } catch {
    throw new Error('DASHSCOPE_BASE_URL_INVALID')
  }
  const allowedHost = url.hostname === 'dashscope.aliyuncs.com' ||
    url.hostname === 'dashscope-intl.aliyuncs.com' ||
    url.hostname === 'dashscope-us.aliyuncs.com' ||
    url.hostname.endsWith('.maas.aliyuncs.com')
  if (url.protocol !== 'https:' || !allowedHost || url.username || url.password || url.search || url.hash || url.pathname.replace(/\/$/, '') !== '/compatible-mode/v1') {
    throw new Error('DASHSCOPE_BASE_URL_INVALID')
  }
  return url.toString().replace(/\/$/, '')
}

export class AlibabaResponsesAdapter implements TextProviderAdapter {
  readonly providerKey = 'alibaba'
  private readonly apiKey: string

  constructor(apiKey = process.env.DASHSCOPE_API_KEY) {
    if (!apiKey) throw new Error('ALIBABA_NOT_CONFIGURED')
    this.apiKey = apiKey
  }

  private async request(body: Record<string, unknown>, signal?: AbortSignal): Promise<Response> {
    const timeout = AbortSignal.timeout(TIMEOUT_MS)
    const combined = signal ? AbortSignal.any([signal, timeout]) : timeout
    return fetch(`${getDashScopeBaseUrl()}/responses`, {
      method: 'POST',
      cache: 'no-store',
      redirect: 'error',
      signal: combined,
      headers: {
        authorization: `Bearer ${this.apiKey}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify(body),
    })
  }

  async streamText(modelId: string, messages: ChatInputMessage[], signal?: AbortSignal, maxOutputTokens = 1024): Promise<Response> {
    return this.request({
      model: modelId,
      input: messages.map(({ role, content }) => ({ role, content })),
      max_output_tokens: maxOutputTokens,
      stream: true,
    }, signal)
  }

  async generateText(modelId: string, prompt: string, signal?: AbortSignal): Promise<string> {
    const response = await this.streamText(modelId, [{ role: 'user', content: prompt }], signal, 32)
    if (!response.ok) throw new Error(await getProviderErrorCode(response, 'alibaba'))
    const result = await consumeProviderEventStream('alibaba', response, () => {})
    if (!result.text.trim()) throw new Error('ALIBABA_EMPTY_GENERATION')
    return result.text
  }
}
