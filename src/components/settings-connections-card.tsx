'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { AlertCircle, CheckCircle2, KeyRound, LogOut, Plus, Trash2, Users } from 'lucide-react'

interface ByokConn {
  provider: string
  maskedKey: string
  updatedAt: string
}

interface TeamItem {
  id: string
  name: string
  members: Array<{ id: string; email: string; role: string; status: string }>
}

interface ComposioApifyStatus {
  configured: boolean
  connected: boolean
  statusUnavailable?: boolean
}

interface ApifyActorSummary {
  id?: string
  name?: string
}

export function SettingsConnectionsCard() {
  const [connections, setConnections] = useState<ByokConn[]>([])
  const [provider, setProvider] = useState('openai')
  const [apiKey, setApiKey] = useState('')
  const [savingKey, setSavingKey] = useState(false)

  const [teams, setTeams] = useState<TeamItem[]>([])
  const [teamName, setTeamName] = useState('')
  const [creatingTeam, setCreatingTeam] = useState(false)

  const [revokingSessions, setRevokingSessions] = useState(false)
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)
  const [composioStatus, setComposioStatus] = useState<ComposioApifyStatus | null>(null)
  const [composioBusy, setComposioBusy] = useState(false)
  const [apifyActors, setApifyActors] = useState<ApifyActorSummary[]>([])
  const [apifyActorCount, setApifyActorCount] = useState<number | null>(null)

  useEffect(() => {
    fetch('/api/byok')
      .then((r) => r.json())
      .then((d) => {
        if (d.connections) setConnections(d.connections)
      })
      .catch(() => {})
    fetch('/api/teams')
      .then((r) => r.json())
      .then((d) => {
        if (d.teams) setTeams(d.teams)
      })
      .catch(() => {})
    fetch('/api/integrations/composio-apify')
      .then((r) => r.json())
      .then((d: ComposioApifyStatus) => setComposioStatus(d))
      .catch(() => setComposioStatus({ configured: false, connected: false, statusUnavailable: true }))
  }, [])

  async function runComposioApifyAction(action: 'connect' | 'test') {
    if (composioBusy) return
    setComposioBusy(true)
    setFeedback(null)
    try {
      const res = await fetch('/api/integrations/composio-apify', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action }),
      })
      const data = await res.json()
      if (!res.ok) {
        setFeedback({ tone: 'error', text: data.error || 'Composio could not complete the request.' })
        return
      }
      if (action === 'connect' && typeof data.redirectUrl === 'string') {
        window.location.assign(data.redirectUrl)
        return
      }
      if (action === 'test' && Array.isArray(data.actors)) {
        setApifyActors(data.actors)
        setApifyActorCount(typeof data.count === 'number' ? data.count : data.actors.length)
        setComposioStatus((current) => current ? { ...current, connected: true } : current)
        setFeedback({ tone: 'success', text: `Read-only Apify actor list completed through Composio (${data.count} actors returned).` })
      }
    } catch {
      setFeedback({ tone: 'error', text: 'Network error while contacting Composio.' })
    } finally {
      setComposioBusy(false)
    }
  }

  async function saveKey(e: FormEvent) {
    e.preventDefault()
    if (savingKey || apiKey.trim().length < 10) return
    setSavingKey(true)
    setFeedback(null)
    try {
      const res = await fetch('/api/byok', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ provider, apiKey }),
      })
      const data = await res.json()
      if (res.ok) {
        setConnections(data.connections)
        setApiKey('')
        setFeedback({ tone: 'success', text: `Encrypted ${provider} key saved.` })
      } else {
        setFeedback({ tone: 'error', text: data.error || 'Could not save key.' })
      }
    } catch {
      setFeedback({ tone: 'error', text: 'Network error while saving key.' })
    } finally {
      setSavingKey(false)
    }
  }

  async function revokeKey(prov: string) {
    setFeedback(null)
    try {
      const res = await fetch(`/api/byok?provider=${encodeURIComponent(prov)}`, { method: 'DELETE' })
      const data = await res.json()
      if (res.ok) {
        setConnections(data.connections)
        setFeedback({ tone: 'success', text: `Revoked ${prov} key.` })
      } else {
        setFeedback({ tone: 'error', text: data.error || 'Could not revoke key.' })
      }
    } catch {
      setFeedback({ tone: 'error', text: 'Network error while revoking key.' })
    }
  }

  async function createTeam(e: FormEvent) {
    e.preventDefault()
    if (!teamName.trim() || creatingTeam) return
    setCreatingTeam(true)
    setFeedback(null)
    try {
      const res = await fetch('/api/teams', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'create_team', name: teamName.trim() }),
      })
      const data = await res.json()
      if (res.ok) {
        setTeams(data.teams)
        setTeamName('')
        setFeedback({ tone: 'success', text: 'Team workspace created.' })
      } else {
        setFeedback({ tone: 'error', text: data.error || 'Could not create team.' })
      }
    } catch {
      setFeedback({ tone: 'error', text: 'Network error while creating team.' })
    } finally {
      setCreatingTeam(false)
    }
  }

  async function revokeAllSessions() {
    if (revokingSessions) return
    setRevokingSessions(true)
    setFeedback(null)
    try {
      const res = await fetch('/api/auth/revoke-sessions', { method: 'POST' })
      if (res.ok) {
        setFeedback({
          tone: 'success',
          text: 'All active sessions signed out. Other devices will need to sign in again.',
        })
      } else {
        const data = await res.json().catch(() => ({}))
        setFeedback({ tone: 'error', text: data.error || 'Could not revoke active sessions.' })
      }
    } catch {
      setFeedback({ tone: 'error', text: 'Network error while revoking sessions.' })
    } finally {
      setRevokingSessions(false)
    }
  }

  return (
    <div data-motion-id="MOTION-000305" className="omni-card-stagger space-y-6">
      {feedback && (
        <div
          role="status"
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-xs font-medium ${
            feedback.tone === 'success'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              : 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
          }`}
        >
          {feedback.tone === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* AI Connections (BYOK) */}
      <section className="omni-card space-y-4 p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--omni-accent-soft)] text-[var(--omni-accent)]">
            <KeyRound className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-[var(--omni-text)]">AI Connections (BYOK)</h2>
            <p className="mt-0.5 text-xs text-[var(--omni-text-muted)]">
              Connect your own provider keys. Keys are encrypted at rest with AES-256-GCM and never stored in browser storage.
            </p>
          </div>
        </div>

        <form onSubmit={saveKey} className="flex flex-wrap gap-2">
          <select
            aria-label="Provider"
            value={provider}
            onChange={(e) => setProvider(e.target.value)}
            className="omni-input h-9 w-36 py-1.5 text-xs"
          >
            <option value="openai">OpenAI</option>
            <option value="anthropic">Anthropic</option>
            <option value="gemini">Google Gemini</option>
            <option value="deepseek">DeepSeek</option>
            <option value="groq">Groq</option>
          </select>
          <input
            type="password"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder="Paste API key…"
            aria-label="Provider API key"
            className="omni-input h-9 min-w-[200px] flex-1 py-1.5 text-xs"
          />
          <button
            type="submit"
            disabled={savingKey || apiKey.trim().length < 10}
            className="omni-btn-primary h-9 px-3.5 text-xs"
          >
            {savingKey ? 'Saving…' : 'Connect'}
          </button>
        </form>

        {connections.length > 0 && (
          <ul className="space-y-2">
            {connections.map((c) => (
              <li
                key={c.provider}
                className="flex items-center justify-between rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)]/40 px-3.5 py-2.5 text-xs"
              >
                <span className="flex items-center gap-2">
                  <strong className="font-semibold uppercase text-[var(--omni-text)]">{c.provider}</strong>
                  <span className="font-mono text-[var(--omni-text-muted)]">{c.maskedKey}</span>
                </span>
                <button
                  type="button"
                  onClick={() => void revokeKey(c.provider)}
                  className="rounded-md p-1 text-[var(--omni-text-muted)] transition-colors hover:text-rose-500"
                  title="Revoke key"
                  aria-label={`Revoke ${c.provider} key`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-[var(--omni-text-muted)]">For local private models, run Ollama on your machine.</p>
      </section>

      {/* Team Collaboration */}
      <section className="omni-card space-y-4 p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--omni-accent-soft)] text-[var(--omni-accent)]">
            <Users className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-[var(--omni-text)]">Team Collaboration</h2>
            <p className="mt-0.5 text-xs text-[var(--omni-text-muted)]">
              Create shared workspaces with role-based member access. Private memories remain isolated.
            </p>
          </div>
        </div>

        <form onSubmit={createTeam} className="flex gap-2">
          <input
            type="text"
            value={teamName}
            onChange={(e) => setTeamName(e.target.value)}
            placeholder="New team workspace name…"
            aria-label="New team workspace name"
            className="omni-input h-9 flex-1 py-1.5 text-xs"
          />
          <button
            type="submit"
            disabled={creatingTeam || !teamName.trim()}
            className="omni-btn-secondary h-9 px-3.5 text-xs"
          >
            <Plus className="h-3.5 w-3.5" />
            {creatingTeam ? 'Creating…' : 'Create Team'}
          </button>
        </form>

        {teams.length > 0 && (
          <ul className="space-y-2">
            {teams.map((t) => (
              <li
                key={t.id}
                className="flex items-center justify-between rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)]/40 px-3.5 py-2.5 text-xs"
              >
                <span className="font-semibold text-[var(--omni-text)]">{t.name}</span>
                <span className="omni-badge font-mono text-[11px]">{t.members.length} member(s)</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Composio + Apify */}
      <section className="omni-card space-y-4 p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--omni-accent-soft)] text-[var(--omni-accent)]">
            <KeyRound className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-[var(--omni-text)]">Composio integration · Apify</h2>
            <p className="mt-0.5 text-xs text-[var(--omni-text-muted)]">
              Authorize Apify through Composio, then make a read-only tool call to list your actors. Credentials stay on the server.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="omni-badge text-[11px]">
            {composioStatus === null ? 'Checking…' : composioStatus.statusUnavailable ? 'Status unavailable' : !composioStatus.configured ? 'Server key not configured' : composioStatus.connected ? 'Apify connected' : 'Ready to connect'}
          </span>
          {composioStatus?.configured && (
            <>
              <button
                type="button"
                disabled={composioBusy}
                onClick={() => void runComposioApifyAction('connect')}
                className="omni-btn-secondary h-9 px-3.5 text-xs"
              >
                {composioBusy ? 'Working…' : composioStatus.connected ? 'Reconnect Apify' : 'Connect Apify'}
              </button>
              <button
                type="button"
                disabled={composioBusy || !composioStatus.connected}
                onClick={() => void runComposioApifyAction('test')}
                className="omni-btn-primary h-9 px-3.5 text-xs"
              >
                {composioBusy ? 'Working…' : 'Run first read-only tool call'}
              </button>
            </>
          )}
        </div>

        {!composioStatus?.configured && composioStatus !== null && (
          <p className="text-xs text-[var(--omni-text-muted)]">
            Add a newly rotated <code>COMPOSIO_API_KEY</code> to the server&apos;s <code>.env.local</code>, then restart the app. Do not enter integration secrets in this page.
          </p>
        )}

        {apifyActorCount !== null && (
          <div className="rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)]/40 p-3.5">
            <p className="text-xs font-medium text-[var(--omni-text)]">First tool call returned {apifyActorCount} actor(s)</p>
            {apifyActors.length > 0 && (
              <ul className="mt-2 space-y-1 text-xs text-[var(--omni-text-muted)]">
                {apifyActors.map((actor, index) => (
                  <li key={`${actor.id ?? 'actor'}-${index}`}>{actor.name ?? actor.id ?? 'Unnamed actor'}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>

      {/* Active Sessions */}
      <section className="omni-card flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
        <div className="max-w-xl">
          <h2 className="text-sm font-semibold text-[var(--omni-text)]">Active Sessions</h2>
          <p className="mt-0.5 text-xs text-[var(--omni-text-muted)]">
            Invalidate all active session tokens across browsers and devices by rotating your session version.
          </p>
        </div>
        <button
          type="button"
          disabled={revokingSessions}
          onClick={() => void revokeAllSessions()}
          className="omni-btn-secondary h-9 px-3.5 text-xs"
        >
          <LogOut className="h-3.5 w-3.5" />
          {revokingSessions ? 'Signing out…' : 'Sign out all devices'}
        </button>
      </section>
    </div>
  )
}
