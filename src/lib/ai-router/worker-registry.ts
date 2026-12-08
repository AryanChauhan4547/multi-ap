import { PrismaClient, Worker, WorkerType as PrismaWorkerType, WorkerStatus as PrismaWorkerStatus } from '../../generated/prisma/client.ts';
import {
  WorkerInfo,
  WorkerType,
  WorkerStatus,
  ModelCapability,
} from './types';
import { getPrisma } from '@/lib/prisma';

export class WorkerRegistry {
  private prisma: PrismaClient;
  private workerCache: Map<string, WorkerInfo> = new Map();
  private readonly CACHE_TTL_MS = 30000; // 30 seconds

  constructor(prisma?: PrismaClient) {
    this.prisma = prisma ?? getPrisma();
  }

  private mapPrismaToInfo(worker: Worker): WorkerInfo {
    return {
      id: worker.id,
      name: worker.name,
      type: worker.type === PrismaWorkerType.LOCAL ? 'local' : 'cloud-gpu',
      capabilities: worker.capabilities as ModelCapability[],
      maxConcurrentJobs: worker.maxConcurrentJobs,
      activeJobs: worker.activeJobs,
      status: this.mapPrismaStatusToWorkerStatus(worker.status),
      ollamaModels: worker.ollamaModels,
      zimageEnabled: worker.zimageEnabled,
      systemInfo: worker.systemInfo as WorkerInfo['systemInfo'],
      lastHeartbeatAt: worker.lastHeartbeatAt,
      registeredAt: worker.registeredAt,
    };
  }

  private mapPrismaStatusToWorkerStatus(status: PrismaWorkerStatus): WorkerStatus {
    switch (status) {
      case PrismaWorkerStatus.IDLE:
        return 'idle';
      case PrismaWorkerStatus.BUSY:
        return 'busy';
      case PrismaWorkerStatus.OFFLINE:
        return 'offline';
      default:
        return 'offline';
    }
  }

  private mapWorkerTypeToPrisma(type: WorkerType): PrismaWorkerType {
    return type === 'local' ? PrismaWorkerType.LOCAL : PrismaWorkerType.CLOUD_GPU;
  }

  private mapWorkerStatusToPrisma(status: WorkerStatus): PrismaWorkerStatus {
    switch (status) {
      case 'idle':
        return PrismaWorkerStatus.IDLE;
      case 'busy':
        return PrismaWorkerStatus.BUSY;
      case 'offline':
        return PrismaWorkerStatus.OFFLINE;
      default:
        return PrismaWorkerStatus.OFFLINE;
    }
  }

  async registerWorker(worker: Omit<WorkerInfo, 'lastHeartbeatAt' | 'registeredAt'>): Promise<WorkerInfo> {
    const now = new Date();
    const workerInfo: WorkerInfo = {
      ...worker,
      lastHeartbeatAt: now,
      registeredAt: now,
    };

    // Store in database using Worker model
    await this.prisma.worker.upsert({
      where: { id: worker.id },
      create: {
        id: worker.id,
        name: worker.name,
        type: this.mapWorkerTypeToPrisma(worker.type),
        status: this.mapWorkerStatusToPrisma(worker.status),
        capabilities: worker.capabilities,
        maxConcurrentJobs: worker.maxConcurrentJobs,
        activeJobs: worker.activeJobs,
        ollamaModels: worker.ollamaModels,
        zimageEnabled: worker.zimageEnabled,
        systemInfo: worker.systemInfo as object,
        lastHeartbeatAt: now,
        registeredAt: now,
      },
      update: {
        name: worker.name,
        status: this.mapWorkerStatusToPrisma(worker.status),
        capabilities: worker.capabilities,
        maxConcurrentJobs: worker.maxConcurrentJobs,
        activeJobs: worker.activeJobs,
        ollamaModels: worker.ollamaModels,
        zimageEnabled: worker.zimageEnabled,
        systemInfo: worker.systemInfo as object,
        lastHeartbeatAt: now,
      },
    });

    this.workerCache.set(worker.id, workerInfo);
    return workerInfo;
  }

  async unregisterWorker(workerId: string): Promise<void> {
    await this.prisma.worker.delete({
      where: { id: workerId },
    });
    this.workerCache.delete(workerId);
  }

  async updateHeartbeat(workerId: string, heartbeat: Partial<WorkerInfo>): Promise<WorkerInfo | null> {
    const cached = this.workerCache.get(workerId);
    const worker: WorkerInfo | null = cached
      ? { ...cached, ...heartbeat, lastHeartbeatAt: new Date() }
      : await this.getWorker(workerId);

    if (!worker) return null;

    const updated: WorkerInfo = {
      ...worker,
      ...heartbeat,
      lastHeartbeatAt: new Date(),
    };

    await this.prisma.worker.upsert({
      where: { id: workerId },
      create: {
        id: workerId,
        name: updated.name,
        type: this.mapWorkerTypeToPrisma(updated.type),
        status: this.mapWorkerStatusToPrisma(updated.status),
        capabilities: updated.capabilities,
        maxConcurrentJobs: updated.maxConcurrentJobs,
        activeJobs: updated.activeJobs,
        ollamaModels: updated.ollamaModels,
        zimageEnabled: updated.zimageEnabled,
        systemInfo: updated.systemInfo as object,
        lastHeartbeatAt: updated.lastHeartbeatAt,
        registeredAt: updated.registeredAt,
      },
      update: {
        status: this.mapWorkerStatusToPrisma(updated.status),
        activeJobs: updated.activeJobs,
        lastHeartbeatAt: updated.lastHeartbeatAt,
        capabilities: updated.capabilities,
        maxConcurrentJobs: updated.maxConcurrentJobs,
        ollamaModels: updated.ollamaModels,
        zimageEnabled: updated.zimageEnabled,
        systemInfo: updated.systemInfo as object,
      },
    });

    this.workerCache.set(workerId, updated);
    return updated;
  }

  async getWorker(workerId: string): Promise<WorkerInfo | null> {
    // Check cache
    const cached = this.workerCache.get(workerId);
    if (cached) return cached;

    // Fetch from database
    const worker = await this.prisma.worker.findUnique({
      where: { id: workerId },
    });

    if (!worker) return null;

    const workerInfo = this.mapPrismaToInfo(worker);
    this.workerCache.set(workerId, workerInfo);
    return workerInfo;
  }

  async listWorkers(filters?: {
    type?: WorkerType;
    status?: WorkerStatus;
    capabilities?: ModelCapability[];
  }): Promise<WorkerInfo[]> {
    const where: Record<string, unknown> = {};

    if (filters?.type) {
      where.type = this.mapWorkerTypeToPrisma(filters.type);
    }
    if (filters?.status) {
      where.status = this.mapWorkerStatusToPrisma(filters.status);
    }

    const workers = await this.prisma.worker.findMany({
      where,
      orderBy: { lastHeartbeatAt: 'desc' },
    });

    let workerInfos = workers.map((w) => this.mapPrismaToInfo(w));

    if (filters?.capabilities?.length) {
      workerInfos = workerInfos.filter((w) => filters.capabilities!.every((c) => w.capabilities.includes(c)));
    }

    // Update cache
    for (const worker of workerInfos) {
      this.workerCache.set(worker.id, worker);
    }

    return workerInfos;
  }

  async getAvailableWorkers(capabilities: ModelCapability[]): Promise<WorkerInfo[]> {
    const workers = await this.listWorkers({ status: 'idle', capabilities });
    return workers.filter((w) => w.activeJobs < w.maxConcurrentJobs);
  }

  async markWorkerOffline(workerId: string): Promise<void> {
    const worker = await this.getWorker(workerId);
    if (worker) {
      await this.updateHeartbeat(workerId, { status: 'offline' });
    }
  }

  async cleanupStaleWorkers(thresholdMs: number): Promise<number> {
    const workers = await this.listWorkers();
    const now = Date.now();
    let cleaned = 0;

    for (const worker of workers) {
      if (now - worker.lastHeartbeatAt.getTime() > thresholdMs) {
        if (worker.status !== 'offline') {
          await this.markWorkerOffline(worker.id);
          cleaned++;
        }
      }
    }

    return cleaned;
  }

  clearCache(): void {
    this.workerCache.clear();
  }
}