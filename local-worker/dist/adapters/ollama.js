import { getConfig } from '../config.js';
export class OllamaAdapter {
    baseUrl;
    models;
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
    async checkHealth() {
        try {
            const response = await fetch(`${this.baseUrl}/api/tags`, {
                method: 'GET',
                signal: AbortSignal.timeout(5000),
            });
            return response.ok;
        }
        catch {
            return false;
        }
    }
    async listModels() {
        try {
            const response = await fetch(`${this.baseUrl}/api/tags`, {
                method: 'GET',
                signal: AbortSignal.timeout(5000),
            });
            if (!response.ok)
                return [];
            const data = await response.json();
            return data.models?.map((m) => m.name) ?? [];
        }
        catch {
            return [];
        }
    }
    getModelInfo(modelId) {
        return this.models.get(modelId);
    }
    async chat(options) {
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
        const data = await response.json();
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
    async *streamChat(options) {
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
                if (done)
                    break;
                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split('\n');
                buffer = lines.pop() ?? '';
                for (const line of lines) {
                    const trimmed = line.trim();
                    if (!trimmed)
                        continue;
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
                    }
                    catch {
                        // Ignore malformed lines
                    }
                }
            }
        }
        finally {
            reader.releaseLock();
        }
    }
}
//# sourceMappingURL=ollama.js.map