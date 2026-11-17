import 'server-only'
import { spawn, spawnSync } from 'node:child_process'
import type { ChatInputMessage, ProviderStreamEvent, TextProviderAdapter } from './types.ts'

export class LlamaAdapter implements TextProviderAdapter {
  readonly providerKey = 'llama' as const

  private readonly command = process.env.LLAMA_BINARY_PATH?.trim() || 'ollama'

  private buildArgs(modelId: string, prompt: string): string[] {
    return ['run', modelId, '-p', prompt]
  }

  private buildStreamArgs(modelId: string, messages: ChatInputMessage[]): string[] {
    const prompt = messages.map(m => `[${m.role}] ${m.content}`).join('\n')
    return ['run', modelId, '-p', prompt]
  }

  async generateText(modelId: string, prompt: string, signal?: AbortSignal): Promise<string> {
    const args = this.buildArgs(modelId, prompt)
    const result = spawnSync(this.command, args, {
      encoding: 'utf8',
      maxBuffer: 32 * 1024 * 1024,
      env: { ...process.env },
      timeout: signal ? 30_000 : undefined,
    })
    if (signal?.aborted) throw new Error('LLAMA_ABORTED')
    if (result.error) throw result.error
    if (result.status !== 0) throw new Error(`LLAMA_EXIT_${result.status}`)
    return result.stdout.trim()
  }

  async streamText(
    modelId: string,
    messages: ChatInputMessage[],
    signal?: AbortSignal,
    _maxOutputTokens?: number,
  ): Promise<Response> {
    const args = this.buildStreamArgs(modelId, messages)
    const child = spawn(this.command, args, {
      env: { ...process.env },
      stdio: ['ignore', 'pipe', 'pipe'],
    })

    const encoder = new TextEncoder()
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        const onAbort = () => {
          child.kill('SIGTERM')
          controller.close()
        }
        signal?.addEventListener('abort', onAbort, { once: true })

        child.stdout.setEncoding('utf8')
        child.stdout.on('data', (chunk: string) => {
          const event: ProviderStreamEvent = { type: 'delta', text: chunk }
          controller.enqueue(encoder.encode(JSON.stringify(event) + '\n'))
        })
        child.stderr.on('data', (data: Buffer) => {
          console.error('[llama] stderr:', data.toString())
        })
        child.on('error', (err) => {
          controller.enqueue(
            encoder.encode(JSON.stringify({ type: 'error', code: 'LLAMA_SPAWN_ERROR' } as ProviderStreamEvent) + '\n'),
          )
          controller.close()
        })
        child.on('close', (code) => {
          signal?.removeEventListener('abort', onAbort)
          if (code !== 0 && code !== null) {
            controller.enqueue(
              encoder.encode(JSON.stringify({ type: 'error', code: 'LLAMA_EXIT_' + code } as ProviderStreamEvent) + '\n'),
            )
          } else {
            controller.enqueue(
              encoder.encode(JSON.stringify({ type: 'completed' } as ProviderStreamEvent) + '\n'),
            )
          }
          controller.close()
        })
      },
      cancel() {
        child.kill('SIGTERM')
      },
    })

    return new Response(stream, {
      headers: { 'Content-Type': 'text/event-stream' },
    })
  }
}