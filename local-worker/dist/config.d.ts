interface OllamaModelConfig {
    id: string;
    name: string;
    contextWindow: number;
    maxOutputTokens: number;
    capabilities: string[];
}
interface ZImageConfig {
    enabled: boolean;
    modelId: string;
    supportedSizes: string[];
    maxConcurrent: number;
    timeoutMs: number;
}
interface OllamaConfig {
    baseUrl: string;
    enabled: boolean;
    models: OllamaModelConfig[];
}
interface RouterConfig {
    url: string;
    apiPath: string;
    jwtSecret: string;
    mtlsCertPath: string;
    mtlsKeyPath: string;
}
interface WorkerConfig {
    id: string;
    name: string;
    type: 'local' | 'cloud-gpu';
    capabilities: string[];
    maxConcurrentJobs: number;
    heartbeatIntervalMs: number;
    jobPollIntervalMs: number;
}
interface LoggingConfig {
    level: 'debug' | 'info' | 'warn' | 'error';
    format: 'json' | 'text';
}
export interface Config {
    worker: WorkerConfig;
    router: RouterConfig;
    ollama: OllamaConfig;
    zimage: ZImageConfig;
    logging: LoggingConfig;
}
export declare function loadConfig(): Promise<Config>;
export declare function getConfig(): Config;
export {};
//# sourceMappingURL=config.d.ts.map