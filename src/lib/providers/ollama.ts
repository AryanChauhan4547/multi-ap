import 'server-only'
import type { ChatInputMessage } from './types.ts'
import { consumeProviderEventStream } from './sse.ts'

/** Local-only endpoint; user input cannot redirect requests to other hosts. */
export class OllamaChatAdapter {
  readonly providerKey = 'ollama'
  async generateText(modelId: string, prompt: string, signal?: AbortSignal): Promise<string> {
    const response = await this.streamText(modelId, [{ role: 'user', content: prompt }], signal, 64, { reasoningEffort: 'none' })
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

  async streamText(
    modelId: string,
    messages: ChatInputMessage[],
    signal?: AbortSignal,
    maxOutputTokens = 1024,
    options?: { reasoningEffort?: 'none' | 'low' | 'medium' | 'high' },
  ): Promise<Response> {
    if (!Number.isSafeInteger(maxOutputTokens) || maxOutputTokens < 1 || maxOutputTokens > 8192) throw new Error('OLLAMA_INVALID_OUTPUT_LIMIT')
    const reasoningEffort = options?.reasoningEffort ?? 'none'
    const upstream = await fetch('http://127.0.0.1:11434/api/chat', {
      method: 'POST', redirect: 'error', cache: 'no-store',
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(120_000)]) : AbortSignal.timeout(120_000),
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        model: modelId,
        messages,
        think: reasoningEffort !== 'none',
        keep_alive: '10m',
        stream: true,
        options: { num_predict: maxOutputTokens },
      }),
    })
    if (!upstream.ok || !upstream.body) return upstream

    const encoder = new TextEncoder()
    const decoder = new TextDecoder()
    const reader = upstream.body.getReader()
    const sseStream = new ReadableStream<Uint8Array>({
      async pull(controller) {
        let buffer = ''
        while (true) {
          const { done, value } = await reader.read()
          if (done) {
            controller.enqueue(encoder.encode('data: [DONE]\n\n'))
            controller.close()
            return
          }
          buffer += decoder.decode(value, { stream: true })
          const lines = buffer.split('\n')
          buffer = lines.pop() ?? ''
          for (const line of lines) {
            const trimmed = line.trim()
            if (!trimmed) continue
            try {
              const chunk = JSON.parse(trimmed) as {
                message?: { content?: string; thinking?: string }
                done?: boolean
                prompt_eval_count?: number
                eval_count?: number
              }
              const delta: Record<string, string> = {}
              if (chunk.message?.content) delta.content = chunk.message.content
              if (chunk.message?.thinking) delta.reasoning_content = chunk.message.thinking
              if (Object.keys(delta).length > 0) {
                controller.enqueue(encoder.encode(`data: ${JSON.stringify({ choices: [{ delta }] })}\n\n`))
              }
              if (chunk.done) {
                const usage =
                  typeof chunk.prompt_eval_count === 'number' || typeof chunk.eval_count === 'number'
                    ? {
                        prompt_tokens: chunk.prompt_eval_count ?? 0,
                        completion_tokens: chunk.eval_count ?? 0,
                        total_tokens: (chunk.prompt_eval_count ?? 0) + (chunk.eval_count ?? 0),
                      }
                    : undefined
                controller.enqueue(
                  encoder.encode(
                    `data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: 'stop' }], ...(usage ? { usage } : {}) })}\n\n`,
                  ),
                )
              }
            } catch {
              // Ignore malformed partial NDJSON line
            }
          }
        }
      },
      cancel() {
        void reader.cancel()
      },
    })

    return new Response(sseStream, {
      status: 200,
      headers: { 'content-type': 'text/event-stream; charset=utf-8' },
    })
  }
}
