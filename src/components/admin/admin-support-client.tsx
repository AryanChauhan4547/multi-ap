'use client'

import React, { FormEvent, useState } from 'react'
import Link from 'next/link'
import { LifeBuoy, Send } from 'lucide-react'
import {
  AdminEmptyState,
  AdminNoticeBanner,
  AdminPageHeader,
  AdminPanelCard,
  StatusBadge,
} from './admin-ui'

type TicketRow = {
  id: string
  subject: string
  category: string
  priority: string
  status: string
  createdAt: string
  updatedAt: string
  user: { id: string; name: string | null; email: string | null }
  assignedTo: { id: string; email: string | null } | null
  messages: Array<{
    id: string
    body: string
    isInternal: boolean
    createdAt: string
    senderEmail: string
    senderRole: string
  }>
}

export function AdminSupportClient({
  initialTickets,
  canWrite,
  initialSelectedId = null,
}: {
  initialTickets: TicketRow[]
  canWrite: boolean
  initialSelectedId?: string | null
}) {
  const [tickets, setTickets] = useState<TicketRow[]>(initialTickets)
  const resolvedInitialId =
    initialSelectedId && initialTickets.some((t) => t.id === initialSelectedId)
      ? initialSelectedId
      : (initialTickets[0]?.id ?? '')
  const [selectedId, setSelectedId] = useState<string>(resolvedInitialId)
  const [statusFilter, setStatusFilter] = useState('')
  const [reply, setReply] = useState('')
  const [isInternal, setIsInternal] = useState(false)
  const [nextStatus, setNextStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)

  const selected = tickets.find((t) => t.id === selectedId) ?? null

  async function reload(filter = statusFilter) {
    try {
      const params = new URLSearchParams()
      if (filter) params.set('status', filter)
      const res = await fetch(`/api/admin/support?${params.toString()}`, { cache: 'no-store' })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(body.error || 'Could not load support tickets.')
      }
      setTickets(body.tickets)
      if (body.tickets.length && !body.tickets.some((t: TicketRow) => t.id === selectedId)) {
        setSelectedId(body.tickets[0].id)
      }
    } catch (err) {
      setNotice({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Failed to load support tickets.',
      })
    }
  }

  async function submitReply(e: FormEvent) {
    e.preventDefault()
    if (!selected) return
    setBusy(true)
    setNotice(null)
    try {
      const res = await fetch('/api/admin/support', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          ticketId: selected.id,
          ...(reply.trim() ? { body: reply.trim(), isInternal } : {}),
          ...(nextStatus ? { status: nextStatus } : {}),
          assignToSelf: true,
        }),
      })
      const body = await res.json()
      if (!res.ok) throw new Error(body.error || 'Could not update ticket.')
      setReply('')
      setNextStatus('')
      await reload()
      setNotice({ tone: 'success', text: 'Ticket updated.' })
    } catch (err) {
      setNotice({ tone: 'error', text: err instanceof Error ? err.message : 'Update failed.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div data-motion-id="MOTION-000337" className="omni-section-settle space-y-6">
      <AdminPageHeader
        eyebrow="Operations"
        title="Support Desk"
        description="Triage customer support tickets, add internal admin notes, and resolve issues."
        actions={
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value)
              void reload(e.target.value)
            }}
            className="omni-input w-auto py-1.5 text-xs"
          >
            <option value="">All statuses</option>
            <option value="open">Open</option>
            <option value="in_progress">In Progress</option>
            <option value="waiting_user">Waiting User</option>
            <option value="resolved">Resolved</option>
            <option value="closed">Closed</option>
          </select>
        }
      />

      {notice && (
        <AdminNoticeBanner tone={notice.tone} message={notice.text} onDismiss={() => setNotice(null)} />
      )}

      {tickets.length === 0 ? (
        <AdminEmptyState
          icon={<LifeBuoy className="h-5 w-5" />}
          title="No support tickets"
          description="Customer tickets submitted via /api/support/tickets will appear here."
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[340px_1fr]">
          <AdminPanelCard title="Ticket Queue" description={`${tickets.length} tickets`}>
            <div className="max-h-[540px] divide-y divide-[var(--omni-border)] overflow-y-auto">
              {tickets.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedId(t.id)}
                  className={`w-full rounded-lg px-2.5 py-3 text-left transition-colors ${
                    selectedId === t.id
                      ? 'omni-section-accent-bar bg-[var(--omni-section-accent-soft)]'
                      : 'hover:bg-[var(--omni-surface-2)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-medium text-[var(--omni-text)]">{t.subject}</span>
                    <StatusBadge tone={t.status === 'resolved' || t.status === 'closed' ? 'success' : t.priority === 'urgent' ? 'danger' : 'warning'}>
                      {t.status}
                    </StatusBadge>
                  </div>
                  <p className="mt-1 truncate text-xs text-[var(--omni-text-muted)]">
                    {t.user.email ?? t.user.id} · {t.category} · {t.priority}
                  </p>
                </button>
              ))}
            </div>
          </AdminPanelCard>

          {selected && (
            <AdminPanelCard
              title={selected.subject}
              description={`Opened by ${selected.user.email ?? selected.user.id} · ${selected.category} · Priority: ${selected.priority}`}
              actions={
                <Link href={`/admin/users/${selected.user.id}`} className="omni-btn-secondary px-3 py-1.5 text-xs">
                  Inspect User
                </Link>
              }
            >
              <div className="mb-4 max-h-[340px] space-y-3 overflow-y-auto">
                {selected.messages.map((m) => (
                  <div
                    key={m.id}
                    className={`rounded-xl border p-3 text-xs ${
                      m.isInternal
                        ? 'border-amber-500/30 bg-amber-500/10'
                        : 'border-[var(--omni-border)] bg-[var(--omni-surface-2)]'
                    }`}
                  >
                    <div className="mb-1 flex items-center justify-between text-[11px] text-[var(--omni-text-muted)]">
                      <span className="font-medium text-[var(--omni-text)]">
                        {m.senderEmail} {m.isInternal ? '(Internal Note)' : ''}
                      </span>
                      <time>{new Date(m.createdAt).toLocaleString()}</time>
                    </div>
                    <p className="whitespace-pre-wrap leading-relaxed text-[var(--omni-text)]">{m.body}</p>
                  </div>
                ))}
              </div>

              {canWrite && (
                <form onSubmit={submitReply} className="space-y-3 border-t border-[var(--omni-border)] pt-4">
                  <textarea
                    rows={3}
                    value={reply}
                    onChange={(e) => setReply(e.target.value)}
                    placeholder="Write a reply or internal note..."
                    className="omni-input"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-4">
                      <label className="flex items-center gap-2 text-xs text-[var(--omni-text)]">
                        <input
                          type="checkbox"
                          checked={isInternal}
                          onChange={(e) => setIsInternal(e.target.checked)}
                          className="accent-[var(--omni-accent-solid)]"
                        />
                        Internal admin note
                      </label>
                      <select
                        value={nextStatus}
                        onChange={(e) => setNextStatus(e.target.value)}
                        className="omni-input w-auto py-1.5 text-xs"
                      >
                        <option value="">Keep status ({selected.status})</option>
                        <option value="in_progress">Mark In Progress</option>
                        <option value="waiting_user">Mark Waiting User</option>
                        <option value="resolved">Mark Resolved</option>
                        <option value="closed">Close Ticket</option>
                      </select>
                    </div>
                    <button type="submit" disabled={busy || (!reply.trim() && !nextStatus)} className="omni-btn-primary px-3.5 py-2 text-xs">
                      <Send className="h-3.5 w-3.5" /> Update Ticket
                    </button>
                  </div>
                </form>
              )}
            </AdminPanelCard>
          )}
        </div>
      )}
    </div>
  )
}
