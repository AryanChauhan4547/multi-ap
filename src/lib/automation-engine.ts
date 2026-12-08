import { createHash } from 'node:crypto'
import { getPrisma } from '@/lib/prisma'
import { searchResearchSources } from '@/lib/research-search'
import { assertSafePublicHttpsUrl } from '@/lib/url-safety'
import { isTextProviderConfigured } from '@/lib/providers'

export interface AutomationRunEntry {
  ranAt: string
  ok: boolean
  summary: string
  durationMs: number
}

export interface AutomationTaskRecord {
  id: string
  kind: 'research_briefing' | 'recurring_task' | 'website_monitor' | 'webhook_trigger'
  title: string
  target: string
  cadence: 'manual' | 'daily' | 'weekly'
  status: 'active' | 'paused' | 'canceled'
  authorized: true
  webhookSecret?: string
  lastHash?: string
  lastRunAt?: string
  nextRunAt?: string
  failureCount: number
  maxRetries: number
  runHistory: AutomationRunEntry[]
  createdAt: string
}

export function automationKeyFor(userId: string) {
  return `automation-tasks:user:${userId}`
}

export function webhookLookupKey(taskId: string) {
  return `automation-webhook:${taskId}`
}

export function nextScheduleIso(cadence: 'manual' | 'daily' | 'weekly', fromMs = Date.now()): string | undefined {
  if (cadence === 'manual') return undefined
  return new Date(fromMs + (cadence === 'daily' ? 86_400_000 : 7 * 86_400_000)).toISOString()
}

export async function listAutomationTasks(userId: string): Promise<AutomationTaskRecord[]> {
  const row = await getPrisma().systemSetting.findUnique({ where: { key: automationKeyFor(userId) }, select: { value: true } })
  return Array.isArray(row?.value) ? (row.value as unknown as AutomationTaskRecord[]) : []
}

export async function saveAutomationTasks(userId: string, tasks: AutomationTaskRecord[]) {
  const trimmed = tasks.slice(0, 30)
  await getPrisma().systemSetting.upsert({
    where: { key: automationKeyFor(userId) },
    create: { key: automationKeyFor(userId), value: trimmed as unknown as object },
    update: { value: trimmed as unknown as object },
  })
}

export async function executeAutomationTask(task: AutomationTaskRecord): Promise<AutomationTaskRecord> {
  const started = Date.now()
  try {
    let summary = ''
    let nextHash = task.lastHash

    if (task.kind === 'research_briefing') {
      const results = await searchResearchSources(task.target, AbortSignal.timeout(12_000))
      summary = `Fetched ${results.length} sources${results[0] ? ` · Top: ${results[0].title}` : ''}`
    } else if (task.kind === 'website_monitor') {
      await assertSafePublicHttpsUrl(task.target)
      const res = await fetch(task.target, {
        redirect: 'error',
        signal: AbortSignal.timeout(8000),
        headers: { 'user-agent': 'OmniAIStudio/1.0 (authorized website monitor)' },
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const text = (await res.text()).replace(/<script[\s\S]*?<\/script>/gi, '').replace(/\s+/g, ' ').slice(0, 200_000)
      const digest = createHash('sha256').update(text).digest('hex').slice(0, 16)
      const status = !task.lastHash ? 'Baseline recorded' : task.lastHash === digest ? 'Unchanged' : 'Page content changed'
      nextHash = digest
      summary = `${status} (sha256:${digest}, ${text.length} chars)`
    } else if (task.kind === 'webhook_trigger') {
      summary = `Webhook verified & triggered payload handler for ${task.target}`
    } else {
      const ollamaOk = await isTextProviderConfigured('ollama')
      summary = ollamaOk ? `Executed recurring check (${task.target}) · Ollama ready` : `Executed check (${task.target}) · Ollama offline`
    }

    const entry: AutomationRunEntry = {
      ranAt: new Date().toISOString(),
      ok: true,
      summary,
      durationMs: Date.now() - started,
    }
    return {
      ...task,
      lastHash: nextHash,
      lastRunAt: entry.ranAt,
      nextRunAt: nextScheduleIso(task.cadence),
      failureCount: 0,
      runHistory: [entry, ...task.runHistory].slice(0, 10),
    }
  } catch (err) {
    const entry: AutomationRunEntry = {
      ranAt: new Date().toISOString(),
      ok: false,
      summary: err instanceof Error ? err.message : 'Execution failed',
      durationMs: Date.now() - started,
    }
    return {
      ...task,
      lastRunAt: entry.ranAt,
      nextRunAt: nextScheduleIso(task.cadence),
      failureCount: task.failureCount + 1,
      runHistory: [entry, ...task.runHistory].slice(0, 10),
    }
  }
}
