import { getAIRouter, initializeAIRouter } from './index';
import { ModelSelectionCriteria, ModelCapability, ModelProviderType } from './types';
import { getPrisma } from '@/lib/prisma';
import { AIModel, Provider } from '../../generated/prisma/client.ts';

export interface ChatExecutionOptions {
  requestId: string;
  userId: string;
  messages: Array<{ role: 'user' | 'assistant' | 'system'; content: string }>;
  maxOutputTokens: number;
  temperature: number;
  stream: boolean;
  modelId?: string;
  conversationId?: string;
}

export interface ImageExecutionOptions {
  requestId: string;
  userId: string;
  prompt: string;
  size: string;
  quality: 'standard' | 'hd';
  seed?: number;
  style?: 'natural' | 'vivid';
  modelId?: string;
}

export interface ExecutionResult {
  jobId: string;
  model: {
    id: string;
    name: string;
    provider: string;
    providerModelId: string;
  };
  worker: {
    id: string;
    name: string;
  };
}

export class AIRouterIntegration {
  private routerPromise: Promise<Awaited<ReturnType<typeof getAIRouter>>> | null = null;

  async getRouter() {
    if (!this.routerPromise) {
      this.routerPromise = initializeAIRouter();
    }
    return this.routerPromise;
  }

  async selectModelForChat(criteria: Partial<ModelSelectionCriteria> = {}): Promise<{
    model: AIModel & { provider: Provider };
    criteria: ModelSelectionCriteria;
  } | null> {
    const router = await this.getRouter();
    const prisma = getPrisma();

    const selectionCriteria: ModelSelectionCriteria = {
      capabilities: criteria.capabilities ?? ['chat'],
      preferredProviders: criteria.preferredProviders ?? ['ollama', 'openai', 'anthropic', 'gemini', 'deepseek'],
      maxCostPer1kTokens: criteria.maxCostPer1kTokens ?? 0,
      minContextWindow: criteria.minContextWindow ?? 4096,
      requireStreaming: true,
      excludeWorkers: criteria.excludeWorkers,
    };

    const modelInfo = await router.selectModel(selectionCriteria);
    if (!modelInfo) return null;

    const dbModel = await prisma.aIModel.findFirst({
      where: {
        id: modelInfo.id,
        status: { in: ['OPERATIONAL', 'DEGRADED'] },
        provider: { status: 'OPERATIONAL' },
      },
      include: { provider: true },
    });

    if (!dbModel) return null;

    return { model: dbModel, criteria: selectionCriteria };
  }

  async selectModelForImage(criteria: Partial<ModelSelectionCriteria> = {}): Promise<{
    model: AIModel & { provider: Provider };
    criteria: ModelSelectionCriteria;
  } | null> {
    const router = await this.getRouter();
    const prisma = getPrisma();

    const selectionCriteria: ModelSelectionCriteria = {
      capabilities: ['image-generation'],
      preferredProviders: criteria.preferredProviders ?? ['local-z-image', 'openai', 'gemini'],
      maxCostPer1kTokens: criteria.maxCostPer1kTokens,
      excludeWorkers: criteria.excludeWorkers,
    };

    const modelInfo = await router.selectModel(selectionCriteria);
    if (!modelInfo) return null;

    const dbModel = await prisma.aIModel.findFirst({
      where: {
        id: modelInfo.id,
        status: { in: ['OPERATIONAL', 'DEGRADED'] },
        provider: { status: 'OPERATIONAL' },
      },
      include: { provider: true },
    });

    if (!dbModel) return null;

    return { model: dbModel, criteria: selectionCriteria };
  }

  async executeChatJob(options: ChatExecutionOptions): Promise<ExecutionResult> {
    const router = await this.getRouter();

    const result = await this.selectModelForChat({});

    if (!result) {
      throw new Error('No suitable chat model available');
    }

    const { model, criteria } = result;

    const executionResult = await router.executeChatJob(
      {
        type: 'chat',
        payload: {
          modelId: model.id,
          messages: options.messages,
          maxOutputTokens: options.maxOutputTokens,
          temperature: options.temperature,
          stream: options.stream,
          requestId: options.requestId,
          userId: options.userId,
        },
      },
      criteria
    );

    return {
      jobId: (executionResult.result as { jobId: string }).jobId,
      model: {
        id: model.id,
        name: model.displayName,
        provider: model.provider.key,
        providerModelId: model.providerModelId,
      },
      worker: {
        id: executionResult.worker.id,
        name: executionResult.worker.name,
      },
    };
  }

  async executeImageJob(options: ImageExecutionOptions): Promise<ExecutionResult> {
    const router = await this.getRouter();

    const result = await this.selectModelForImage({});

    if (!result) {
      throw new Error('No suitable image generation model available');
    }

    const { model, criteria } = result;

    const executionResult = await router.executeImageJob(
      {
        type: 'image-generation',
        payload: {
          modelId: model.id,
          prompt: options.prompt,
          size: options.size,
          quality: options.quality,
          seed: options.seed,
          style: options.style,
          requestId: options.requestId,
          userId: options.userId,
        },
      },
      criteria
    );

    return {
      jobId: (executionResult.result as { jobId: string }).jobId,
      model: {
        id: model.id,
        name: model.displayName,
        provider: model.provider.key,
        providerModelId: model.providerModelId,
      },
      worker: {
        id: executionResult.worker.id,
        name: executionResult.worker.name,
      },
    };
  }

  async waitForJobCompletion(jobId: string, timeoutMs = 300000): Promise<{
    status: 'completed' | 'failed';
    result?: unknown;
    error?: string;
  }> {
    const router = await this.getRouter();
    const startTime = Date.now();
    const pollInterval = 1000;

    while (Date.now() - startTime < timeoutMs) {
      const job = await router.jobQueue.getJob(jobId);
      if (!job) {
        throw new Error('Job not found');
      }

      if (job.status === 'completed') {
        return { status: 'completed', result: job.result };
      }

      if (job.status === 'failed') {
        return { status: 'failed', error: job.error };
      }

      if (job.status === 'cancelled') {
        return { status: 'failed', error: 'Job was cancelled' };
      }

      await new Promise((resolve) => setTimeout(resolve, pollInterval));
    }

    throw new Error('Job timed out');
  }

  async getRouterStats() {
    const router = await this.getRouter();
    return router.getStats();
  }
}

export const aiRouterIntegration = new AIRouterIntegration();