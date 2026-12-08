import { PrismaClient, AIModel, ProviderStatus } from '../../generated/prisma/client.ts';
import {
  ModelInfo,
  ModelCapability,
  ModelProviderType,
  ModelSelectionCriteria,
} from './types';
import { getPrisma } from '@/lib/prisma';

export class ModelRegistry {
  private prisma: PrismaClient;
  private modelCache: Map<string, ModelInfo> = new Map();
  private cacheExpiry: Map<string, number> = new Map();
  private readonly CACHE_TTL_MS = 60000; // 1 minute

  constructor(prisma?: PrismaClient) {
    this.prisma = prisma ?? getPrisma();
  }

  private mapPrismaToModelInfo(model: AIModel & { provider: { key: string } }): ModelInfo {
    return {
      id: model.id,
      name: model.displayName,
      provider: model.provider.key as ModelProviderType,
      providerModelId: model.providerModelId,
      capabilities: (model.capabilities as ModelCapability[]) ?? [],
      contextWindow: model.contextWindow ?? 0,
      maxOutputTokens: model.maxOutputTokens ?? 0,
      costPer1kInputTokens: model.inputPricePerMTok ? Number(model.inputPricePerMTok) / 1000 : undefined,
      costPer1kOutputTokens: model.outputPricePerMTok ? Number(model.outputPricePerMTok) / 1000 : undefined,
      workerId: '', // Will be populated from worker registry
      status: model.status === 'OPERATIONAL' ? 'available' : model.status === 'DEGRADED' ? 'degraded' : 'unavailable',
      lastVerifiedAt: model.lastVerifiedAt ?? new Date(),
    };
  }

  private mapStatusToPrisma(status: 'available' | 'degraded' | 'unavailable'): ProviderStatus {
    switch (status) {
      case 'available':
        return 'OPERATIONAL';
      case 'degraded':
        return 'DEGRADED';
      case 'unavailable':
        return 'DISABLED';
      default:
        return 'CONFIGURED_UNVERIFIED';
    }
  }

  async registerModel(model: Omit<ModelInfo, 'lastVerifiedAt'>): Promise<ModelInfo> {
    const modelInfo: ModelInfo = {
      ...model,
      lastVerifiedAt: new Date(),
    };

    const providerId = await this.getOrCreateProviderId(model.provider);

    // Store in database
    await this.prisma.aIModel.upsert({
      where: {
        providerId_providerModelId: {
          providerId,
          providerModelId: model.providerModelId,
        },
      },
      create: {
        providerId,
        providerModelId: model.providerModelId,
        displayName: model.name,
        description: `${model.provider} model: ${model.name}`,
        contextWindow: model.contextWindow,
        maxOutputTokens: model.maxOutputTokens,
        capabilities: model.capabilities,
        inputPricePerMTok: model.costPer1kInputTokens ? model.costPer1kInputTokens * 1000 : null,
        outputPricePerMTok: model.costPer1kOutputTokens ? model.costPer1kOutputTokens * 1000 : null,
        status: this.mapStatusToPrisma(model.status),
        knowledgeCutoff: null,
      },
      update: {
        displayName: model.name,
        contextWindow: model.contextWindow,
        maxOutputTokens: model.maxOutputTokens,
        capabilities: model.capabilities,
        inputPricePerMTok: model.costPer1kInputTokens ? model.costPer1kInputTokens * 1000 : null,
        outputPricePerMTok: model.costPer1kOutputTokens ? model.costPer1kOutputTokens * 1000 : null,
        status: this.mapStatusToPrisma(model.status),
      },
    });

    // Update cache
    this.modelCache.set(model.id, modelInfo);
    this.cacheExpiry.set(model.id, Date.now() + this.CACHE_TTL_MS);

    return modelInfo;
  }

  async unregisterModel(modelId: string): Promise<void> {
    const model = this.modelCache.get(modelId);
    if (model) {
      await this.prisma.aIModel.updateMany({
        where: {
          providerModelId: model.providerModelId,
          provider: { key: model.provider },
        },
        data: { status: 'DISABLED' },
      });
      this.modelCache.delete(modelId);
      this.cacheExpiry.delete(modelId);
    }
  }

  async getModel(modelId: string): Promise<ModelInfo | null> {
    // Check cache first
    const cached = this.modelCache.get(modelId);
    const expiry = this.cacheExpiry.get(modelId);
    if (cached && expiry && Date.now() < expiry) {
      return cached;
    }

    // Fetch from database
    const dbModel = await this.prisma.aIModel.findFirst({
      where: { id: modelId, status: { in: ['OPERATIONAL', 'DEGRADED'] } },
      include: { provider: true },
    });

    if (!dbModel) return null;

    const modelInfo = this.mapPrismaToModelInfo(dbModel);

    this.modelCache.set(modelId, modelInfo);
    this.cacheExpiry.set(modelId, Date.now() + this.CACHE_TTL_MS);

    return modelInfo;
  }

  async listModels(criteria?: ModelSelectionCriteria): Promise<ModelInfo[]> {
    const where: Record<string, unknown> = {
      status: { in: ['OPERATIONAL', 'DEGRADED'] },
    };

    if (criteria?.capabilities?.length) {
      where.capabilities = { hasSome: criteria.capabilities };
    }

    if (criteria?.preferredProviders?.length) {
      where.provider = { key: { in: criteria.preferredProviders } };
    }

    if (criteria?.minContextWindow) {
      where.contextWindow = { gte: criteria.minContextWindow };
    }

    if (criteria?.maxCostPer1kTokens) {
      where.OR = [
        { inputPricePerMTok: { lte: criteria.maxCostPer1kTokens * 1000 } },
        { outputPricePerMTok: { lte: criteria.maxCostPer1kTokens * 1000 } },
      ];
    }

    const dbModels = await this.prisma.aIModel.findMany({
      where,
      include: { provider: true },
      orderBy: [{ status: 'asc' }, { inputPricePerMTok: 'asc' }],
    });

    return dbModels.map((dbModel) => this.mapPrismaToModelInfo(dbModel));
  }

  async selectBestModel(criteria: ModelSelectionCriteria): Promise<ModelInfo | null> {
    const models = await this.listModels(criteria);
    if (models.length === 0) return null;

    // Score models based on criteria
    const scored = models.map((model) => {
      let score = 0;

      // Prefer lower cost
      if (model.costPer1kInputTokens !== undefined) {
        score -= model.costPer1kInputTokens * 100;
      }

      // Prefer higher context window
      score += Math.min(model.contextWindow / 1000, 100);

      // Prefer required capabilities
      const hasAllCapabilities = criteria.capabilities.every((cap) => model.capabilities.includes(cap));
      if (hasAllCapabilities) score += 1000;

      // Prefer preferred providers
      if (criteria.preferredProviders?.includes(model.provider)) {
        score += 500;
      }

      // Penalize degraded models
      if (model.status === 'degraded') score -= 500;

      // Exclude specific workers
      if (criteria.excludeWorkers?.includes(model.workerId)) score -= 10000;

      return { model, score };
    });

    scored.sort((a, b) => b.score - a.score);
    return scored[0]?.model ?? null;
  }

  async updateModelStatus(modelId: string, status: 'available' | 'degraded' | 'unavailable'): Promise<void> {
    const model = this.modelCache.get(modelId);
    if (model) {
      await this.prisma.aIModel.updateMany({
        where: {
          providerModelId: model.providerModelId,
          provider: { key: model.provider },
        },
        data: {
          status: this.mapStatusToPrisma(status),
          lastVerifiedAt: new Date(),
        },
      });
      model.status = status;
      model.lastVerifiedAt = new Date();
      this.cacheExpiry.set(modelId, Date.now() + this.CACHE_TTL_MS);
    }
  }

  async verifyModel(modelId: string): Promise<boolean> {
    const model = await this.getModel(modelId);
    if (!model) return false;

    // Perform actual verification based on provider
    let verified = false;
    switch (model.provider) {
      case 'ollama':
        // Verification would call Ollama API
        verified = true; // Placeholder
        break;
      case 'local-z-image':
        // Verification would check z-image readiness
        verified = true; // Placeholder
        break;
      default:
        // Cloud providers would verify API keys
        verified = true; // Placeholder
    }

    await this.updateModelStatus(modelId, verified ? 'available' : 'degraded');
    return verified;
  }

  private async getOrCreateProviderId(provider: ModelProviderType): Promise<string> {
    const providerRecord = await this.prisma.provider.upsert({
      where: { key: provider },
      create: {
        key: provider,
        name: provider.charAt(0).toUpperCase() + provider.slice(1),
        baseUrl: this.getProviderBaseUrl(provider),
        costCurrency: 'USD',
        status: 'OPERATIONAL',
      },
      update: { status: 'OPERATIONAL' },
    });
    return providerRecord.id;
  }

  private getProviderBaseUrl(provider: ModelProviderType): string {
    switch (provider) {
      case 'ollama':
        return 'http://127.0.0.1:11434';
      case 'openai':
        return 'https://api.openai.com';
      case 'anthropic':
        return 'https://api.anthropic.com';
      case 'gemini':
        return 'https://generativelanguage.googleapis.com';
      case 'deepseek':
        return 'https://api.deepseek.com';
      default:
        return '';
    }
  }

  clearCache(): void {
    this.modelCache.clear();
    this.cacheExpiry.clear();
  }
}