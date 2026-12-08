import { randomUUID } from 'node:crypto'
import type { PrismaClient } from '@/generated/prisma/client'

export type JobKind = 'image' | 'video' | 'animation' | 'audio' | 'research' | 'indexing' | 'workflow'
export type JobStatus = 'queued' | 'running' | 'completed' | 'failed' | 'canceled'

export interface BackgroundJobRecord {
  id: string
  userId: string
  kind: JobKind
  title: string
  status: JobStatus
  progress: number
  attempts: number
  error?: string
  resultSummary?: string
  createdAt: string
  updatedAt: string
  durationMs?: number
}

function keyFor(userId: string) {
  return `jobs:user:${userId}`
}

export async function listUserJobs(db: PrismaClient, userId: string): Promise<BackgroundJobRecord[]> {
  const row = await db.systemSetting.findUnique({ where: { key: keyFor(userId) }, select: { value: true } })
  return Array.isArray(row?.value) ? (row.value as unknown as BackgroundJobRecord[]) : []
}

async function saveUserJobs(db: PrismaClient, userId: string, jobs: BackgroundJobRecord[]): Promise<void> {
  const trimmed = jobs.slice(0, 40)
  await db.systemSetting.upsert({
    where: { key: keyFor(userId) },
    create: { key: keyFor(userId), value: trimmed as unknown as object },
    update: { value: trimmed as unknown as object },
  })
}

export async function createBackgroundJob(
  db: PrismaClient,
  userId: string,
  kind: JobKind,
  title: string,
): Promise<BackgroundJobRecord> {
  const now = new Date().toISOString()
  const job: BackgroundJobRecord = {
    id: randomUUID(),
    userId,
    kind,
    title: title.slice(0, 140),
    status: 'queued',
    progress: 0,
    attempts: 1,
    createdAt: now,
    updatedAt: now,
  }
  const list = await listUserJobs(db, userId)
  await saveUserJobs(db, userId, [job, ...list])
  return job
}

export async function updateBackgroundJob(
  db: PrismaClient,
  userId: string,
  jobId: string,
  patch: Partial<Pick<BackgroundJobRecord, 'status' | 'progress' | 'attempts' | 'error' | 'resultSummary' | 'durationMs'>>,
): Promise<BackgroundJobRecord | null> {
  const list = await listUserJobs(db, userId)
  const idx = list.findIndex((j) => j.id === jobId)
  if (idx < 0) return null
  const updated: BackgroundJobRecord = {
    ...list[idx],
    ...patch,
    updatedAt: new Date().toISOString(),
  }
  list[idx] = updated
  await saveUserJobs(db, userId, list)
  return updated
}
