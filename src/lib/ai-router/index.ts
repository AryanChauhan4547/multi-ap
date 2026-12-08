import { PrismaClient } from '../../generated/prisma/client.ts';
import {
  ModelRegistry,
} from './model-registry';
import {
  WorkerRegistry,
} from './worker-registry';
import {
  JobQueue,
} from './job-queue';
import {
  ModelInfo,
  WorkerInfo,
  JobPayload,
  JobResult,
  JobType,
  ModelCapability,
  ModelSelectionCriteria,
  ChatJobPayload,
  ImageJobPayload,
  RouterConfig,
  WorkerStatus,
} from './types';
import { getPrisma } from '@/lib/prisma';

export class AIRouter {
  private prisma: PrismaClient;
  public modelRegistry: ModelRegistry;
  public workerRegistry: WorkerRegistry;
  public jobQueue: JobQueue;
  private config: RouterConfig;
  private cleanupInterval: NodeJS.Timeout | null = null;
  private healthCheckInterval: NodeJS.Timeout | null = null;

  constructor(config?: Partial<RouterConfig>, prisma?: PrismaClient) {
    this.prisma = prisma ?? getPrisma();
    this.modelRegistry = new ModelRegistry(this.prisma);
    this.workerRegistry = new WorkerRegistry(this.prisma);
    this.jobQueue = new JobQueue(this.prisma);
    this.config = {
      jwtSecret: process.env.AI_ROUTER_JWT_SECRET ?? 'default-secret-change-in-production',
      jobTimeoutMs: 300000,
      maxRetries: 3,
      retryDelayMs: 5000,
      healthCheckIntervalMs: 60000,
      workerOfflineThresholdMs: 120000,
      ...config,
    };
  }

  async initialize(): Promise<void> {
    // Register local models from Ollama and Z-Image
    await this.registerLocalModels();

    // Start background tasks
    this.startCleanupTask();
    this.startHealthChecks();

    console.log('AI Router initialized');
  }

  private async registerLocalModels(): Promise<void> {
    // Register Ollama models
    const ollamaModels = [
      { id: 'ollama:llama3.1:8b', name: 'Llama 3.1 8B', provider: 'ollama' as const, providerModelId: 'llama3.1:8b', capabilities: ['chat', 'reasoning'] as ModelCapability[], contextWindow: 128000, maxOutputTokens: 8192, costPer1kInputTokens: 0, costPer1kOutputTokens: 0, workerId: 'mac-worker-01', status: 'available' as const },
      { id: 'ollama:llama3.1:70b', name: 'Llama 3.1 70B', provider: 'ollama' as const, providerModelId: 'llama3.1:70b', capabilities: ['chat', 'reasoning'] as ModelCapability[], contextWindow: 128000, maxOutputTokens: 8192, costPer1kInputTokens: 0, costPer1kOutputTokens: 0, workerId: 'mac-worker-01', status: 'available' as const },
      { id: 'ollama:qwen2.5:7b', name: 'Qwen 2.5 7B', provider: 'ollama' as const, providerModelId: 'qwen2.5:7b', capabilities: ['chat'] as ModelCapability[], contextWindow: 32768, maxOutputTokens: 8192, costPer1kInputTokens: 0, costPer1kOutputTokens: 0, workerId: 'mac-worker-01', status: 'available' as const },
      { id: 'ollama:qwen2.5:32b', name: 'Qwen 2.5 32B', provider: 'ollama' as const, providerModelId: 'qwen2.5:32b', capabilities: ['chat', 'reasoning'] as ModelCapability[], contextWindow: 32768, maxOutputTokens: 8192, costPer1kInputTokens: 0, costPer1kOutputTokens: 0, workerId: 'mac-worker-01', status: 'available' as const },
      { id: 'ollama:phi3:14b', name: 'Phi-3 14B', provider: 'ollama' as const, providerModelId: 'phi3:14b', capabilities: ['chat', 'reasoning'] as ModelCapability[], contextWindow: 128000, maxOutputTokens: 8192, costPer1kInputTokens: 0, costPer1kOutputTokens: 0, workerId: 'mac-worker-01', status: 'available' as const },
      { id: 'ollama:mistral:7b', name: 'Mistral 7B', provider: 'ollama' as const, providerModelId: 'mistral:7b', capabilities: ['chat'] as ModelCapability[], contextWindow: 32768, maxOutputTokens: 8192, costPer1kInputTokens: 0, costPer1kOutputTokens: 0, workerId: 'mac-worker-01', status: 'available' as const },
      { id: 'ollama:codellama:13b', name: 'CodeLlama 13B', provider: 'ollama' as const, providerModelId: 'codellama:13b', capabilities: ['chat', 'code'] as ModelCapability[], contextWindow: 16384, maxOutputTokens: 8192, costPer1kInputTokens: 0, costPer1kOutputTokens: 0, workerId: 'mac-worker-01', status: 'available' as const },
      { id: 'ollama:deepseek-coder:6.7b', name: 'DeepSeek Coder 6.7B', provider: 'ollama' as const, providerModelId: 'deepseek-coder:6.7b', capabilities: ['chat', 'code'] as ModelCapability[], contextWindow: 16384, maxOutputTokens: 8192, costPer1kInputTokens: 0, costPer1kOutputTokens: 0, workerId: 'mac-worker-01', status: 'available' as const },
    ];

    for (const model of ollamaModels) {
      await this.modelRegistry.registerModel(model);
    }

    // Register Z-Image model
    await this.modelRegistry.registerModel({
      id: 'local-z-image:z-image-turbo-q4',
      name: 'Z-Image Turbo (Local)',
      provider: 'local-z-image',
      providerModelId: 'z-image-turbo-q4',
      capabilities: ['image-generation'],
      contextWindow: 0,
      maxOutputTokens: 0,
      costPer1kInputTokens: 0,
      costPer1kOutputTokens: 0,
      workerId: 'mac-worker-01',
      status: 'available',
    });
  }

  // Model selection with failover
  async selectModel(criteria: ModelSelectionCriteria): Promise<ModelInfo | null> {
    // Try primary selection
    let model = await this.modelRegistry.selectBestModel(criteria);

    // If no model found, try without preferred providers
    if (!model && criteria.preferredProviders?.length) {
      model = await this.modelRegistry.selectBestModel({
        ...criteria,
        preferredProviders: undefined,
      });
    }

    // If still no model, try with relaxed criteria
    if (!model) {
      model = await this.modelRegistry.selectBestModel({
        capabilities: criteria.capabilities,
        minContextWindow: criteria.minContextWindow,
      });
    }

    return model;
  }

  // Execute a chat job with automatic failover
  async executeChatJob(
    jobPayload: { type: 'chat'; payload: ChatJobPayload },
    criteria: ModelSelectionCriteria
  ): Promise<{ result: unknown; model: ModelInfo; worker: WorkerInfo }> {
    if (jobPayload.type !== 'chat') {
      throw new Error('Invalid payload type for chat job');
    }

    const chatPayload = jobPayload.payload;
    const maxRetries = this.config.maxRetries;
    let lastError: Error | null = null;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      // Select model (exclude workers that failed previously)
      const excludeWorkers = attempt > 0 ? [chatPayload.modelId].filter(Boolean) as string[] : undefined;
      const model = await this.selectModel({
        ...criteria,
        excludeWorkers,
      });

      if (!model) {
        throw new Error('No suitable model available');
      }

      // Find available worker for this model
      const workers = await this.workerRegistry.getAvailableWorkers(criteria.capabilities);
      const worker = workers.find((w) => w.id === model.workerId);

      if (!worker) {
        // Mark model as degraded and retry
        await this.modelRegistry.updateModelStatus(model.id, 'degraded');
        lastError = new Error(`No available worker for model ${model.id}`);
        continue;
      }

      try {
        // Enqueue job
        const job = await this.jobQueue.enqueueJob('chat', chatPayload, {
          priority: criteria.maxCostPer1kTokens ? 10 : 0, // Higher priority for free models
        });

        // Claim and start job
        await this.jobQueue.claimJob(job.jobId, worker.id);
        await this.jobQueue.startJob(job.jobId);

        // Update worker status
        await this.workerRegistry.updateHeartbeat(worker.id, {
          status: 'busy',
          activeJobs: worker.activeJobs + 1,
        });

        // In a real implementation, the worker would process this job
        // and submit the result. Here we return the job info for the worker to pick up.
        return {
          result: { jobId: job.jobId, status: 'queued' },
          model,
          worker,
        };
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
        await this.modelRegistry.updateModelStatus(model.id, 'degraded');
      }
    }

    throw lastError ?? new Error('All model selection attempts failed');
  }

  // Execute an image generation job with automatic failover
  async executeImageJob(
    jobPayload: { type: 'image-generation'; payload: ImageJobPayload },
    criteria: ModelSelectionCriteria
  ): Promise<{ result: unknown; model: ModelInfo; worker: WorkerInfo }> {
    if (jobPayload.type !== 'image-generation') {
      throw new Error('Invalid payload type for image job');
    }

    const imagePayload = jobPayload.payload;
    const maxRetries = this.config.maxRetries;
    let lastError: Error | null = null;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      const model = await this.selectModel({
        ...criteria,
        capabilities: ['image-generation'],
      });

      if (!model) {
        throw new Error('No image generation model available');
      }

      const workers = await this.workerRegistry.getAvailableWorkers(['image-generation']);
      const worker = workers.find((w) => w.id === model.workerId && w.zimageEnabled);

      if (!worker) {
        await this.modelRegistry.updateModelStatus(model.id, 'degraded');
        lastError = new Error(`No available worker for image model ${model.id}`);
        continue;
      }

      try {
        const job = await this.jobQueue.enqueueJob('image-generation', imagePayload, {
          priority: 10,
        });

        await this.jobQueue.claimJob(job.jobId, worker.id);
        await this.jobQueue.startJob(job.jobId);

        await this.workerRegistry.updateHeartbeat(worker.id, {
          status: 'busy',
          activeJobs: worker.activeJobs + 1,
        });

        return {
          result: { jobId: job.jobId, status: 'queued' },
          model,
          worker,
        };
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
        await this.modelRegistry.updateModelStatus(model.id, 'degraded');
      }
    }

    throw lastError ?? new Error('All image model selection attempts failed');
  }

  // Handle job completion from worker
  async handleJobResult(result: JobResult, workerId?: string): Promise<void> {
    const job = await this.jobQueue.getJob(result.jobId);
    if (!job) return;

    if (result.status === 'completed') {
      await this.jobQueue.completeJob(result.jobId, result.result, workerId);
    } else {
      await this.jobQueue.failJob(result.jobId, result.error ?? 'Unknown error', workerId);
    }

    // Update worker status
    if (job.claimedBy) {
      const worker = await this.workerRegistry.getWorker(job.claimedBy);
      if (worker) {
        await this.workerRegistry.updateHeartbeat(worker.id, {
          status: worker.activeJobs > 1 ? 'busy' : 'idle',
          activeJobs: Math.max(0, worker.activeJobs - 1),
        });
      }
    }
  }

  // Worker registration endpoint
  async registerWorker(worker: Omit<WorkerInfo, 'lastHeartbeatAt' | 'registeredAt'>): Promise<WorkerInfo> {
    const registered = await this.workerRegistry.registerWorker(worker);

    // Register models for this worker
    for (const modelId of worker.ollamaModels) {
      await this.modelRegistry.registerModel({
        id: `ollama:${modelId}`,
        name: modelId,
        provider: 'ollama',
        providerModelId: modelId,
        capabilities: ['chat'],
        contextWindow: 32768,
        maxOutputTokens: 8192,
        costPer1kInputTokens: 0,
        costPer1kOutputTokens: 0,
        workerId: worker.id,
        status: 'available',
      });
    }

    if (worker.zimageEnabled) {
      await this.modelRegistry.registerModel({
        id: `local-z-image:z-image-turbo-q4`,
        name: 'Z-Image Turbo (Local)',
        provider: 'local-z-image',
        providerModelId: 'z-image-turbo-q4',
        capabilities: ['image-generation'],
        contextWindow: 0,
        maxOutputTokens: 0,
        costPer1kInputTokens: 0,
        costPer1kOutputTokens: 0,
        workerId: worker.id,
        status: 'available',
      });
    }

    return registered;
  }

  // Worker heartbeat endpoint
  async handleHeartbeat(heartbeat: Partial<WorkerInfo> & { workerId: string }): Promise<WorkerInfo | null> {
    return this.workerRegistry.updateHeartbeat(heartbeat.workerId, heartbeat);
  }

  // Job polling endpoint for workers
  async pollJobsForWorker(workerId: string, capabilities: string[]): Promise<JobPayload[]> {
    return this.jobQueue.pollJobs(workerId, capabilities);
  }

  // Job claiming endpoint
  async claimJobForWorker(jobId: string, workerId: string): Promise<JobPayload | null> {
    return this.jobQueue.claimJob(jobId, workerId);
  }

  // Get router statistics
  async getStats(): Promise<{
    models: number;
    workers: { total: number; idle: number; busy: number; offline: number };
    jobs: Record<JobType, { queued: number; running: number; completed: number; failed: number }>;
  }> {
    const models = await this.modelRegistry.listModels();
    const workers = await this.workerRegistry.listWorkers();
    const jobs = await this.jobQueue.getJobStats();

    return {
      models: models.length,
      workers: {
        total: workers.length,
        idle: workers.filter((w) => w.status === 'idle').length,
        busy: workers.filter((w) => w.status === 'busy').length,
        offline: workers.filter((w) => w.status === 'offline').length,
      },
      jobs,
    };
  }

  private startCleanupTask(): void {
    this.cleanupInterval = setInterval(async () => {
      try {
        await this.workerRegistry.cleanupStaleWorkers(this.config.workerOfflineThresholdMs);
      } catch (error) {
        console.error('Worker cleanup failed:', error);
      }
    }, this.config.healthCheckIntervalMs);
  }

  private startHealthChecks(): void {
    this.healthCheckInterval = setInterval(async () => {
      try {
        const models = await this.modelRegistry.listModels();
        for (const model of models) {
          if (model.status === 'available') {
            const verified = await this.modelRegistry.verifyModel(model.id);
            if (!verified) {
              await this.modelRegistry.updateModelStatus(model.id, 'degraded');
            }
          }
        }
      } catch (error) {
        console.error('Health check failed:', error);
      }
    }, this.config.healthCheckIntervalMs);
  }

  async shutdown(): Promise<void> {
    if (this.cleanupInterval) clearInterval(this.cleanupInterval);
    if (this.healthCheckInterval) clearInterval(this.healthCheckInterval);

    this.modelRegistry.clearCache();
    this.workerRegistry.clearCache();
  }
}

// Singleton instance
let routerInstance: AIRouter | null = null;

export function getAIRouter(config?: Partial<RouterConfig>): AIRouter {
  if (!routerInstance) {
    routerInstance = new AIRouter(config);
  }
  return routerInstance;
}

export async function initializeAIRouter(config?: Partial<RouterConfig>): Promise<AIRouter> {
  const router = getAIRouter(config);
  await router.initialize();
  return router;
}