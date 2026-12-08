export type ModelCapability =
  | 'chat'
  | 'reasoning'
  | 'code'
  | 'image-generation'
  | 'embedding'
  | 'vision'
  | 'audio';

export type ModelProviderType = 'ollama' | 'openai' | 'anthropic' | 'gemini' | 'deepseek' | 'local-z-image' | 'custom';

export type WorkerType = 'local' | 'cloud-gpu';

export type WorkerStatus = 'idle' | 'busy' | 'offline';

export type JobStatus = 'queued' | 'claimed' | 'running' | 'completed' | 'failed' | 'cancelled';

export type JobType = 'chat' | 'image-generation';

export interface ModelInfo {
  id: string;
  name: string;
  provider: ModelProviderType;
  providerModelId: string;
  capabilities: ModelCapability[];
  contextWindow: number;
  maxOutputTokens: number;
  costPer1kInputTokens?: number;
  costPer1kOutputTokens?: number;
  workerId: string;
  status: 'available' | 'degraded' | 'unavailable';
  lastVerifiedAt: Date;
}

export interface WorkerInfo {
  id: string;
  name: string;
  type: WorkerType;
  capabilities: ModelCapability[];
  maxConcurrentJobs: number;
  activeJobs: number;
  status: WorkerStatus;
  ollamaModels: string[];
  zimageEnabled: boolean;
  systemInfo: {
    cpuCount: number;
    totalMemoryMb: number;
    platform: string;
    arch: string;
  };
  lastHeartbeatAt: Date;
  registeredAt: Date;
}

export interface JobPayload {
  jobId: string;
  type: JobType;
  payload: ChatJobPayload | ImageJobPayload;
  priority: number;
  timeoutMs: number;
  createdAt: Date;
  claimedAt?: Date;
  claimedBy?: string;
  startedAt?: Date;
  completedAt?: Date;
  status?: JobStatus;
  result?: unknown;
  error?: string;
}

export interface ChatJobPayload {
  modelId: string;
  messages: Array<{ role: 'user' | 'assistant' | 'system'; content: string }>;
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

export interface RouterConfig {
  jwtSecret: string;
  jobTimeoutMs: number;
  maxRetries: number;
  retryDelayMs: number;
  healthCheckIntervalMs: number;
  workerOfflineThresholdMs: number;
}

export interface ModelSelectionCriteria {
  capabilities: ModelCapability[];
  preferredProviders?: ModelProviderType[];
  maxCostPer1kTokens?: number;
  minContextWindow?: number;
  requireStreaming?: boolean;
  excludeWorkers?: string[];
}