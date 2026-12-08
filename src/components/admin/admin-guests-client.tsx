'use client'

import React, { useState } from 'react'
import AdminGuestPolicy from '@/components/admin-guest-policy'
import {
  AdminEmptyState,
  AdminNoticeBanner,
  AdminPageHeader,
  AdminPanelCard,
  KpiCard,
  StatusBadge,
} from './admin-ui'
import { ShieldBan, ShieldCheck } from 'lucide-react'

type GuestSessionRow = {
  id: string
  requestCount: number
  blocked: boolean
  expiresAt: string
  convertedAt: string | null
  createdAt: string
  convertedUser: { id: string; email: string | null } | null
}

export function AdminGuestsClient({
  isOwner,
  canWrite,
  activeCount,
  todayRequests,
  todayActualUsd,
  initialSessions,
}: {
  isOwner: boolean
  canWrite: boolean
  activeCount: number
  todayRequests: number
  todayActualUsd: string
  initialSessions: GuestSessionRow[]
}) {
  const [sessions, setSessions] = useState<GuestSessionRow[]>(initialSessions)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)

  async function toggleBlock(s: GuestSessionRow) {
    setBusyId(s.id)
    setNotice(null)
    try {
      const res = await fetch('/api/admin/guests', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ sessionId: s.id, blocked: !s.blocked }),
      })
      const body = await res.json()
      if (!res.ok) throw new Error(body.error || 'Could not update guest session.')
      setSessions((prev) => prev.map((row) => (row.id === s.id ? { ...row, blocked: body.blocked } : row)))
      setNotice({ tone: 'success', text: `Guest session ${s.id.slice(0, 8)} ${body.blocked ? 'blocked' : 'unblocked'}.` })
    } catch (err) {
      setNotice({ tone: 'error', text: err instanceof Error ? err.message : 'Update failed.' })
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        eyebrow="Operations"
        title="Guest Mode & Sessions"
        description="Control anonymous chat limits, daily USD spend caps, and block abusive guest sessions."
      />

      {notice && (
        <AdminNoticeBanner tone={notice.tone} message={notice.text} onDismiss={() => setNotice(null)} />
      )}

      <div data-motion-id="MOTION-000325" className="omni-card-stagger grid gap-4 sm:grid-cols-3">
        <KpiCard label="Active Guest Sessions" value={activeCount} tone="primary" />
        <KpiCard label="Guest Requests Today" value={todayRequests} tone="neutral" />
        <KpiCard label="Guest Spend Today (USD)" value={`$${Number(todayActualUsd).toFixed(4)}`} tone="success" />
      </div>

      {isOwner && (
        <div data-motion-id="MOTION-000326" className="omni-tab-enter">
          <AdminGuestPolicy />
        </div>
      )}

      <AdminPanelCard title="Recent Guest Sessions" description="Anonymous sessions and conversions.">
        {sessions.length === 0 ? (
          <AdminEmptyState title="No guest sessions" description="Guest sessions will appear here when visitors try Guest Mode." />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-[var(--omni-border)]">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--omni-border)] bg-[var(--omni-surface-2)]/60 text-left text-[11px] font-semibold uppercase tracking-wider text-[var(--omni-text-subtle)]">
                  <th className="px-4 py-2.5">Session</th>
                  <th className="px-4 py-2.5">Requests</th>
                  <th className="px-4 py-2.5">Converted</th>
                  <th className="px-4 py-2.5">Status</th>
                  {canWrite && <th className="px-4 py-2.5 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--omni-border)]">
                {sessions.map((s) => (
                  <tr key={s.id} className="transition-colors hover:bg-[var(--omni-surface-2)]/50">
                    <td className="px-4 py-2.5 font-mono text-xs text-[var(--omni-text)]">{s.id}</td>
                    <td className="px-4 py-2.5 font-mono text-xs tabular-nums text-[var(--omni-text)]">{s.requestCount}</td>
                    <td className="px-4 py-2.5 text-xs text-[var(--omni-text-muted)]">
                      {s.convertedUser?.email ?? (s.convertedAt ? 'Converted' : 'Anonymous')}
                    </td>
                    <td className="px-4 py-2.5">
                      <StatusBadge tone={s.blocked ? 'danger' : 'success'} dot>
                        {s.blocked ? 'Blocked' : 'Active'}
                      </StatusBadge>
                    </td>
                    {canWrite && (
                      <td className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          disabled={busyId === s.id}
                          onClick={() => void toggleBlock(s)}
                          className="omni-btn-secondary !px-2.5 !py-1 !text-xs"
                        >
                          {s.blocked ? (
                            <>
                              <ShieldCheck className="h-3 w-3" /> Unblock
                            </>
                          ) : (
                            <>
                              <ShieldBan className="h-3 w-3" /> Block
                            </>
                          )}
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </AdminPanelCard>
    </div>
  )
}
