'use client'

import { useEffect, useState } from 'react'
import { Clock, Globe, Pause, Play, Plus, RefreshCw, Trash2, Webhook } from 'lucide-react'

interface AutomationTask {
  id: string
  kind: 'research_briefing' | 'recurring_task' | 'website_monitor' | 'webhook_trigger'
  title: string
  target: string
  cadence: 'manual' | 'daily' | 'weekly'
  status: 'active' | 'paused' | 'canceled'
  webhookSecret?: string
  lastRunAt?: string
  nextRunAt?: string
  failureCount: number
  runHistory: Array<{ ranAt: string; ok: boolean; summary: string; durationMs: number }>
}

export function AutomationHubCard() {
  const [tasks, setTasks] = useState<AutomationTask[]>([])
  const [kind, setKind] = useState<AutomationTask['kind']>('website_monitor')
  const [title, setTitle] = useState('')
  const [target, setTarget] = useState('')
  const [cadence, setCadence] = useState<'manual' | 'daily' | 'weekly'>('daily')
  const [authorized, setAuthorized] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    fetch('/api/automation/schedules', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && Array.isArray(d?.tasks)) setTasks(d.tasks)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  async function createTask() {
    if (!title.trim() || !target.trim() || !authorized) return
    setBusyId('create')
    setError('')
    try {
      const res = await fetch('/api/automation/schedules', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'create', kind, title: title.trim(), target: target.trim(), cadence, authorized: true }),
      })
      const d = await res.json()
      if (!res.ok) throw new Error(d.error || 'Could not schedule task.')
      setTasks(d.tasks ?? [])
      setTitle('')
      setTarget('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Schedule error.')
    } finally {
      setBusyId(null)
    }
  }

  async function mutate(action: 'pause' | 'resume' | 'cancel' | 'run_now', id: string) {
    setBusyId(id)
    setError('')
    try {
      const res = await fetch('/api/automation/schedules', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action, id }),
      })
      const d = await res.json()
      if (!res.ok) throw new Error(d.error || 'Action failed.')
      setTasks(d.tasks ?? [])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.')
    } finally {
      setBusyId(null)
    }
  }

  async function removeTask(id: string) {
    const res = await fetch(`/api/automation/schedules?id=${encodeURIComponent(id)}`, { method: 'DELETE' })
    if (res.ok) {
      const d = await res.json()
      setTasks(d.tasks ?? [])
    }
  }

  return (
    <section data-motion-id="MOTION-000295" className="omni-card omni-section-settle p-5 space-y-4 mt-6" aria-label="Recurring Tasks, Website Monitor, and Webhook Triggers">
      <div>
        <h2 className="text-sm font-semibold flex items-center gap-2" style={{ color: 'var(--omni-text)' }}>
          <Clock className="h-4 w-4 text-sky-400" aria-hidden="true" />
          Recurring Scheduler, Website Monitor &amp; Signed Webhooks
        </h2>
        <p className="text-xs mt-0.5" style={{ color: 'var(--omni-text-muted)' }}>
          Schedule opted-in research briefings, monitor permitted HTTPS pages for SHA-256 content changes, or provision HMAC-signed webhooks.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
        <select value={kind} onChange={(e) => setKind(e.target.value as AutomationTask['kind'])} className="omni-input h-9 px-2 text-xs">
          <option value="website_monitor">Website Change Monitor</option>
          <option value="research_briefing">Scheduled Research Briefing</option>
          <option value="recurring_task">Recurring AI Task</option>
          <option value="webhook_trigger">Signed Webhook Event</option>
        </select>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Schedule title…" className="omni-input h-9 px-2.5 text-xs" />
        <input
          value={target}
          onChange={(e) => setTarget(e.target.value)}
          placeholder={kind === 'website_monitor' ? 'https://docs.example.com' : 'Topic or event identifier'}
          className="omni-input h-9 px-2.5 text-xs"
        />
        <div className="flex gap-1.5">
          <select value={cadence} onChange={(e) => setCadence(e.target.value as typeof cadence)} className="omni-input h-9 px-2 text-xs">
            <option value="manual">Manual</option>
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
          </select>
          <button
            type="button"
            disabled={busyId === 'create' || !title.trim() || !target.trim() || !authorized}
            onClick={() => void createTask()}
            className="omni-btn-primary h-9 px-3 text-xs inline-flex items-center gap-1"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add
          </button>
        </div>
      </div>

      <label className="inline-flex items-center gap-2 text-[11px] cursor-pointer" style={{ color: 'var(--omni-text-muted)' }}>
        <input type="checkbox" checked={authorized} onChange={(e) => setAuthorized(e.target.checked)} />
        I explicitly authorize executing this scheduled check or webhook against the specified target.
      </label>

      {error && <p className="text-xs text-rose-500">{error}</p>}

      {tasks.length > 0 && (
        <div className="space-y-2">
          {tasks.map((task) => (
            <div key={task.id} className="rounded-xl border p-3 text-xs space-y-1.5" style={{ borderColor: 'var(--omni-border)' }}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {task.kind === 'website_monitor' ? <Globe className="h-3.5 w-3.5 text-sky-400 shrink-0" /> : task.kind === 'webhook_trigger' ? <Webhook className="h-3.5 w-3.5 text-violet-400 shrink-0" /> : <Clock className="h-3.5 w-3.5 text-emerald-400 shrink-0" />}
                  <span className="font-semibold truncate" style={{ color: 'var(--omni-text)' }}>{task.title}</span>
                  <span className="rounded border px-1.5 py-0.5 font-mono text-[10px]" style={{ borderColor: 'var(--omni-border)' }}>
                    {task.status} · {task.cadence}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button type="button" disabled={busyId === task.id || task.status === 'canceled'} onClick={() => void mutate('run_now', task.id)} className="omni-btn-secondary h-7 px-2 text-[11px] inline-flex items-center gap-1">
                    <RefreshCw className={`h-3 w-3 ${busyId === task.id ? 'animate-spin' : ''}`} />
                    Run Now
                  </button>
                  {task.status === 'active' ? (
                    <button type="button" onClick={() => void mutate('pause', task.id)} className="omni-btn-secondary h-7 px-2 text-[11px] inline-flex items-center gap-1">
                      <Pause className="h-3 w-3" />
                      Pause
                    </button>
                  ) : task.status === 'paused' ? (
                    <button type="button" onClick={() => void mutate('resume', task.id)} className="omni-btn-secondary h-7 px-2 text-[11px] inline-flex items-center gap-1">
                      <Play className="h-3 w-3" />
                      Resume
                    </button>
                  ) : null}
                  <button type="button" onClick={() => void removeTask(task.id)} aria-label={`Delete ${task.title}`} className="text-rose-400 hover:text-rose-300 p-1">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              {task.webhookSecret && (
                <div className="font-mono text-[10px] truncate" style={{ color: 'var(--omni-text-subtle)' }}>
                  Endpoint: /api/automation/webhook/{task.id} · HMAC header: x-omni-webhook-signature
                </div>
              )}
              {task.runHistory[0] && (
                <div className="text-[11px]" style={{ color: task.runHistory[0].ok ? 'var(--omni-text-muted)' : '#f43f5e' }}>
                  Last run ({task.runHistory[0].durationMs}ms): {task.runHistory[0].summary}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
