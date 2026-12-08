import { randomUUID } from 'node:crypto'
import type { PrismaClient } from '@/generated/prisma/client'

export type MemoryCategory = 'preference' | 'fact' | 'project'

export interface MemoryItem {
  id: string
  content: string
  category: MemoryCategory
  projectId: string | null
  createdAt: string
  updatedAt: string
}

export interface UserMemoryStore {
  enabled: boolean
  consentAt: string | null
  items: MemoryItem[]
}

const DEFAULT_STORE: UserMemoryStore = {
  enabled: false,
  consentAt: null,
  items: [],
}

function storeKey(userId: string) {
  return `memory:user:${userId}`
}

export async function readUserMemoryStore(db: PrismaClient, userId: string): Promise<UserMemoryStore> {
  const row = await db.systemSetting.findUnique({
    where: { key: storeKey(userId) },
    select: { value: true },
  })
  if (!row || typeof row.value !== 'object' || row.value === null || Array.isArray(row.value)) {
    return { ...DEFAULT_STORE, items: [] }
  }
  const val = row.value as Record<string, unknown>
  return {
    enabled: val.enabled === true,
    consentAt: typeof val.consentAt === 'string' ? val.consentAt : null,
    items: Array.isArray(val.items) ? (val.items as MemoryItem[]) : [],
  }
}

export async function writeUserMemoryStore(db: PrismaClient, userId: string, store: UserMemoryStore): Promise<void> {
  await db.systemSetting.upsert({
    where: { key: storeKey(userId) },
    create: { key: storeKey(userId), value: store as unknown as object },
    update: { value: store as unknown as object },
  })
}

export async function setMemoryEnabled(db: PrismaClient, userId: string, enabled: boolean): Promise<UserMemoryStore> {
  const current = await readUserMemoryStore(db, userId)
  const next: UserMemoryStore = {
    enabled,
    consentAt: enabled ? current.consentAt ?? new Date().toISOString() : current.consentAt,
    items: current.items,
  }
  await writeUserMemoryStore(db, userId, next)
  return next
}

export async function addUserMemory(
  db: PrismaClient,
  userId: string,
  content: string,
  category: MemoryCategory = 'fact',
  projectId: string | null = null,
): Promise<UserMemoryStore> {
  const clean = content.trim().slice(0, 500)
  if (!clean) throw new Error('Memory content cannot be empty.')
  const current = await readUserMemoryStore(db, userId)
  if (!current.enabled || !current.consentAt) {
    throw new Error('Enable AI Memory with consent before saving memories.')
  }

  const normalized = clean.toLowerCase()
  const duplicate = current.items.find(
    (item) => item.content.toLowerCase() === normalized && item.projectId === projectId,
  )
  const now = new Date().toISOString()
  if (duplicate) {
    duplicate.updatedAt = now
    duplicate.category = category
  } else {
    current.items.unshift({
      id: randomUUID(),
      content: clean,
      category,
      projectId,
      createdAt: now,
      updatedAt: now,
    })
  }
  // Cap at 100 memories per user
  current.items = current.items.slice(0, 100)
  await writeUserMemoryStore(db, userId, current)
  return current
}

export async function updateUserMemory(
  db: PrismaClient,
  userId: string,
  memoryId: string,
  content: string,
  category?: MemoryCategory,
): Promise<UserMemoryStore> {
  const current = await readUserMemoryStore(db, userId)
  const target = current.items.find((item) => item.id === memoryId)
  if (!target) throw new Error('Memory not found.')
  target.content = content.trim().slice(0, 500)
  if (category) target.category = category
  target.updatedAt = new Date().toISOString()
  await writeUserMemoryStore(db, userId, current)
  return current
}

export async function deleteUserMemory(db: PrismaClient, userId: string, memoryId?: string, clearAll = false): Promise<UserMemoryStore> {
  const current = await readUserMemoryStore(db, userId)
  if (clearAll) {
    current.items = []
  } else if (memoryId) {
    current.items = current.items.filter((item) => item.id !== memoryId)
  }
  await writeUserMemoryStore(db, userId, current)
  return current
}

export async function retrieveRelevantMemories(
  db: PrismaClient,
  userId: string,
  query: string,
  projectId: string | null = null,
  limit = 5,
): Promise<MemoryItem[]> {
  const store = await readUserMemoryStore(db, userId)
  if (!store.enabled || !store.consentAt || !store.items.length) return []

  const terms = query
    .toLowerCase()
    .split(/\W+/)
    .filter((w) => w.length > 2)

  const scored = store.items
    .filter((item) => !item.projectId || item.projectId === projectId)
    .map((item) => {
      const lower = item.content.toLowerCase()
      let score = item.category === 'preference' ? 2 : 0
      if (projectId && item.projectId === projectId) score += 3
      for (const term of terms) {
        if (lower.includes(term)) score += 2
      }
      return { item, score }
    })
    .filter((entry) => entry.score > 0 || entry.item.category === 'preference')
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((entry) => entry.item)

  return scored
}

const SENSITIVE_MEMORY_PATTERN = /\b(password|passcode|secret|api[_ -]?key|token|bearer|credit card|cvv|ssn|private key)\b/i
const EXPLICIT_MEMORY_TRIGGER = /\b(remember that|please remember|my favorite|i prefer|my preferred)\b/i

export async function maybeExtractAndSaveMemory(
  db: PrismaClient,
  userId: string,
  userMessage: string,
): Promise<boolean> {
  const trimmed = userMessage.trim()
  if (trimmed.length < 10 || trimmed.length > 500) return false
  if (!EXPLICIT_MEMORY_TRIGGER.test(trimmed)) return false
  if (SENSITIVE_MEMORY_PATTERN.test(trimmed)) return false

  const store = await readUserMemoryStore(db, userId)
  if (!store.enabled || !store.consentAt) return false

  const category: MemoryCategory = /\b(prefer|favorite|like)\b/i.test(trimmed) ? 'preference' : 'fact'
  await addUserMemory(db, userId, trimmed, category, null)
  return true
}
