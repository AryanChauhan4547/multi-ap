export interface ImageGenerationInput {
    prompt: string;
    size?: string;
    quality?: 'standard' | 'hd';
    seed?: number;
    style?: 'natural' | 'vivid';
    modelId?: string;
    n?: number;
    onProgress?: (progress: {
        progress: number;
        message: string;
    }) => void;
}
export interface ImageGenerationResult {
    urls: string[];
}
export declare class ZImageAdapter {
    private root;
    private modelId;
    private supportedSizes;
    private maxConcurrent;
    private timeoutMs;
    private activeGenerations;
    constructor();
    checkHealth(): Promise<boolean>;
    getMaxConcurrent(): number;
    getActiveGenerations(): number;
    generateImage(input: ImageGenerationInput, signal?: AbortSignal): Promise<ImageGenerationResult>;
}
//# sourceMappingURL=zimage.d.ts.map