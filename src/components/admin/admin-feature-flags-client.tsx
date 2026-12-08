'use client'

import React, { FormEvent, useState } from 'react'
import { Flag, Plus, Save, Trash2 } from 'lucide-react'
import {
  AdminEmptyState,
  AdminNoticeBanner,
  AdminPageHeader,
  AdminPanelCard,
  StatusBadge,
} from './admin-ui'

const ROLE_OPTIONS = ['USER', 'ADMIN', 'SUPER_ADMIN'] as const
type AllowedRole = (typeof ROLE_OPTIONS)[number]

type FlagRow = {
  id: string
  key: string
  name: string
  description: string | null
  enabled: boolean
  rolloutPercentage: number
  allowedRoles: string[]
  updatedAt: string
  updatedByEmail: string
}

function FlagItemRow({
  flag,
  busy,
  onToggle,
  onSaveTargeting,
  onDelete,
}: {
  flag: FlagRow
  busy: boolean
  onToggle: (flag: FlagRow) => Promise<void>
  onSaveTargeting: (flag: FlagRow, rolloutPercentage: number, allowedRoles: AllowedRole[]) => Promise<void>
  onDelete: (flag: FlagRow) => Promise<void>
}) {
  const [rollout, setRollout] = useState(String(flag.rolloutPercentage))
  const [roles, setRoles] = useState<AllowedRole[]>(
    flag.allowedRoles.filter((r): r is AllowedRole => ROLE_OPTIONS.includes(r as AllowedRole)),
  )

  const parsedRollout = Number(rollout)
  const validRollout = Number.isInteger(parsedRollout) && parsedRollout >= 0 && parsedRollout <= 100
  const rolesChanged =
    roles.length !== flag.allowedRoles.length || roles.some((r) => !flag.allowedRoles.includes(r))
  const isDirty = parsedRollout !== flag.rolloutPercentage || rolesChanged

  function toggleRole(role: AllowedRole) {
    setRoles((prev) => (prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role]))
  }

  return (
    <div className="space-y-3 py-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-[var(--omni-text)]">{flag.name}</span>
            <span className="omni-badge rounded-md px-2 py-0.5 font-mono text-[11px]">{flag.key}</span>
            <StatusBadge tone={flag.enabled ? 'success' : 'neutral'} dot>
              {flag.enabled ? `Enabled · ${flag.rolloutPercentage}%` : 'Disabled'}
            </StatusBadge>
          </div>
          {flag.description && <p className="mt-1 text-xs text-[var(--omni-text-muted)]">{flag.description}</p>}
          <p className="mt-1 text-[11px] text-[var(--omni-text-subtle)]">
            Updated {new Date(flag.updatedAt).toLocaleString()} by {flag.updatedByEmail}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={busy}
            data-motion-id="MOTION-000323"
            onClick={() => void onToggle(flag)}
            className={`${flag.enabled ? 'omni-btn-secondary' : 'omni-btn-primary'} px-3 py-1.5 text-xs transition-transform duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.95]`}
          >
            {flag.enabled ? 'Disable' : 'Enable'}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void onDelete(flag)}
            className="rounded-xl border border-rose-500/30 p-2 text-rose-500 transition-colors hover:bg-rose-500/10 disabled:opacity-45"
            aria-label={`Delete ${flag.key}`}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)] px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-4">
          <label className="flex items-center gap-2 text-xs font-medium text-[var(--omni-text-muted)]">
            <span>Rollout %</span>
            <input
              type="number"
              min={0}
              max={100}
              step={1}
              value={rollout}
              onChange={(e) => setRollout(e.target.value)}
              className="omni-input w-20 rounded-lg px-2.5 py-1 font-mono text-xs tabular-nums"
            />
          </label>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="mr-1 font-medium text-[var(--omni-text-muted)]">Allowed roles:</span>
            {ROLE_OPTIONS.map((role) => {
              const active = roles.includes(role)
              return (
                <button
                  key={role}
                  type="button"
                  onClick={() => toggleRole(role)}
                  className={`rounded-lg border px-2 py-0.5 font-mono text-[11px] transition-colors ${
                    active
                      ? 'border-[var(--omni-accent)] bg-[var(--omni-accent-soft)] text-[var(--omni-accent)] font-medium'
                      : 'border-[var(--omni-border)] bg-[var(--omni-surface)] text-[var(--omni-text-muted)] hover:text-[var(--omni-text)]'
                  }`}
                >
                  {role}
                </button>
              )
            })}
            {roles.length === 0 && (
              <span className="ml-1 text-[11px] text-[var(--omni-text-subtle)]">(All roles)</span>
            )}
          </div>
        </div>

        <button
          type="button"
          disabled={busy || !isDirty || !validRollout}
          onClick={() => void onSaveTargeting(flag, parsedRollout, roles)}
          className="omni-btn-secondary px-3 py-1.5 text-xs"
        >
          <Save className="h-3 w-3" />
          Save targeting
        </button>
      </div>
    </div>
  )
}

export function AdminFeatureFlagsClient({ initialFlags }: { initialFlags: FlagRow[] }) {
  const [flags, setFlags] = useState<FlagRow[]>(initialFlags)
  const [key, setKey] = useState('')
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [rolloutPercentage, setRolloutPercentage] = useState('100')
  const [allowedRoles, setAllowedRoles] = useState<AllowedRole[]>([])
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)

  async function reload() {
    const res = await fetch('/api/admin/feature-flags', { cache: 'no-store' })
    const body = (await res.json().catch(() => ({}))) as { flags?: FlagRow[]; error?: string }
    if (!res.ok) {
      throw new Error(body.error || 'Could not reload feature flags.')
    }
    setFlags(body.flags ?? [])
  }

  function toggleCreateRole(role: AllowedRole) {
    setAllowedRoles((prev) => (prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role]))
  }

  async function createFlag(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setNotice(null)
    try {
      const res = await fetch('/api/admin/feature-flags', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          key: key.trim().toLowerCase(),
          name: name.trim(),
          description: description.trim() || null,
          enabled: false,
          rolloutPercentage: Number(rolloutPercentage),
          allowedRoles,
        }),
      })
      const body = (await res.json().catch(() => ({}))) as { key?: string; error?: string }
      if (!res.ok) throw new Error(body.error || 'Could not create flag.')
      setKey('')
      setName('')
      setDescription('')
      setRolloutPercentage('100')
      setAllowedRoles([])
      await reload()
      setNotice({ tone: 'success', text: `Created feature flag ${body.key ?? key}.` })
    } catch (err) {
      setNotice({ tone: 'error', text: err instanceof Error ? err.message : 'Creation failed.' })
    } finally {
      setBusy(false)
    }
  }

  async function toggleFlag(f: FlagRow) {
    setBusy(true)
    setNotice(null)
    try {
      const res = await fetch('/api/admin/feature-flags', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: f.id, enabled: !f.enabled }),
      })
      const body = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) throw new Error(body.error || 'Could not toggle feature flag.')
      await reload()
      setNotice({
        tone: 'success',
        text: `${f.name} is now ${!f.enabled ? 'enabled' : 'disabled'}.`,
      })
    } catch (err) {
      setNotice({ tone: 'error', text: err instanceof Error ? err.message : 'Update failed.' })
    } finally {
      setBusy(false)
    }
  }

  async function saveTargeting(f: FlagRow, nextRollout: number, nextRoles: AllowedRole[]) {
    setBusy(true)
    setNotice(null)
    try {
      const res = await fetch('/api/admin/feature-flags', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          id: f.id,
          rolloutPercentage: nextRollout,
          allowedRoles: nextRoles,
        }),
      })
      const body = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) throw new Error(body.error || 'Could not update targeting rules.')
      await reload()
      setNotice({ tone: 'success', text: `Updated rollout and role targeting for ${f.name}.` })
    } catch (err) {
      setNotice({ tone: 'error', text: err instanceof Error ? err.message : 'Targeting update failed.' })
    } finally {
      setBusy(false)
    }
  }

  async function deleteFlag(f: FlagRow) {
    setBusy(true)
    setNotice(null)
    try {
      const res = await fetch(`/api/admin/feature-flags?id=${encodeURIComponent(f.id)}`, { method: 'DELETE' })
      const body = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) throw new Error(body.error || 'Could not delete feature flag.')
      await reload()
      setNotice({ tone: 'success', text: `Deleted feature flag ${f.key}.` })
    } catch (err) {
      setNotice({ tone: 'error', text: err instanceof Error ? err.message : 'Delete failed.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        eyebrow="Operations"
        title="Feature Flags"
        description="Control progressive rollouts, role-gated capabilities, and runtime feature toggles."
      />

      {notice && (
        <AdminNoticeBanner tone={notice.tone} message={notice.text} onDismiss={() => setNotice(null)} />
      )}

      <AdminPanelCard title="Create Feature Flag" description="Define a new flag key (e.g. deep_research_v2).">
        <form onSubmit={createFlag} className="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-xs font-medium text-[var(--omni-text-muted)]">
            Flag Key
            <input
              required
              pattern="[a-z0-9_.-]+"
              placeholder="new_chat_ui"
              value={key}
              onChange={(e) => setKey(e.target.value.toLowerCase())}
              className="omni-input mt-1.5 w-full rounded-xl px-3 py-2 font-mono text-sm"
            />
          </label>
          <label className="text-xs font-medium text-[var(--omni-text-muted)]">
            Display Name
            <input
              required
              placeholder="New Chat UI"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="omni-input mt-1.5 w-full rounded-xl px-3 py-2 text-sm"
            />
          </label>
          <label className="text-xs font-medium text-[var(--omni-text-muted)]">
            Rollout (%)
            <input
              type="number"
              min={0}
              max={100}
              required
              value={rolloutPercentage}
              onChange={(e) => setRolloutPercentage(e.target.value)}
              className="omni-input mt-1.5 w-full rounded-xl px-3 py-2 font-mono text-sm"
            />
          </label>
          <button type="submit" disabled={busy} className="omni-btn-primary h-10 text-xs">
            <Plus className="h-3.5 w-3.5" /> Create Flag
          </button>
          <label className="text-xs font-medium text-[var(--omni-text-muted)] sm:col-span-2 lg:col-span-2">
            Description (Optional)
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe what this flag gates..."
              className="omni-input mt-1.5 w-full rounded-xl px-3 py-2 text-sm"
            />
          </label>
          <div className="text-xs sm:col-span-2">
            <span className="block font-medium text-[var(--omni-text-muted)]">
              Allowed Roles (leave empty for all roles)
            </span>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {ROLE_OPTIONS.map((role) => {
                const active = allowedRoles.includes(role)
                return (
                  <button
                    key={role}
                    type="button"
                    onClick={() => toggleCreateRole(role)}
                    className={`rounded-lg border px-2.5 py-1.5 font-mono text-[11px] transition-colors ${
                      active
                        ? 'border-[var(--omni-accent)] bg-[var(--omni-accent-soft)] text-[var(--omni-accent)] font-medium'
                        : 'border-[var(--omni-border)] bg-[var(--omni-surface-2)] text-[var(--omni-text-muted)] hover:text-[var(--omni-text)]'
                    }`}
                  >
                    {role}
                  </button>
                )
              })}
            </div>
          </div>
        </form>
      </AdminPanelCard>

      <AdminPanelCard title="Registered Feature Flags" description={`${flags.length} flags configured`}>
        {flags.length === 0 ? (
          <AdminEmptyState
            icon={<Flag className="h-5 w-5" />}
            title="No feature flags"
            description="Create a feature flag above to manage progressive rollouts."
          />
        ) : (
          <div data-motion-id="MOTION-000324" className="divide-y divide-[var(--omni-border)]">
            {flags.map((f, idx) => (
              <div
                key={`${f.id}:${f.updatedAt}`}
                className="omni-card-stagger"
                style={{ animationDelay: `${Math.min(idx, 8) * 32}ms` }}
              >
                <FlagItemRow
                  flag={f}
                  busy={busy}
                  onToggle={toggleFlag}
                  onSaveTargeting={saveTargeting}
                  onDelete={deleteFlag}
                />
              </div>
            ))}
          </div>
        )}
      </AdminPanelCard>
    </div>
  )
}
