'use client'

import React, { FormEvent, useState } from 'react'
import { RotateCcw, Save, Search } from 'lucide-react'
import { AdminNoticeBanner, AdminPageHeader, AdminPanelCard, StatusBadge } from './admin-ui'

type PlatformSettings = {
  maintenanceMode: boolean
  maintenanceMessage: string
  allowNewRegistrations: boolean
  allowGuestAccess: boolean
  passkeyLoginEnabled: boolean
  defaultChatModelId: string
  maxOutputTokensCap: number
  imageGenerationEnabled: boolean
  maxUploadSizeMb: number
  researchTimeoutSeconds: number
  supportEmail: string
  auditRetentionDays: number
}

export function AdminSettingsClient({
  initialSettings,
  updatedAt,
}: {
  initialSettings: PlatformSettings
  updatedAt: string | null
}) {
  const [savedSnapshot, setSavedSnapshot] = useState<PlatformSettings>(initialSettings)
  const [settings, setSettings] = useState<PlatformSettings>(initialSettings)
  const [search, setSearch] = useState('')
  const [busy, setBusy] = useState(false)
  const [lastSaved, setLastSaved] = useState(updatedAt)
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)

  const q = search.trim().toLowerCase()
  const matches = (keywords: string) => !q || keywords.toLowerCase().includes(q)
  const isDirty = JSON.stringify(settings) !== JSON.stringify(savedSnapshot)

  async function save(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setNotice(null)
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(settings),
      })
      const body = (await res.json().catch(() => ({}))) as { updatedAt?: string; error?: string }
      if (!res.ok) throw new Error(body.error || 'Could not save settings.')
      setSavedSnapshot(settings)
      if (body.updatedAt) setLastSaved(body.updatedAt)
      setNotice({ tone: 'success', text: 'Platform settings saved and audited.' })
    } catch (err) {
      setNotice({ tone: 'error', text: err instanceof Error ? err.message : 'Save failed.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        eyebrow="Owner-Only Governance"
        title="Platform Settings"
        description="Categorized runtime controls persisted in PostgreSQL system_settings."
        actions={
          <StatusBadge tone={isDirty ? 'warning' : 'success'} dot>
            {isDirty ? 'Unsaved changes' : 'Synced'}
          </StatusBadge>
        }
      />

      {notice && (
        <AdminNoticeBanner tone={notice.tone} message={notice.text} onDismiss={() => setNotice(null)} />
      )}

      <div className="relative max-w-sm">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--omni-text-muted)]" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter settings (e.g. passkey, tokens, image, audit)…"
          className="omni-input w-full rounded-xl py-2 pl-9 pr-3 text-xs"
        />
      </div>

      <form onSubmit={save} data-motion-id="MOTION-000333" className="omni-section-settle space-y-6">
        {matches('authentication registration guest passkey') && (
          <AdminPanelCard
            title="Authentication & Access"
            description={lastSaved ? `Last updated: ${new Date(lastSaved).toLocaleString()}` : 'Using default values'}
          >
            <div className="grid gap-4 sm:grid-cols-3">
              <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)] p-4 text-sm transition-colors hover:border-[var(--omni-border-strong)]">
                <input
                  type="checkbox"
                  checked={settings.allowNewRegistrations}
                  onChange={(e) => setSettings({ ...settings, allowNewRegistrations: e.target.checked })}
                  className="h-4 w-4 accent-[var(--omni-accent)]"
                />
                <div>
                  <span className="block font-medium text-[var(--omni-text)]">New Registrations</span>
                  <span className="text-xs text-[var(--omni-text-muted)]">Permit email &amp; OAuth signups</span>
                </div>
              </label>

              <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)] p-4 text-sm transition-colors hover:border-[var(--omni-border-strong)]">
                <input
                  type="checkbox"
                  checked={settings.allowGuestAccess}
                  onChange={(e) => setSettings({ ...settings, allowGuestAccess: e.target.checked })}
                  className="h-4 w-4 accent-[var(--omni-accent)]"
                />
                <div>
                  <span className="block font-medium text-[var(--omni-text)]">Guest Access</span>
                  <span className="text-xs text-[var(--omni-text-muted)]">Allow unauthenticated trial workspace</span>
                </div>
              </label>

              <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)] p-4 text-sm transition-colors hover:border-[var(--omni-border-strong)]">
                <input
                  type="checkbox"
                  checked={settings.passkeyLoginEnabled}
                  onChange={(e) => setSettings({ ...settings, passkeyLoginEnabled: e.target.checked })}
                  className="h-4 w-4 accent-[var(--omni-accent)]"
                />
                <div>
                  <span className="block font-medium text-[var(--omni-text)]">Passkey / WebAuthn</span>
                  <span className="text-xs text-[var(--omni-text-muted)]">Allow passkey enrollment &amp; login</span>
                </div>
              </label>
            </div>
          </AdminPanelCard>
        )}

        {matches('ai models chat output tokens media image upload research timeout') && (
          <AdminPanelCard
            title="AI Models, Media & Research"
            description="Default inference limits and studio capability toggles."
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-xs font-medium text-[var(--omni-text-muted)]">
                Default Chat Model ID
                <input
                  maxLength={128}
                  value={settings.defaultChatModelId}
                  onChange={(e) => setSettings({ ...settings, defaultChatModelId: e.target.value })}
                  className="omni-input mt-1.5 w-full rounded-xl px-3 py-2 font-mono text-sm"
                />
              </label>
              <label className="block text-xs font-medium text-[var(--omni-text-muted)]">
                Max Output Tokens Cap
                <input
                  type="number"
                  min={256}
                  max={32768}
                  value={settings.maxOutputTokensCap}
                  onChange={(e) => setSettings({ ...settings, maxOutputTokensCap: Number(e.target.value) || 8192 })}
                  className="omni-input mt-1.5 w-full rounded-xl px-3 py-2 font-mono text-sm"
                />
              </label>
              <label className="block text-xs font-medium text-[var(--omni-text-muted)]">
                Max Upload Size (MB)
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={settings.maxUploadSizeMb}
                  onChange={(e) => setSettings({ ...settings, maxUploadSizeMb: Number(e.target.value) || 10 })}
                  className="omni-input mt-1.5 w-full rounded-xl px-3 py-2 font-mono text-sm"
                />
              </label>
              <label className="block text-xs font-medium text-[var(--omni-text-muted)]">
                Research Timeout (Seconds)
                <input
                  type="number"
                  min={10}
                  max={180}
                  value={settings.researchTimeoutSeconds}
                  onChange={(e) => setSettings({ ...settings, researchTimeoutSeconds: Number(e.target.value) || 45 })}
                  className="omni-input mt-1.5 w-full rounded-xl px-3 py-2 font-mono text-sm"
                />
              </label>
              <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)] p-3.5 text-sm sm:col-span-2">
                <input
                  type="checkbox"
                  checked={settings.imageGenerationEnabled}
                  onChange={(e) => setSettings({ ...settings, imageGenerationEnabled: e.target.checked })}
                  className="h-4 w-4 accent-[var(--omni-accent)]"
                />
                <span className="text-xs font-medium text-[var(--omni-text)]">Enable Image Studio Generation</span>
              </label>
            </div>
          </AdminPanelCard>
        )}

        {matches('system maintenance support email audit retention security') && (
          <AdminPanelCard
            title="System & Security Governance"
            description="Maintenance banner, support contact, and audit log retention."
          >
            <div className="space-y-4">
              <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)] p-4 text-sm">
                <input
                  type="checkbox"
                  checked={settings.maintenanceMode}
                  onChange={(e) => setSettings({ ...settings, maintenanceMode: e.target.checked })}
                  className="h-4 w-4 accent-[var(--omni-accent)]"
                />
                <div>
                  <span className="block font-medium text-[var(--omni-text)]">Maintenance Mode</span>
                  <span className="text-xs text-[var(--omni-text-muted)]">
                    Display maintenance status banner across platform
                  </span>
                </div>
              </label>
              <label className="block text-xs font-medium text-[var(--omni-text-muted)]">
                Maintenance Message
                <input
                  maxLength={300}
                  value={settings.maintenanceMessage}
                  onChange={(e) => setSettings({ ...settings, maintenanceMessage: e.target.value })}
                  placeholder="Optional maintenance notice..."
                  className="omni-input mt-1.5 w-full rounded-xl px-3 py-2 text-sm"
                />
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-xs font-medium text-[var(--omni-text-muted)]">
                  Support Contact Email
                  <input
                    type="email"
                    maxLength={160}
                    value={settings.supportEmail}
                    onChange={(e) => setSettings({ ...settings, supportEmail: e.target.value })}
                    placeholder="support@yourdomain.com"
                    className="omni-input mt-1.5 w-full rounded-xl px-3 py-2 text-sm"
                  />
                </label>
                <label className="block text-xs font-medium text-[var(--omni-text-muted)]">
                  Audit Log Retention Target (Days)
                  <input
                    type="number"
                    min={30}
                    max={3650}
                    value={settings.auditRetentionDays}
                    onChange={(e) => setSettings({ ...settings, auditRetentionDays: Number(e.target.value) || 365 })}
                    className="omni-input mt-1.5 w-full rounded-xl px-3 py-2 font-mono text-sm"
                  />
                </label>
              </div>
            </div>
          </AdminPanelCard>
        )}

        <div className="flex flex-wrap items-center justify-end gap-3">
          <button
            type="button"
            disabled={busy || !isDirty}
            onClick={() => {
              setSettings(savedSnapshot)
              setNotice(null)
            }}
            className="omni-btn-secondary px-3.5 py-2 text-xs"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Unsaved
          </button>
          <button
            type="submit"
            disabled={busy || !isDirty}
            data-motion-id="MOTION-000334"
            className="omni-btn-primary px-4 py-2 text-xs transition-transform duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97]"
          >
            <Save className="h-3.5 w-3.5" />
            {busy ? 'Saving…' : 'Save Platform Settings'}
          </button>
        </div>
      </form>
    </div>
  )
}
