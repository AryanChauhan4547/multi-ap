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
export declare class OllamaAdapter {
    private baseUrl;
    private models;
    constructor();
    checkHealth(): Promise<boolean>;
    listModels(): Promise<string[]>;
    getModelInfo(modelId: string): {
        contextWindow: number;
        maxOutputTokens: number;
    } | undefined;
    chat(options: ChatOptions): Promise<ChatResponse>;
    streamChat(options: ChatOptions): AsyncGenerator<StreamChunk>;
}
//# sourceMappingURL=ollama.d.ts.map