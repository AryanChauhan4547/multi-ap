import { getConfig } from '../config.js';
import { logger } from '../logger.js';

export interface ChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

export interface ChatOptions {
  model: string;
  messages: ChatMessage[];
  stream?: boolean;
  maxTokens?: number;
  temperature?: number;
  signal?: AbortSignal;
}

export interface ChatResponse {
  text: string;
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
}

export interface StreamChunk {
  content?: string;
  thinking?: string;
  done: boolean;
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
}

export class OllamaAdapter {
  private baseUrl: string;
  private models: Map<string, { contextWindow: number; maxOutputTokens: number }>;

  constructor() {
    const config = getConfig();
    this.baseUrl = config.ollama.baseUrl;
    this.models = new Map();
    for (const model of config.ollama.models) {
      this.models.set(model.id, {
        contextWindow: model.contextWindow,
        maxOutputTokens: model.maxOutputTokens,
      });
    }
  }

  async checkHealth(): Promise<boolean> {
    try {
      const response = await fetch(`${this.baseUrl}/api/tags`, {
        method: 'GET',
        signal: AbortSignal.timeout(5000),
      });
      return response.ok;
    } catch {
      return false;
    }
  }

  async listModels(): Promise<string[]> {
    try {
      const response = await fetch(`${this.baseUrl}/api/tags`, {
        method: 'GET',
        signal: AbortSignal.timeout(5000),
      });
      if (!response.ok) return [];
      const data = await response.json() as any;
      return data.models?.map((m: { name: string }) => m.name) ?? [];
    } catch {
      return [];
    }
  }

  getModelInfo(modelId: string) {
    return this.models.get(modelId);
  }

  async chat(options: ChatOptions): Promise<ChatResponse> {
    const { model, messages, maxTokens, temperature = 0.7, signal } = options;
    const modelInfo = this.getModelInfo(model);
    const maxOutputTokens = maxTokens ?? modelInfo?.maxOutputTokens ?? 4096;

    const response = await fetch(`${this.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(120000)]) : AbortSignal.timeout(120000),
      body: JSON.stringify({
        model,
        messages,
        stream: false,
        options: {
          num_predict: maxOutputTokens,
          temperature,
        },
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Ollama chat failed: ${error}`);
    }

    const data = await response.json() as any;
    return {
      text: data.message?.content ?? '',
      usage: data.prompt_eval_count && data.eval_count
        ? {
            promptTokens: data.prompt_eval_count,
            completionTokens: data.eval_count,
            totalTokens: data.prompt_eval_count + data.eval_count,
          }
        : undefined,
    };
  }

  async *streamChat(options: ChatOptions): AsyncGenerator<StreamChunk> {
    const { model, messages, maxTokens, temperature = 0.7, signal } = options;
    const modelInfo = this.getModelInfo(model);
    const maxOutputTokens = maxTokens ?? modelInfo?.maxOutputTokens ?? 4096;

    const response = await fetch(`${this.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(120000)]) : AbortSignal.timeout(120000),
      body: JSON.stringify({
        model,
        messages,
        stream: true,
        options: {
          num_predict: maxOutputTokens,
          temperature,
        },
      }),
    });

    if (!response.ok || !response.body) {
      throw new Error(`Ollama stream failed: ${response.statusText}`);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;

          try {
            const chunk = JSON.parse(trimmed);
            yield {
              content: chunk.message?.content,
              thinking: chunk.message?.thinking,
              done: chunk.done ?? false,
              usage: chunk.prompt_eval_count && chunk.eval_count
                ? {
                    promptTokens: chunk.prompt_eval_count,
                    completionTokens: chunk.eval_count,
                    totalTokens: chunk.prompt_eval_count + chunk.eval_count,
                  }
                : undefined,
            };
          } catch {
            // Ignore malformed lines
          }
        }
      }
    } finally {
      reader.releaseLock();
    }
  }
}