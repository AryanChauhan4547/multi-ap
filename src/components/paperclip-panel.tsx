'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { ExternalLink, RefreshCw, ShieldCheck, Unplug } from 'lucide-react'

type Agent = { id: string; name: string; role: string; title: string; status: string; capabilities: string[] }
type Task = { id: string; identifier?: string; title: string; status: string; priority?: string; updatedAt?: string; assigneeAgentId?: string | null }
type Connection = { companyName: string; scopes: string[]; expiresAt: string }
type PanelStatus = 'checking' | 'disabled' | 'available' | 'authorization_pending' | 'connected' | 'error'

const AUTHORIZATION_MESSAGES: Record<string, string> = {
  disabled: 'Paperclip integration is disabled for this account. Enable its feature flag to connect.',
  setup_failed: 'Could not start Paperclip authorization. Check that Paperclip is running and its OAuth settings are available, then retry.',
  authorization_denied: 'Paperclip authorization was denied. No connection was saved.',
  invalid_oauth_state: 'The Paperclip authorization could not be verified or has expired. Start a new connection.',
  connection_failed: 'Paperclip authorization returned, but the connection could not be verified. Check Paperclip access and retry.',
}

export function PaperclipPanel({ variant = 'agents' }: { variant?: 'agents' | 'workflow' }) {
  const [status, setStatus] = useState<PanelStatus>('checking')
  const [connected, setConnected] = useState(false)
  const [connection, setConnection] = useState<Connection | null>(null)
  const [agents, setAgents] = useState<Agent[]>([])
  const [selectedAgent, setSelectedAgent] = useState('')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [requestId, setRequestId] = useState<string | null>(null)
  const [result, setResult] = useState<unknown>(null)
  const [tasks, setTasks] = useState<Task[]>([])
  const [pending, setPending] = useState(false)
  const [notice, setNotice] = useState('')

  const fetchPaperclip = useCallback(async () => {
    const response = await fetch('/api/integrations/paperclip', { cache: 'no-store' })
    const data = await response.json()
    if (!response.ok) throw new Error(data.error || 'Could not read Paperclip connection status.')
    let listedAgents: Agent[] = []
    if (data.connected) {
      const agentsResponse = await fetch('/api/integrations/paperclip/agents', { cache: 'no-store' })
      const agentData = await agentsResponse.json()
      if (!agentsResponse.ok) throw new Error(agentData.error || 'Could not load authorized Paperclip agents.')
      listedAgents = agentData.agents
    }
    let taskHistory: Task[] = []
    if (data.connected) {
      const tasksResponse = await fetch('/api/integrations/paperclip/tasks', { cache: 'no-store' })
      const taskData = await tasksResponse.json()
      if (!tasksResponse.ok) throw new Error(taskData.error || 'Could not load Paperclip task history.')
      taskHistory = Array.isArray(taskData.tasks) ? taskData.tasks : []
    }
    return { enabled: Boolean(data.enabled), connected: Boolean(data.connected), connection: data.connection as Connection | null, agents: listedAgents, tasks: taskHistory }
  }, [])

  const load = useCallback(async (clearPending = false) => {
    setStatus('checking')
    setNotice('')
    try {
      const data = await fetchPaperclip()
      setConnected(data.connected)
      setConnection(data.connection)
      setAgents(data.agents)
      setTasks(data.tasks)
      setSelectedAgent((current) => current || data.agents[0]?.id || '')
      const outcome = new URLSearchParams(window.location.search).get('paperclip')
      if (outcome && AUTHORIZATION_MESSAGES[outcome]) {
        setNotice(AUTHORIZATION_MESSAGES[outcome])
        window.history.replaceState({}, '', `${window.location.pathname}${window.location.hash}`)
      }
      if (clearPending || outcome) window.sessionStorage.removeItem('paperclip_oauth_pending')
      setStatus(data.connected ? 'connected' : data.enabled
        ? window.sessionStorage.getItem('paperclip_oauth_pending') ? 'authorization_pending' : 'available'
        : 'disabled')
    } catch (error) {
      setStatus('error')
      setNotice(error instanceof Error ? error.message : 'Paperclip status unavailable. Check the local service and retry.')
    }
  }, [fetchPaperclip])

  useEffect(() => {
    let active = true
    void fetchPaperclip().then((data) => {
      if (!active) return
      setConnected(data.connected)
      setConnection(data.connection)
      setAgents(data.agents)
      setTasks(data.tasks)
      setSelectedAgent(data.agents[0]?.id || '')
      const outcome = new URLSearchParams(window.location.search).get('paperclip')
      if (outcome && AUTHORIZATION_MESSAGES[outcome]) {
        setNotice(AUTHORIZATION_MESSAGES[outcome])
        window.history.replaceState({}, '', `${window.location.pathname}${window.location.hash}`)
        window.sessionStorage.removeItem('paperclip_oauth_pending')
      }
      setStatus(data.connected ? 'connected' : data.enabled
        ? window.sessionStorage.getItem('paperclip_oauth_pending') ? 'authorization_pending' : 'available'
        : 'disabled')
    }).catch((error) => {
      if (!active) return
      setStatus('error')
      setNotice(error instanceof Error ? error.message : 'Paperclip status unavailable. Check the local service and retry.')
    })
    return () => { active = false }
  }, [fetchPaperclip])

  async function disconnect() {
    setPending(true)
    setNotice('')
    try {
      const response = await fetch('/api/integrations/paperclip', { method: 'DELETE' })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Could not revoke the Paperclip connection.')
      setAgents([])
      setTasks([])
      setResult(null)
      await load()
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Disconnect failed.') }
    finally { setPending(false) }
  }

  async function submitTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selectedAgent || pending) return
    setPending(true)
    setNotice('Submitting task to Paperclip…')
    setResult(null)
    try {
      const stableRequestId = requestId || crypto.randomUUID()
      setRequestId(stableRequestId)
      const response = await fetch('/api/integrations/paperclip/tasks', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ requestId: stableRequestId, title, description, assigneeAgentId: selectedAgent }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Paperclip could not accept this task.')
      setRequestId(null)
      setResult(data.result)
      setNotice('Paperclip accepted the task. Status will refresh every five seconds while this panel is open.')
      void load().catch(() => setNotice('Task was accepted. Task history could not refresh; use Refresh to try again.'))
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Task submission failed.') }
    finally { setPending(false) }
  }

  useEffect(() => {
    if (!result || !connected) return
    let stopped = false
    const current = result as { task?: { id?: string; status?: string }; id?: string }
    const taskId = current.task?.id ?? current.id
    if (!taskId) return
    const status = current.task?.status
    if (['done', 'completed', 'cancelled', 'failed'].includes((status || '').toLowerCase())) return
    const timer = window.setInterval(async () => {
      try {
        const response = await fetch(`/api/integrations/paperclip/tasks?taskId=${encodeURIComponent(taskId)}`, { cache: 'no-store' })
        const data = await response.json()
        if (!stopped && response.ok) setResult(data.result)
      } catch { /* a later poll can recover from a transient local connection error */ }
    }, 5000)
    return () => { stopped = true; window.clearInterval(timer) }
  }, [connected, result])

  const canWrite = Boolean(connection?.scopes.includes('paperclip:write'))
  const workflow = variant === 'workflow'

  return (
    <section data-motion-id="MOTION-000293" className="omni-card omni-section-settle space-y-4 p-5" aria-labelledby={`paperclip-heading-${variant}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[var(--omni-accent)]" />
            <h2 id={`paperclip-heading-${variant}`} className="text-sm font-semibold text-[var(--omni-text)]">Paperclip orchestration</h2>
            <span className="omni-badge text-[10px]">{{ checking: 'Checking…', disabled: 'Disabled', available: 'Available — Not Connected', authorization_pending: 'Authorization Pending', connected: 'Connected', error: 'Connection Error' }[status]}</span>
          </div>
          <p className="mt-1 text-xs text-[var(--omni-text-muted)]">
            {connection ? `Authorized company: ${connection.companyName}.` : 'Uses your separate, user-consented Paperclip OAuth connection.'}
          </p>
        </div>
        {status === 'connected' ? (
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => void load()} className="omni-btn-secondary" disabled={pending}>
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </button>
            <button type="button" onClick={() => void disconnect()} className="omni-btn-secondary" disabled={pending}>
              <Unplug className="h-3.5 w-3.5" /> Disconnect
            </button>
          </div>
        ) : status === 'available' ? (
          <a href="/api/integrations/paperclip/connect?access=read" onClick={() => {
            window.sessionStorage.setItem('paperclip_oauth_pending', '1')
            setStatus('authorization_pending')
            setNotice('Continue in Paperclip to sign in and review the requested access.')
          }} className="omni-btn-primary">
            Connect with read access <ExternalLink className="h-3.5 w-3.5" />
          </a>
        ) : status === 'error' ? <button type="button" onClick={() => void load(true)} className="omni-btn-secondary">Retry Connection</button>
          : status === 'authorization_pending' ? <button type="button" onClick={() => void load(true)} className="omni-btn-secondary">Check connection</button>
            : null}
      </div>

      {status === 'checking' && <p role="status" className="rounded-lg bg-[var(--omni-surface-2)] p-3 text-xs text-[var(--omni-text-muted)]">Checking the Paperclip feature flag and connection…</p>}
      {status === 'disabled' && <p className="rounded-lg bg-[var(--omni-surface-2)] p-3 text-xs text-[var(--omni-text-muted)]">Paperclip orchestration is disabled by the server feature flag or this account’s rollout policy.</p>}
      {status === 'authorization_pending' && <p role="status" className="rounded-lg bg-[var(--omni-surface-2)] p-3 text-xs text-[var(--omni-text-muted)]">Authorization is pending. Finish sign-in and consent in Paperclip, then check the connection here.</p>}

      {connected && !canWrite && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-[var(--omni-surface-2)] p-3">
          <p className="text-xs text-[var(--omni-text-muted)]">Read access can list agents and tasks. Creating tasks requires a separate Paperclip consent for write access.</p>
          <a href="/api/integrations/paperclip/connect?access=write" className="omni-btn-secondary">Authorize task creation</a>
        </div>
      )}

      {connected && agents.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2">
          {agents.map((agent) => (
            <article key={agent.id} className="rounded-lg border border-[var(--omni-border)] p-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-medium text-[var(--omni-text)]">{agent.name}</h3>
                <span className="omni-badge text-[10px]">{agent.status}</span>
              </div>
              <p className="mt-1 text-xs text-[var(--omni-text-muted)]">{agent.title || agent.role}</p>
              {agent.capabilities.length > 0 && <p className="mt-2 text-[11px] text-[var(--omni-text-muted)]">{agent.capabilities.join(' · ')}</p>}
            </article>
          ))}
        </div>
      )}

      {connected && workflow && canWrite && (
        <form onSubmit={(event) => void submitTask(event)} className="grid gap-3 border-t border-[var(--omni-border)] pt-4">
          <p className="text-xs font-medium text-[var(--omni-text)]">Send a workflow request to a Paperclip agent</p>
          <label className="text-xs text-[var(--omni-text-muted)]">Task title
            <input className="omni-input mt-1" required maxLength={200} value={title} onChange={(event) => setTitle(event.target.value)} />
          </label>
          <label className="text-xs text-[var(--omni-text-muted)]">Task details
            <textarea className="omni-input mt-1 min-h-24" required maxLength={20_000} value={description} onChange={(event) => setDescription(event.target.value)} />
          </label>
          <label className="text-xs text-[var(--omni-text-muted)]">Assigned agent
            <select className="omni-input mt-1" required value={selectedAgent} onChange={(event) => setSelectedAgent(event.target.value)}>
              {agents.map((agent) => <option key={agent.id} value={agent.id}>{agent.name} · {agent.status}</option>)}
            </select>
          </label>
          <div><button type="submit" className="omni-btn-primary" disabled={pending || !agents.length}>{pending ? 'Submitting…' : 'Create Paperclip task'}</button></div>
        </form>
      )}

      {connected && (
        <div className="space-y-2 border-t border-[var(--omni-border)] pt-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-xs font-semibold text-[var(--omni-text)]">Recent Paperclip tasks</h3>
            <span className="text-[11px] text-[var(--omni-text-muted)]">Latest {tasks.length} shown</span>
          </div>
          {tasks.length ? <ul className="divide-y divide-[var(--omni-border)] rounded-lg border border-[var(--omni-border)]">
            {tasks.map((task) => <li key={task.id}>
              <button type="button" onClick={async () => {
                setPending(true)
                try {
                  const response = await fetch(`/api/integrations/paperclip/tasks?taskId=${encodeURIComponent(task.id)}`, { cache: 'no-store' })
                  const data = await response.json()
                  if (!response.ok) throw new Error(data.error || 'Could not read this Paperclip task.')
                  setResult(data.result)
                  setNotice('Showing the latest Paperclip task status and history.')
                } catch (error) { setNotice(error instanceof Error ? error.message : 'Could not read this Paperclip task.') }
                finally { setPending(false) }
              }} disabled={pending} className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left hover:bg-[var(--omni-surface-2)] disabled:opacity-60">
                <span className="min-w-0"><span className="block truncate text-xs font-medium text-[var(--omni-text)]">{task.identifier ? `${task.identifier} · ` : ''}{task.title}</span>
                  <span className="text-[10px] text-[var(--omni-text-muted)]">{task.updatedAt ? `Updated ${new Date(task.updatedAt).toLocaleString()}` : 'Paperclip task'}</span></span>
                <span className="omni-badge shrink-0 text-[10px]">{task.status}</span>
              </button>
            </li>)}
          </ul> : <p className="rounded-lg bg-[var(--omni-surface-2)] p-3 text-xs text-[var(--omni-text-muted)]">No Paperclip tasks were returned for this company.</p>}
        </div>
      )}

      {result !== null && <pre className="max-h-64 overflow-auto rounded-lg bg-[var(--omni-surface-2)] p-3 text-[11px] text-[var(--omni-text-muted)]">{JSON.stringify(result, null, 2)}</pre>}
      {notice && <p role={status === 'error' ? 'alert' : 'status'} className="text-xs text-[var(--omni-text-muted)]">{notice}</p>}
    </section>
  )
}
