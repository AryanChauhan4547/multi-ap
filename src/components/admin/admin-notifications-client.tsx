'use client'

import React, { FormEvent, useState } from 'react'
import { Bell, Plus } from 'lucide-react'
import {
  AdminEmptyState,
  AdminNoticeBanner,
  AdminPageHeader,
  AdminPanelCard,
  StatusBadge,
} from './admin-ui'

type NotificationRow = {
  id: string
  userId: string | null
  targetEmail: string | null
  title: string
  body: string
  category: string
  severity: string
  isActive: boolean
  createdAt: string
  createdByEmail: string
  readCount: number
}

export function AdminNotificationsClient({ initialItems }: { initialItems: NotificationRow[] }) {
  const [items, setItems] = useState<NotificationRow[]>(initialItems)
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [category, setCategory] = useState('announcement')
  const [severity, setSeverity] = useState('info')
  const [targetEmail, setTargetEmail] = useState('')
  const [ctaLabel, setCtaLabel] = useState('')
  const [ctaUrl, setCtaUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)

  async function reload() {
    const res = await fetch('/api/admin/notifications', { cache: 'no-store' })
    const payload = (await res.json().catch(() => ({}))) as { notifications?: NotificationRow[]; error?: string }
    if (!res.ok) {
      throw new Error(payload.error || 'Could not reload notifications.')
    }
    setItems(payload.notifications ?? [])
  }

  async function publish(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setNotice(null)
    try {
      const res = await fetch('/api/admin/notifications', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          title,
          body,
          category,
          severity,
          ...(targetEmail.trim() ? { targetEmail: targetEmail.trim() } : {}),
          ...(ctaLabel.trim() ? { ctaLabel: ctaLabel.trim() } : {}),
          ...(ctaUrl.trim() ? { ctaUrl: ctaUrl.trim() } : {}),
        }),
      })
      const payload = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) throw new Error(payload.error || 'Could not publish announcement.')
      setTitle('')
      setBody('')
      setTargetEmail('')
      setCtaLabel('')
      setCtaUrl('')
      await reload()
      setNotice({ tone: 'success', text: 'Announcement published to all workspace users.' })
    } catch (err) {
      setNotice({ tone: 'error', text: err instanceof Error ? err.message : 'Publish failed.' })
    } finally {
      setBusy(false)
    }
  }

  async function toggle(item: NotificationRow) {
    setBusy(true)
    setNotice(null)
    try {
      const res = await fetch('/api/admin/notifications', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: item.id, isActive: !item.isActive }),
      })
      const payload = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) throw new Error(payload.error || 'Could not update announcement status.')
      await reload()
      setNotice({
        tone: 'success',
        text: item.isActive ? `Archived "${item.title}".` : `Reactivated "${item.title}".`,
      })
    } catch (err) {
      setNotice({ tone: 'error', text: err instanceof Error ? err.message : 'Update failed.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        eyebrow="Operations"
        title="Announcements & Notifications"
        description="Broadcast platform updates, maintenance notices, or security alerts directly to OmniAI Workspace users."
      />

      {notice && (
        <AdminNoticeBanner tone={notice.tone} message={notice.text} onDismiss={() => setNotice(null)} />
      )}

      <AdminPanelCard title="Publish Announcement" description="Visible in user workspace notification panels.">
        <form
          onSubmit={publish}
          data-motion-id="MOTION-000327"
          className="omni-focus-sweep space-y-4 rounded-xl transition-shadow duration-200"
        >
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="text-xs font-medium text-[var(--omni-text-muted)] sm:col-span-1">
              Title
              <input
                required
                minLength={2}
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Scheduled maintenance window"
                className="omni-input mt-1.5 w-full rounded-xl px-3 py-2 text-sm"
              />
            </label>
            <label className="text-xs font-medium text-[var(--omni-text-muted)]">
              Category
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="omni-input mt-1.5 w-full rounded-xl px-3 py-2 text-sm"
              >
                <option value="announcement">Announcement</option>
                <option value="promotion">Promotional Offer</option>
                <option value="ad">Sponsored Ad</option>
                <option value="maintenance">Maintenance</option>
                <option value="billing">Billing</option>
                <option value="security">Security</option>
                <option value="system">System</option>
              </select>
            </label>
            <label className="text-xs font-medium text-[var(--omni-text-muted)]">
              Severity
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value)}
                className="omni-input mt-1.5 w-full rounded-xl px-3 py-2 text-sm"
              >
                <option value="info">Info</option>
                <option value="success">Success</option>
                <option value="warning">Warning</option>
                <option value="critical">Critical</option>
              </select>
            </label>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="text-xs font-medium text-[var(--omni-text-muted)]">
              Target Email (optional)
              <input
                type="email"
                value={targetEmail}
                onChange={(e) => setTargetEmail(e.target.value)}
                placeholder="Leave blank for broadcast"
                className="omni-input mt-1.5 w-full rounded-xl px-3 py-2 text-sm"
              />
            </label>
            <label className="text-xs font-medium text-[var(--omni-text-muted)]">
              CTA Button Label (optional)
              <input
                maxLength={60}
                value={ctaLabel}
                onChange={(e) => setCtaLabel(e.target.value)}
                placeholder="Upgrade Now"
                className="omni-input mt-1.5 w-full rounded-xl px-3 py-2 text-sm"
              />
            </label>
            <label className="text-xs font-medium text-[var(--omni-text-muted)]">
              CTA URL (optional)
              <input
                maxLength={300}
                value={ctaUrl}
                onChange={(e) => setCtaUrl(e.target.value)}
                placeholder="/workspace/premium"
                className="omni-input mt-1.5 w-full rounded-xl px-3 py-2 font-mono text-sm"
              />
            </label>
          </div>
          <label className="block text-xs font-medium text-[var(--omni-text-muted)]">
            Message Body
            <textarea
              required
              rows={3}
              maxLength={2000}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Write a clear message for users..."
              className="omni-input mt-1.5 w-full rounded-xl px-3 py-2 text-sm"
            />
          </label>
          <div className="flex justify-end">
            <button type="submit" disabled={busy} className="omni-btn-primary text-xs">
              <Plus className="h-3.5 w-3.5" /> Publish Announcement
            </button>
          </div>
        </form>
      </AdminPanelCard>

      <AdminPanelCard title="Published History" description={`${items.length} announcements`}>
        {items.length === 0 ? (
          <AdminEmptyState
            icon={<Bell className="h-5 w-5" />}
            title="No announcements yet"
            description="Publish your first platform announcement above."
          />
        ) : (
          <div data-motion-id="MOTION-000328" className="divide-y divide-[var(--omni-border)]">
            {items.map((item, idx) => (
              <div
                key={item.id}
                className="omni-card-stagger flex flex-wrap items-start justify-between gap-4 py-4"
                style={{ animationDelay: `${Math.min(idx, 8) * 30}ms` }}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[var(--omni-text)]">{item.title}</span>
                    <StatusBadge
                      tone={
                        item.severity === 'critical'
                          ? 'danger'
                          : item.severity === 'warning'
                            ? 'warning'
                            : item.severity === 'success'
                              ? 'success'
                              : 'primary'
                      }
                    >
                      {item.severity}
                    </StatusBadge>
                    <span className="inline-flex rounded-md border border-[var(--ds-line)] bg-[var(--ds-panel-2)] px-2 py-0.5 text-[11px] font-medium text-[var(--ds-text-2)]">{item.category}</span>
                    <StatusBadge tone={item.isActive ? 'success' : 'neutral'} dot>
                      {item.isActive ? 'Active' : 'Archived'}
                    </StatusBadge>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--omni-text-muted)]">{item.body}</p>
                  <p className="mt-1.5 text-[11px] text-[var(--omni-text-subtle)]">
                    {item.targetEmail ? `Target: ${item.targetEmail}` : 'Global broadcast'} · {item.readCount} reads · by{' '}
                    {item.createdByEmail} · {new Date(item.createdAt).toLocaleString()}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void toggle(item)}
                  className="omni-btn-secondary px-3 py-1.5 text-xs"
                >
                  {item.isActive ? 'Archive' : 'Reactivate'}
                </button>
              </div>
            ))}
          </div>
        )}
      </AdminPanelCard>
    </div>
  )
}
