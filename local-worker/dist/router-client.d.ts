export interface WorkerRegistration {
    workerId: string;
    name: string;
    type: 'local' | 'cloud-gpu';
    capabilities: string[];
    maxConcurrentJobs: number;
    ollamaModels: string[];
    zimageEnabled: boolean;
    systemInfo: {
        cpuCount: number;
        totalMemoryMb: number;
        platform: string;
        arch: string;
    };
}
export interface WorkerHeartbeat {
    workerId: string;
    status: 'idle' | 'busy' | 'offline';
    activeJobs: number;
    maxConcurrentJobs: number;
    ollamaReady: boolean;
    zimageReady: boolean;
    cpuUsage: number;
    memoryUsageMb: number;
    timestamp: string;
}
export interface JobPayload {
    jobId: string;
    type: 'chat' | 'image-generation';
    payload: ChatJobPayload | ImageJobPayload;
    priority: number;
    timeoutMs: number;
}
export interface ChatJobPayload {
    modelId: string;
    messages: Array<{
        role: 'user' | 'assistant' | 'system';
        content: string;
    }>;
    maxOutputTokens: number;
    temperature: number;
    stream: boolean;
    requestId: string;
    userId: string;
}
export interface ImageJobPayload {
    modelId: string;
    prompt: string;
    size: string;
    quality: 'standard' | 'hd';
    seed?: number;
    style?: 'natural' | 'vivid';
    requestId: string;
    userId: string;
}
export interface JobResult {
    jobId: string;
    status: 'completed' | 'failed';
    result?: unknown;
    error?: string;
    durationMs: number;
}
export declare class RouterClient {
    private client;
    private workerId;
    private jwtToken;
    private tokenExpiry;
    constructor();
    private getValidToken;
    private hmacSha256;
    register(registration: WorkerRegistration): Promise<boolean>;
    sendHeartbeat(heartbeat: WorkerHeartbeat): Promise<boolean>;
    pollJobs(): Promise<JobPayload[]>;
    claimJob(jobId: string): Promise<boolean>;
    submitResult(result: JobResult): Promise<boolean>;
    unregister(): Promise<void>;
}
//# sourceMappingURL=router-client.d.ts.map