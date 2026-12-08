import { PrismaClient, Prisma, Job, JobType as PrismaJobType, JobStatus as PrismaJobStatus } from '../../generated/prisma/client.ts';
import { randomUUID } from 'node:crypto';
import {
  JobPayload,
  JobType,
  JobStatus,
  ChatJobPayload,
  ImageJobPayload,
  JobResult,
} from './types';
import { getPrisma } from '@/lib/prisma';

export class JobQueue {
  private prisma: PrismaClient;
  private readonly DEFAULT_TIMEOUT_MS = 300000; // 5 minutes
  private readonly MAX_RETRIES = 3;

  constructor(prisma?: PrismaClient) {
    this.prisma = prisma ?? getPrisma();
  }

  private mapPrismaToPayload(job: Job): JobPayload {
    return {
      jobId: job.id,
      type: job.type === PrismaJobType.CHAT ? 'chat' : 'image-generation',
      payload: job.payload as unknown as ChatJobPayload | ImageJobPayload,
      priority: job.priority,
      timeoutMs: job.timeoutMs,
      status: this.mapPrismaStatusToJobStatus(job.status),
      claimedBy: job.claimedBy ?? undefined,
      createdAt: job.createdAt,
      claimedAt: job.claimedAt ?? undefined,
      startedAt: job.startedAt ?? undefined,
      completedAt: job.completedAt ?? undefined,
      result: job.result as JobPayload['result'],
      error: job.error ?? undefined,
    };
  }

  private mapPrismaStatusToJobStatus(status: PrismaJobStatus): JobStatus {
    switch (status) {
      case PrismaJobStatus.QUEUED:
        return 'queued';
      case PrismaJobStatus.CLAIMED:
        return 'claimed';
      case PrismaJobStatus.RUNNING:
        return 'running';
      case PrismaJobStatus.COMPLETED:
        return 'completed';
      case PrismaJobStatus.FAILED:
        return 'failed';
      case PrismaJobStatus.CANCELLED:
        return 'cancelled';
      default:
        return 'queued';
    }
  }

  private mapJobStatusToPrisma(status: JobStatus): PrismaJobStatus {
    switch (status) {
      case 'queued':
        return PrismaJobStatus.QUEUED;
      case 'claimed':
        return PrismaJobStatus.CLAIMED;
      case 'running':
        return PrismaJobStatus.RUNNING;
      case 'completed':
        return PrismaJobStatus.COMPLETED;
      case 'failed':
        return PrismaJobStatus.FAILED;
      case 'cancelled':
        return PrismaJobStatus.CANCELLED;
      default:
        return PrismaJobStatus.QUEUED;
    }
  }

  private mapJobTypeToPrisma(type: JobType): PrismaJobType {
    return type === 'chat' ? PrismaJobType.CHAT : PrismaJobType.IMAGE_GENERATION;
  }

  async enqueueJob(
    type: JobType,
    payload: ChatJobPayload | ImageJobPayload,
    options?: { priority?: number; timeoutMs?: number }
  ): Promise<JobPayload> {
    const jobId = randomUUID();
    const now = new Date();

    const job: JobPayload = {
      jobId,
      type,
      payload,
      priority: options?.priority ?? 0,
      timeoutMs: options?.timeoutMs ?? this.DEFAULT_TIMEOUT_MS,
      createdAt: now,
      status: 'queued',
    };

    // Store in database using Job model
    await this.prisma.job.create({
      data: {
        id: jobId,
        type: this.mapJobTypeToPrisma(type),
        payload: payload as object,
        priority: job.priority,
        timeoutMs: job.timeoutMs,
        status: PrismaJobStatus.QUEUED,
        createdAt: now,
      },
    });

    return job;
  }

  async claimJob(jobId: string, workerId: string): Promise<JobPayload | null> {
    const job = await this.prisma.job.findUnique({ where: { id: jobId } });
    if (!job) return null;

    if (job.status !== PrismaJobStatus.QUEUED) return null;

    const updated = await this.prisma.job.update({
      where: { id: jobId },
      data: {
        status: PrismaJobStatus.CLAIMED,
        claimedBy: workerId,
        claimedAt: new Date(),
      },
    });

    return this.mapPrismaToPayload(updated);
  }

  async startJob(jobId: string): Promise<JobPayload | null> {
    const job = await this.prisma.job.findUnique({ where: { id: jobId } });
    if (!job) return null;

    if (job.status !== PrismaJobStatus.CLAIMED) return null;

    const updated = await this.prisma.job.update({
      where: { id: jobId },
      data: {
        status: PrismaJobStatus.RUNNING,
        startedAt: new Date(),
      },
    });

    return this.mapPrismaToPayload(updated);
  }

  async completeJob(jobId: string, result: unknown, workerId?: string): Promise<JobPayload | null> {
    const job = await this.prisma.job.findUnique({ where: { id: jobId } });
    if (!job) return null;
    if (workerId && job.claimedBy && job.claimedBy !== workerId) {
      throw new Error('Unauthorized worker job submission');
    }

    const updated = await this.prisma.job.update({
      where: { id: jobId },
      data: {
        status: PrismaJobStatus.COMPLETED,
        completedAt: new Date(),
        result: result as object,
      },
    });

    return this.mapPrismaToPayload(updated);
  }

  async failJob(jobId: string, error: string, workerId?: string): Promise<JobPayload | null> {
    const job = await this.prisma.job.findUnique({ where: { id: jobId } });
    if (!job) return null;
    if (workerId && job.claimedBy && job.claimedBy !== workerId) {
      throw new Error('Unauthorized worker job submission');
    }

    const updated = await this.prisma.job.update({
      where: { id: jobId },
      data: {
        status: PrismaJobStatus.FAILED,
        completedAt: new Date(),
        error,
      },
    });

    return this.mapPrismaToPayload(updated);
  }

  async recoverStaleJobs(staleThresholdMs = 300000): Promise<number> {
    const thresholdDate = new Date(Date.now() - staleThresholdMs);
    const staleJobs = await this.prisma.job.findMany({
      where: {
        status: { in: [PrismaJobStatus.CLAIMED, PrismaJobStatus.RUNNING] },
        OR: [
          { claimedAt: { lt: thresholdDate } },
          { startedAt: { lt: thresholdDate } },
        ],
      },
      take: 100,
    });

    let recovered = 0;
    for (const job of staleJobs) {
      await this.prisma.job.update({
        where: { id: job.id },
        data: {
          status: PrismaJobStatus.QUEUED,
          claimedBy: null,
          claimedAt: null,
          startedAt: null,
          error: 'Recovered from stale lease timeout',
        },
      });
      recovered++;
    }
    return recovered;
  }

  async cancelJob(jobId: string): Promise<JobPayload | null> {
    const job = await this.prisma.job.findUnique({ where: { id: jobId } });
    if (!job) return null;

    if (job.status === PrismaJobStatus.COMPLETED || job.status === PrismaJobStatus.FAILED || job.status === PrismaJobStatus.CANCELLED) {
      return null;
    }

    const updated = await this.prisma.job.update({
      where: { id: jobId },
      data: {
        status: PrismaJobStatus.CANCELLED,
        completedAt: new Date(),
        error: 'Cancelled by user',
      },
    });

    return this.mapPrismaToPayload(updated);
  }

  async getJob(jobId: string): Promise<JobPayload | null> {
    const job = await this.prisma.job.findUnique({ where: { id: jobId } });
    if (!job) return null;

    return this.mapPrismaToPayload(job);
  }

  async pollJobs(workerId: string, capabilities: string[], limit = 10): Promise<JobPayload[]> {
    const jobs: JobPayload[] = [];

    for (const capability of capabilities) {
      const type = this.capabilityToJobType(capability);
      if (!type) continue;

      // Find unclaimed jobs for this type
      const available = await this.prisma.job.findMany({
        where: {
          type: this.mapJobTypeToPrisma(type),
          status: PrismaJobStatus.QUEUED,
        },
        orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }],
        take: limit,
      });

      for (const job of available) {
        // Try to claim
        const claimed = await this.claimJob(job.id, workerId);
        if (claimed) {
          jobs.push(claimed);
        }
      }
    }

    return jobs;
  }

  async retryFailedJobs(maxRetries = this.MAX_RETRIES): Promise<number> {
    let retried = 0;

    for (const type of [PrismaJobType.CHAT, PrismaJobType.IMAGE_GENERATION]) {
      const failedJobs = await this.prisma.job.findMany({
        where: {
          type,
          status: PrismaJobStatus.FAILED,
        },
        take: 100,
      });

      for (const job of failedJobs) {
        // Check if we should retry (would need retry count tracking)
        // For now, just re-queue failed jobs
        await this.prisma.job.update({
          where: { id: job.id },
          data: {
            status: PrismaJobStatus.QUEUED,
            error: null,
            createdAt: new Date(),
            claimedBy: null,
            claimedAt: null,
            startedAt: null,
            completedAt: null,
            result: Prisma.JsonNull,
          },
        });
        retried++;
      }
    }

    return retried;
  }

  async getJobStats(): Promise<Record<JobType, { queued: number; running: number; completed: number; failed: number }>> {
    const stats: Record<JobType, { queued: number; running: number; completed: number; failed: number }> = {
      chat: { queued: 0, running: 0, completed: 0, failed: 0 },
      'image-generation': { queued: 0, running: 0, completed: 0, failed: 0 },
    };

    for (const type of [PrismaJobType.CHAT, PrismaJobType.IMAGE_GENERATION]) {
      const key = type === PrismaJobType.CHAT ? 'chat' : 'image-generation';
      const counts = await this.prisma.job.groupBy({
        by: ['status'],
        where: { type },
        _count: { status: true },
      });

      for (const count of counts) {
        const status = this.mapPrismaStatusToJobStatus(count.status as PrismaJobStatus);
        const jobKey = key as JobType;
        const k = status as keyof (typeof stats)[JobType];
        if (k in stats[jobKey]) {
          (stats[jobKey] as Record<string, number>)[status] = count._count.status;
        }
      }
    }

    return stats;
  }

  private capabilityToJobType(capability: string): JobType | null {
    switch (capability) {
      case 'chat':
      case 'reasoning':
      case 'code':
        return 'chat';
      case 'image-generation':
        return 'image-generation';
      default:
        return null;
    }
  }
}