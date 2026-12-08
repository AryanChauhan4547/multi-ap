'use client'

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  Activity,
  Bot,
  Building2,
  CheckCircle2,
  Clock,
  ExternalLink,
  GitBranch,
  Lock,
  Plus,
  RefreshCw,
  ShieldCheck,
  Unplug,
} from 'lucide-react'
import { AgentActivityPulse } from '@/components/motion/ai-workflow/AgentActivityPulse'
import { ExecutionTimelineAnimation } from '@/components/motion/ai-workflow/ExecutionTimelineAnimation'
import { ElasticTabIndicator } from '@/components/motion/controls/ElasticTabIndicator'
import { AnimatedNumber } from '@/components/motion/app-interactions/AnimatedNumber'
import { useMotion } from '@/providers/MotionProvider'

type PaperclipAgent = {
  id: string
  name: string
  role: string
  title: string
  status: string
  capabilities: string[]
}

type PaperclipTask = {
  id: string
  identifier?: string
  title: string
  status: string
  priority?: string
  updatedAt?: string
  assigneeAgentId?: string | null
}

type PaperclipConnection = {
  companyName: string
  scopes: string[]
  expiresAt: string
}

type ConnectionStatus =
  | 'checking'
  | 'disabled'
  | 'available'
  | 'authorization_pending'
  | 'connected'
  | 'error'

const AUTH_MESSAGES: Record<string, string> = {
  disabled: 'Paperclip integration is disabled for this account. Enable its feature flag to connect.',
  setup_failed: 'Could not start Paperclip authorization. Verify Paperclip is running and its OAuth metadata is reachable.',
  authorization_denied: 'Paperclip authorization was denied. No credentials were saved.',
  invalid_oauth_state: 'The Paperclip authorization state could not be verified or expired. Start a new connection.',
  connection_failed: 'Paperclip authorization returned, but verifying the connection failed. Check Paperclip access and retry.',
  connected: 'Connected to Paperclip with verified server-side credentials.',
}

export function PaperclipOrchestrationCenter() {
  const { effectiveQuality } = useMotion()
  const isStatic = effectiveQuality === 'static'
  const [status, setStatus] = useState<ConnectionStatus>('checking')
  const [connection, setConnection] = useState<PaperclipConnection | null>(null)
  const [agents, setAgents] = useState<PaperclipAgent[]>([])
  const [tasks, setTasks] = useState<PaperclipTask[]>([])
  const [subView, setSubView] = useState<'overview' | 'agents' | 'tasks'>('overview')
  const [taskFilter, setTaskFilter] = useState<string>('all')
  const [selectedAgent, setSelectedAgent] = useState('')
  const [taskTitle, setTaskTitle] = useState('')
  const [taskDescription, setTaskDescription] = useState('')
  const [pending, setPending] = useState(false)
  const [notice, setNotice] = useState('')

  const hasWriteScope = useMemo(
    () => Boolean(connection?.scopes?.includes('paperclip:write')),
    [connection],
  )

  const fetchPaperclip = useCallback(async () => {
    const res = await fetch('/api/integrations/paperclip', { cache: 'no-store' })
    const data = await res.json()
    if (!res.ok) throw new Error(data.error || 'Could not read Paperclip connection status.')

    let listedAgents: PaperclipAgent[] = []
    let listedTasks: PaperclipTask[] = []

    if (data.connected) {
      const [agentsRes, tasksRes] = await Promise.all([
        fetch('/api/integrations/paperclip/agents', { cache: 'no-store' }),
        fetch('/api/integrations/paperclip/tasks', { cache: 'no-store' }),
      ])
      const agentsData = await agentsRes.json()
      if (!agentsRes.ok) throw new Error(agentsData.error || 'Could not load Paperclip agents.')
      listedAgents = Array.isArray(agentsData.agents) ? agentsData.agents : []

      const tasksData = await tasksRes.json()
      if (!tasksRes.ok) throw new Error(tasksData.error || 'Could not load Paperclip tasks.')
      listedTasks = Array.isArray(tasksData.tasks) ? tasksData.tasks : []
    }

    return {
      enabled: Boolean(data.enabled),
      connected: Boolean(data.connected),
      connection: (data.connection as PaperclipConnection | null) ?? null,
      agents: listedAgents,
      tasks: listedTasks,
    }
  }, [])

  const load = useCallback(
    async (clearPending = false) => {
      setStatus('checking')
      setNotice('')
      try {
        const data = await fetchPaperclip()
        setConnection(data.connection)
        setAgents(data.agents)
        setTasks(data.tasks)
        setSelectedAgent((cur) => cur || data.agents[0]?.id || '')
        const outcome = new URLSearchParams(window.location.search).get('paperclip')
        if (outcome && AUTH_MESSAGES[outcome]) {
          setNotice(AUTH_MESSAGES[outcome])
        }
        if (clearPending || outcome) {
          window.sessionStorage.removeItem('paperclip_oauth_pending')
        }
        setStatus(
          data.connected
            ? 'connected'
            : data.enabled
              ? window.sessionStorage.getItem('paperclip_oauth_pending')
                ? 'authorization_pending'
                : 'available'
              : 'disabled',
        )
      } catch (err) {
        setStatus('error')
        setNotice(err instanceof Error ? err.message : 'Paperclip service unreachable.')
      }
    },
    [fetchPaperclip],
  )

  useEffect(() => {
    let active = true
    void fetchPaperclip()
      .then((data) => {
        if (!active) return
        setConnection(data.connection)
        setAgents(data.agents)
        setTasks(data.tasks)
        setSelectedAgent((cur) => cur || data.agents[0]?.id || '')
        const outcome = new URLSearchParams(window.location.search).get('paperclip')
        if (outcome && AUTH_MESSAGES[outcome]) {
          setNotice(AUTH_MESSAGES[outcome])
        }
        if (outcome) {
          window.sessionStorage.removeItem('paperclip_oauth_pending')
        }
        setStatus(
          data.connected
            ? 'connected'
            : data.enabled
              ? window.sessionStorage.getItem('paperclip_oauth_pending')
                ? 'authorization_pending'
                : 'available'
              : 'disabled',
        )
      })
      .catch((err) => {
        if (!active) return
        setStatus('error')
        setNotice(err instanceof Error ? err.message : 'Paperclip service unreachable.')
      })
    return () => {
      active = false
    }
  }, [fetchPaperclip])

  async function handleDisconnect() {
    setPending(true)
    setNotice('')
    try {
      const res = await fetch('/api/integrations/paperclip', { method: 'DELETE' })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to revoke Paperclip connection.')
      setConnection(null)
      setAgents([])
      setTasks([])
      await load(true)
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Disconnect failed.')
    } finally {
      setPending(false)
    }
  }

  async function handleCreateTask(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!hasWriteScope || !selectedAgent || !taskTitle.trim() || pending) return
    setPending(true)
    setNotice('Submitting authorized task to Paperclip…')
    try {
      const res = await fetch('/api/integrations/paperclip/tasks', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          requestId: crypto.randomUUID(),
          title: taskTitle.trim(),
          description: taskDescription.trim() || taskTitle.trim(),
          assigneeAgentId: selectedAgent,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Paperclip rejected the task request.')
      setTaskTitle('')
      setTaskDescription('')
      setNotice('Task accepted by Paperclip. Refreshing task history…')
      await load()
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Task creation failed.')
    } finally {
      setPending(false)
    }
  }

  const filteredTasks = useMemo(() => {
    if (taskFilter === 'all') return tasks
    return tasks.filter((t) => t.status.toLowerCase() === taskFilter.toLowerCase())
  }, [taskFilter, tasks])

  const agentById = useMemo(() => {
    const map = new Map<string, PaperclipAgent>()
    for (const a of agents) map.set(a.id, a)
    return map
  }, [agents])

  const taskProgressPct = useMemo(() => {
    if (status === 'connected') {
      if (tasks.length === 0) return 0
      const completed = tasks.filter(
        (t) => t.status.toLowerCase() === 'done' || t.status.toLowerCase() === 'completed',
      ).length
      const inProgress = tasks.filter((t) => t.status.toLowerCase() === 'in_progress').length
      return Math.min(100, Math.round(((completed + inProgress * 0.4) / tasks.length) * 100))
    }
    return status === 'disabled' ? 0 : status === 'authorization_pending' ? 50 : 25
  }, [status, tasks])

  const statusPill =
    status === 'connected'
      ? { label: 'Connected', tone: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 border-emerald-500/25' }
      : status === 'checking'
        ? { label: 'Checking', tone: 'bg-[var(--ds-panel-2)] text-[var(--ds-text-2)] border-[var(--ds-line)]' }
        : status === 'disabled'
          ? { label: 'Disabled', tone: 'bg-[var(--ds-panel-2)] text-[var(--ds-text-3)] border-[var(--ds-line)]' }
          : status === 'error'
            ? { label: 'Unavailable', tone: 'bg-amber-500/12 text-amber-600 dark:text-amber-400 border-amber-500/25' }
            : { label: 'Not Connected', tone: 'bg-[var(--ds-panel-2)] text-[var(--ds-text-2)] border-[var(--ds-line)]' }

  return (
    <div className="space-y-5">
      {/* Orchestration Header & Connection State */}
      <div className="rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Building2 className="h-4 w-4 text-[var(--ds-text-2)]" strokeWidth={1.75} />
              <h2 className="text-[15px] font-semibold tracking-tight text-[var(--ds-text)]">
                Paperclip Orchestration Center
              </h2>
              <span
                key={`status-${status}`}
                data-motion-id="MOTION-000230"
                style={
                  !isStatic
                    ? { animation: 'omniChipPop 240ms cubic-bezier(0.34, 1.56, 0.64, 1) both' }
                    : undefined
                }
                className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors duration-200 ${statusPill.tone}`}
              >
                {statusPill.label}
              </span>
              {status === 'connected' && (
                <span
                  key={`scope-${hasWriteScope ? 'rw' : 'ro'}`}
                  style={
                    !isStatic
                      ? {
                          animation: 'omniChipPop 240ms cubic-bezier(0.34, 1.56, 0.64, 1) both',
                          animationDelay: '45ms',
                        }
                      : undefined
                  }
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--ds-line)] bg-[var(--ds-panel-2)] px-2 py-0.5 text-[11px] font-medium text-[var(--ds-text-2)]"
                >
                  {hasWriteScope ? (
                    <>
                      <ShieldCheck className="h-3 w-3 text-emerald-500" />
                      Read &amp; Write Authorized
                    </>
                  ) : (
                    <>
                      <Lock className="h-3 w-3 text-[var(--ds-text-3)]" />
                      Read-Only Access
                    </>
                  )}
                </span>
              )}
            </div>
            <p className="text-xs text-[var(--ds-text-2)]">
              {status === 'connected' && connection
                ? `Connected organization: ${connection.companyName}. Credentials remain encrypted server-side.`
                : 'Inspect connected Paperclip organizations, agent rosters, goals, and task execution history without duplicating native OmniAI agents.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void load()}
              disabled={status === 'checking' || pending}
              className="ds-btn-secondary inline-flex h-8 cursor-pointer items-center gap-1.5 px-2.5 text-xs font-medium disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${status === 'checking' ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>

            {status === 'connected' ? (
              <button
                type="button"
                onClick={handleDisconnect}
                disabled={pending}
                className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-red-500/25 bg-red-500/10 px-3 text-xs font-medium text-red-600 transition-colors hover:bg-red-500/15 dark:text-red-400"
              >
                <Unplug className="h-3.5 w-3.5" />
                <span>Disconnect</span>
              </button>
            ) : status === 'available' || status === 'authorization_pending' ? (
              <a
                href="/api/integrations/paperclip/connect?access=read"
                onClick={() => {
                  try {
                    window.sessionStorage.setItem('paperclip_oauth_pending', '1')
                  } catch {
                    // ignore
                  }
                }}
                className="ds-btn-primary inline-flex h-8 items-center gap-1.5 px-3 text-xs font-medium"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>Connect Paperclip (Read-Only)</span>
              </a>
            ) : null}
          </div>
        </div>

        {notice && (
          <div
            role="status"
            className="mt-4 rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-2)] px-3.5 py-2.5 text-xs text-[var(--ds-text-2)]"
          >
            {notice}
          </div>
        )}

        {/* Truthful Capability & Permission Matrix */}
        <div
          data-motion-id="MOTION-000229"
          className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-4"
        >
          <div
            style={!isStatic ? { animationDelay: '0ms' } : undefined}
            className={`rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-2)]/60 p-3 ${!isStatic ? 'omni-card-stagger' : ''}`}
          >
            <p className="text-[11px] text-[var(--ds-text-3)]">Organization</p>
            <p className="mt-0.5 truncate text-sm font-semibold text-[var(--ds-text)]">
              {connection?.companyName || 'Not connected'}
            </p>
          </div>
          <div
            style={!isStatic ? { animationDelay: '45ms' } : undefined}
            className={`rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-2)]/60 p-3 ${!isStatic ? 'omni-card-stagger' : ''}`}
          >
            <p className="text-[11px] text-[var(--ds-text-3)]">External Agents</p>
            <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[var(--ds-text)]">
              {status === 'connected' ? <AnimatedNumber value={agents.length} /> : '—'}
            </p>
          </div>
          <div
            style={!isStatic ? { animationDelay: '90ms' } : undefined}
            className={`rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-2)]/60 p-3 ${!isStatic ? 'omni-card-stagger' : ''}`}
          >
            <p className="text-[11px] text-[var(--ds-text-3)]">Tracked Tasks</p>
            <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[var(--ds-text)]">
              {status === 'connected' ? <AnimatedNumber value={tasks.length} /> : '—'}
            </p>
          </div>
          <div
            style={!isStatic ? { animationDelay: '135ms' } : undefined}
            className={`rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-2)]/60 p-3 ${!isStatic ? 'omni-card-stagger' : ''}`}
          >
            <p className="text-[11px] text-[var(--ds-text-3)]">Granted Scopes</p>
            <p className="mt-0.5 truncate font-mono text-xs font-medium text-[var(--ds-text)]">
              {connection?.scopes?.length ? connection.scopes.join(', ') : 'paperclip:read (pending)'}
            </p>
          </div>
        </div>
      </div>

      {/* Connected Orchestration Views */}
      {status === 'connected' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--ds-line)] pb-2">
            <ElasticTabIndicator
              ariaLabel="Paperclip views"
              activeId={subView}
              onChange={(id) => setSubView(id as 'overview' | 'agents' | 'tasks')}
              tabs={[
                { id: 'overview', label: 'Org Overview', icon: <GitBranch className="h-3.5 w-3.5" /> },
                { id: 'agents', label: `Agents (${agents.length})`, icon: <Bot className="h-3.5 w-3.5" /> },
                { id: 'tasks', label: `Tasks & Activity (${tasks.length})`, icon: <Activity className="h-3.5 w-3.5" /> },
              ]}
            />
            {connection?.expiresAt && (
              <span className="inline-flex items-center gap-1 text-[11px] text-[var(--ds-text-3)]">
                <Clock className="h-3 w-3" />
                Session valid until {new Date(connection.expiresAt).toLocaleTimeString()}
              </span>
            )}
          </div>

          {subView === 'overview' && (
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--ds-text-3)]">
                  Organization Roster
                </h3>
                {agents.length === 0 ? (
                  <p className="mt-3 text-xs text-[var(--ds-text-2)]">
                    No Paperclip agents were returned for {connection?.companyName}.
                  </p>
                ) : (
                  <div className="mt-3 divide-y divide-[var(--ds-line)]">
                    {agents.map((agent, idx) => (
                      <div
                        key={agent.id}
                        style={!isStatic ? { animationDelay: `${Math.min(idx, 8) * 40}ms` } : undefined}
                        className={`flex items-center justify-between gap-3 py-2.5 ${!isStatic ? 'omni-card-stagger' : ''}`}
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-[var(--ds-text)]">{agent.name}</p>
                          <p className="truncate text-[11px] text-[var(--ds-text-2)]">
                            {agent.title || agent.role}
                          </p>
                        </div>
                        <AgentActivityPulse
                          active={agent.status.toLowerCase() === 'running' || agent.status.toLowerCase() === 'active'}
                          label={agent.status}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--ds-text-3)]">
                    Recent Execution Timeline
                  </h3>
                  <span className="font-mono text-[11px] tabular-nums text-[var(--ds-text-3)]">
                    {taskProgressPct}%
                  </span>
                </div>
                <div
                  data-motion-id="MOTION-000231"
                  role="progressbar"
                  aria-valuenow={taskProgressPct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="Paperclip task completion progress"
                  className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--ds-panel-2)]"
                >
                  <div
                    className={`relative h-full overflow-hidden rounded-full bg-[var(--ds-accent)] ${
                      !isStatic ? 'transition-[width] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]' : ''
                    }`}
                    style={{ width: `${taskProgressPct}%` }}
                  >
                    {!isStatic && taskProgressPct > 0 && taskProgressPct < 100 && (
                      <span
                        aria-hidden="true"
                        className="omni-progress-silk pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/35 to-transparent"
                      />
                    )}
                  </div>
                </div>
                {tasks.length === 0 ? (
                  <p className="mt-3 text-xs text-[var(--ds-text-2)]">
                    No recent Paperclip tasks reported for this organization.
                  </p>
                ) : (
                  <div className="mt-3">
                    <ExecutionTimelineAnimation
                      items={tasks.slice(0, 6).map((task) => {
                        const assignee = task.assigneeAgentId ? agentById.get(task.assigneeAgentId) : null
                        return {
                          id: task.id,
                          title: `${task.identifier ? `${task.identifier} · ` : ''}${task.title}`,
                          meta: task.status,
                          status:
                            task.status === 'done' || task.status === 'completed'
                              ? 'done'
                              : task.status === 'in_progress'
                                ? 'active'
                                : 'pending',
                          detail: assignee ? `Assigned to ${assignee.name}` : 'Unassigned',
                        }
                      })}
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          {subView === 'agents' && (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {agents.length === 0 ? (
                <div className="col-span-full rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-6 text-center text-xs text-[var(--ds-text-2)]">
                  No Paperclip agents available in this organization.
                </div>
              ) : (
                agents.map((agent, idx) => (
                  <div
                    key={agent.id}
                    style={!isStatic ? { animationDelay: `${Math.min(idx, 8) * 45}ms` } : undefined}
                    className={`rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-4 ${
                      !isStatic
                        ? 'omni-card-stagger transition-[transform,border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:border-[var(--ds-line-strong)] hover:shadow-sm'
                        : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-[var(--ds-text)]">{agent.name}</p>
                        <p className="text-xs text-[var(--ds-text-2)]">{agent.title || agent.role}</p>
                      </div>
                      <span className="rounded-full border border-[var(--ds-line)] bg-[var(--ds-panel-2)] px-2 py-0.5 text-[10px] font-medium text-[var(--ds-text-2)]">
                        {agent.status}
                      </span>
                    </div>
                    <p className="mt-2 text-[11px] text-[var(--ds-text-3)]">
                      Provider: Paperclip (External · Read-Only Sync)
                    </p>
                    {agent.capabilities.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1">
                        {agent.capabilities.slice(0, 5).map((cap) => (
                          <span
                            key={cap}
                            className="rounded border border-[var(--ds-line)] bg-[var(--ds-panel-2)] px-1.5 py-0.5 text-[10px] text-[var(--ds-text-2)]"
                          >
                            {cap}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {subView === 'tasks' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {['all', 'todo', 'in_progress', 'done'].map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setTaskFilter(f)}
                      className={`h-7 cursor-pointer rounded-md border px-2.5 text-xs font-medium transition-colors ${
                        taskFilter === f
                          ? 'border-[var(--ds-line-strong)] bg-[var(--ds-panel-2)] text-[var(--ds-text)]'
                          : 'border-[var(--ds-line)] text-[var(--ds-text-2)] hover:text-[var(--ds-text)]'
                      }`}
                    >
                      {f === 'all' ? 'All' : f.replace('_', ' ')}
                    </button>
                  ))}
                </div>
              </div>

              {/* Write controls ONLY when paperclip:write scope is explicitly authorized */}
              {hasWriteScope ? (
                <form
                  onSubmit={handleCreateTask}
                  className="rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-4 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold text-[var(--ds-text)]">
                      Create Authorized Paperclip Task
                    </h3>
                    <span className="text-[11px] text-emerald-600 dark:text-emerald-400">
                      paperclip:write active
                    </span>
                  </div>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <input
                      value={taskTitle}
                      onChange={(e) => setTaskTitle(e.target.value)}
                      placeholder="Task title…"
                      required
                      className="h-9 rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-2)] px-3 text-xs text-[var(--ds-text)] outline-none focus:border-[var(--ds-line-strong)]"
                    />
                    <select
                      value={selectedAgent}
                      onChange={(e) => setSelectedAgent(e.target.value)}
                      className="h-9 rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-2)] px-3 text-xs text-[var(--ds-text)] outline-none"
                    >
                      {agents.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name} ({a.role})
                        </option>
                      ))}
                    </select>
                  </div>
                  <textarea
                    rows={2}
                    value={taskDescription}
                    onChange={(e) => setTaskDescription(e.target.value)}
                    placeholder="Task description and acceptance criteria…"
                    className="w-full rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-2)] p-2.5 text-xs text-[var(--ds-text)] outline-none focus:border-[var(--ds-line-strong)]"
                  />
                  <button
                    type="submit"
                    disabled={pending || !taskTitle.trim()}
                    className="ds-btn-primary inline-flex h-8 cursor-pointer items-center gap-1.5 px-3 text-xs font-medium disabled:opacity-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Assign Task</span>
                  </button>
                </form>
              ) : (
                <div className="flex items-center gap-2 rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-2)]/60 px-3.5 py-2.5 text-xs text-[var(--ds-text-2)]">
                  <Lock className="h-3.5 w-3.5 shrink-0 text-[var(--ds-text-3)]" />
                  <span>
                    Connected with read-only permissions (<code>paperclip:read</code>). Task creation and agent execution controls are disabled until write authorization is explicitly granted.
                  </span>
                </div>
              )}

              <div className="rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] divide-y divide-[var(--ds-line)]">
                {filteredTasks.length === 0 ? (
                  <p className="p-5 text-center text-xs text-[var(--ds-text-2)]">
                    No tasks match the selected filter.
                  </p>
                ) : (
                  filteredTasks.map((task) => {
                    const assignee = task.assigneeAgentId ? agentById.get(task.assigneeAgentId) : null
                    return (
                      <div key={task.id} className="flex items-center justify-between gap-3 px-4 py-3">
                        <div className="min-w-0">
                          <p className="truncate text-xs font-medium text-[var(--ds-text)]">
                            {task.identifier ? `${task.identifier} · ` : ''}
                            {task.title}
                          </p>
                          <p className="text-[11px] text-[var(--ds-text-3)]">
                            {assignee ? assignee.name : 'Unassigned'}
                            {task.updatedAt ? ` · Updated ${new Date(task.updatedAt).toLocaleString()}` : ''}
                          </p>
                        </div>
                        <span className="inline-flex items-center gap-1 rounded-full border border-[var(--ds-line)] bg-[var(--ds-panel-2)] px-2 py-0.5 text-[10px] font-medium text-[var(--ds-text-2)]">
                          <CheckCircle2 className="h-3 w-3" />
                          {task.status}
                        </span>
                      </div>
                    )
                  })
                )}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4 rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-6">
          <div className="max-w-xl space-y-2">
            <h3 className="text-sm font-semibold text-[var(--ds-text)]">
              {status === 'disabled'
                ? 'Paperclip integration is not enabled for this workspace'
                : status === 'error'
                  ? 'Paperclip service is currently unreachable'
                  : 'Connect an authorized Paperclip organization'}
            </h3>
            <p className="text-xs leading-relaxed text-[var(--ds-text-2)]">
              Paperclip orchestration connects via PKCE OAuth with server-side encrypted token storage. By default, OmniAI requests read-only access (<code>paperclip:read</code>) to inspect organizations, agents, goals, and task timelines without granting autonomous write or spend authority.
            </p>
            <p className="text-xs text-[var(--ds-text-3)]">
              Native OmniAI agents remain managed in the dedicated <strong>Agents</strong> workspace.
            </p>
          </div>
          <div
            data-motion-id="MOTION-000231"
            role="progressbar"
            aria-valuenow={taskProgressPct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Paperclip setup progress"
            className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--ds-panel-2)]"
          >
            <div
              className={`relative h-full overflow-hidden rounded-full bg-[var(--ds-accent)] ${
                !isStatic ? 'transition-[width] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]' : ''
              }`}
              style={{ width: `${taskProgressPct}%` }}
            >
              {!isStatic && taskProgressPct > 0 && (
                <span
                  aria-hidden="true"
                  className="omni-progress-silk pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/35 to-transparent"
                />
              )}
            </div>
          </div>
          <ExecutionTimelineAnimation
            items={[
              {
                id: 'pc-step-1',
                title: '1. Configure Paperclip OAuth Endpoint',
                meta: status === 'disabled' ? 'Disabled' : 'Required',
                status: status === 'disabled' ? 'pending' : 'active',
                detail: 'Set Paperclip server URL & PKCE OAuth client credentials in environment configuration.',
              },
              {
                id: 'pc-step-2',
                title: '2. Authorize Read-Only Organization Access',
                meta: 'paperclip:read',
                status: 'pending',
                detail: 'Connect an organization with explicit human-reviewed scopes.',
              },
              {
                id: 'pc-step-3',
                title: '3. Inspect Agent Rosters & Task Timelines',
                meta: 'Live Sync',
                status: 'pending',
                detail: 'Monitor active agents, delegated tasks, and execution checkpoints.',
              },
            ]}
          />
        </div>
      )}
    </div>
  )
}
