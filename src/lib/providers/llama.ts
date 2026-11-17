import 'server-only'
import { spawn, spawnSync } from 'node:child_process'
import type { ChatInputMessage, ProviderStreamEvent, TextProviderAdapter } from './types.ts'

/** Allowed characters in a model identifier. Rejects anything that could be interpreted as a flag. */
const VALID_MODEL_ID = /^[A-Za-z0-9._:\/][A-Za-z0-9._:\/-]{0,127}$/

export class LlamaAdapter implements TextProviderAdapter {
  readonly providerKey = 'llama' as const

  private readonly command = process.env.LLAMA_BINARY_PATH?.trim() || 'ollama'

  private buildArgs(modelId: string): string[] {
    if (!VALID_MODEL_ID.test(modelId)) throw new Error('INVALID_MODEL_ID')
    // `--` terminates option parsing so a malicious modelId cannot smuggle flags.
    return ['run', '--', modelId]
  }

  private buildPrompt(messages: ChatInputMessage[]): string {
    return messages.map(m => `[${m.role}] ${m.content}`).join('\n')
  }

  async generateText(modelId: string, prompt: string, signal?: AbortSignal): Promise<string> {
    const args = this.buildArgs(modelId)
    const result = spawnSync(this.command, args, {
      encoding: 'utf8',
      maxBuffer: 32 * 1024 * 1024,
      env: { ...process.env },
      timeout: signal ? 30_000 : undefined,
      input: prompt,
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
    const args = this.buildArgs(modelId)
    const prompt = this.buildPrompt(messages)
    const child = spawn(this.command, args, {
      env: { ...process.env },
      stdio: ['pipe', 'pipe', 'pipe'],
    })

    const encoder = new TextEncoder()
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        const onAbort = () => {
          child.kill('SIGTERM')
          controller.close()
        }
        signal?.addEventListener('abort', onAbort, { once: true })

        // Write the prompt to stdin so it can never be interpreted as an argv flag.
        child.stdin.end(prompt)

        child.stdout.setEncoding('utf8')
        child.stdout.on('data', (chunk: string) => {
          const event: ProviderStreamEvent = { type: 'delta', text: chunk }
          controller.enqueue(encoder.encode(JSON.stringify(event) + '\n'))
        })
        child.stderr.on('data', (data: Buffer) => {
          console.error('[llama] stderr:', data.toString())
        })
        child.stdin.on('error', (err) => {
          controller.enqueue(
            encoder.encode(JSON.stringify({ type: 'error', code: 'LLAMA_STDIN_ERROR' } as ProviderStreamEvent) + '\n'),
          )
          controller.close()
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