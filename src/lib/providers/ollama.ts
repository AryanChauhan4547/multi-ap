import 'server-only'
import type { ChatInputMessage } from './types.ts'
import { consumeProviderEventStream } from './sse.ts'

/** Local-only endpoint; user input cannot redirect requests to other hosts. */
export class OllamaChatAdapter {
  readonly providerKey = 'ollama'
  async generateText(modelId: string, prompt: string, signal?: AbortSignal): Promise<string> {
    const response = await this.streamText(modelId, [{ role: 'user', content: prompt }], signal, 32)
    if (!response.ok) throw new Error('OLLAMA_GENERATION_FAILED')
    return (await consumeProviderEventStream('ollama', response, () => {})).text
  }

  async rewritePrompt(modelId: string, messages: ChatInputMessage[], signal: AbortSignal): Promise<string> {
    const response = await fetch('http://127.0.0.1:11434/api/chat', {
      method: 'POST', redirect: 'error', cache: 'no-store', signal,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        model: modelId, messages, stream: false, think: false,
        options: { num_predict: 2048 },
      }),
    })
    if (!response.ok) throw new Error('OLLAMA_PROMPT_REWRITE_FAILED')
    const result = await response.json()
    if (typeof result.message?.content !== 'string' || result.done_reason === 'length') {
      throw new Error('OLLAMA_PROMPT_REWRITE_INCOMPLETE')
    }
    return result.message.content
  }

  async streamText(modelId: string, messages: ChatInputMessage[], signal?: AbortSignal, maxOutputTokens = 1024): Promise<Response> {
    if (!Number.isSafeInteger(maxOutputTokens) || maxOutputTokens < 1 || maxOutputTokens > 8192) throw new Error('OLLAMA_INVALID_OUTPUT_LIMIT')
    return fetch('http://127.0.0.1:11434/v1/chat/completions', {
      method: 'POST', redirect: 'error', cache: 'no-store',
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(120_000)]) : AbortSignal.timeout(120_000),
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ model: modelId, messages, max_tokens: maxOutputTokens, stream: true, stream_options: { include_usage: true } }),
    })
  }
}
