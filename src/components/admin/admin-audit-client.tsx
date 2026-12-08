'use client'

import React, { FormEvent, useState } from 'react'
import { Download, FileSearch, Search } from 'lucide-react'
import {
  AdminEmptyState,
  AdminNoticeBanner,
  AdminPageHeader,
  AdminPanelCard,
  StatusBadge,
} from './admin-ui'

export type AuditLogRow = {
  id: string
  actorEmail: string
  actorRole: string | null
  action: string
  targetType: string | null
  targetId: string | null
  metadata: unknown
  createdAt: string
}

export function AdminAuditClient({
  initialLogs,
  initialTotal,
}: {
  initialLogs: AuditLogRow[]
  initialTotal: number
}) {
  const [logs, setLogs] = useState<AuditLogRow[]>(initialLogs)
  const [total, setTotal] = useState(initialTotal)
  const [q, setQ] = useState('')
  const [action, setAction] = useState('')
  const [loading, setLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  async function search(e?: FormEvent) {
    e?.preventDefault()
    setLoading(true)
    setErrorMessage(null)
    try {
      const params = new URLSearchParams()
      if (q.trim()) params.set('q', q.trim())
      if (action.trim()) params.set('action', action.trim())
      const res = await fetch(`/api/admin/audit-logs?${params.toString()}`, { cache: 'no-store' })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(body.error || `Failed to load audit logs (HTTP ${res.status}).`)
      }
      setLogs(body.logs)
      setTotal(body.total)
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to load audit logs.')
    } finally {
      setLoading(false)
    }
  }

  function exportJson() {
    const blob = new Blob([JSON.stringify(logs, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `omniai-audit-logs-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        eyebrow="Platform & AI · Governance"
        title="Immutable Audit Logs"
        description="Tamper-evident security, authentication, billing, and administrative audit trail."
        actions={
          <button
            type="button"
            onClick={exportJson}
            className="omni-btn-secondary !px-3.5 !py-2 !text-xs"
          >
            <Download className="h-3.5 w-3.5" /> Export JSON
          </button>
        }
      />

      {errorMessage && (
        <AdminNoticeBanner
          tone="error"
          message={errorMessage}
          onDismiss={() => setErrorMessage(null)}
        />
      )}

      <AdminPanelCard title="Audit Stream" description={`${total.toLocaleString()} matching events`}>
        <form
          onSubmit={search}
          data-motion-id="MOTION-000319"
          className="omni-focus-sweep mb-5 flex flex-wrap gap-3 rounded-xl transition-shadow duration-200"
        >
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--omni-text-subtle)]" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search actor email, target ID, or action..."
              className="omni-input w-full pl-9"
            />
          </div>
          <input
            value={action}
            onChange={(e) => setAction(e.target.value)}
            placeholder="Filter action (e.g. ADMIN_)"
            className="omni-input w-auto min-w-[200px]"
          />
          <button type="submit" disabled={loading} className="omni-btn-primary !px-4 !py-2">
            {loading ? 'Filtering…' : 'Filter'}
          </button>
        </form>

        {logs.length === 0 ? (
          <AdminEmptyState
            icon={<FileSearch className="h-5 w-5" />}
            title="No audit logs match"
            description="Adjust your search or action filter."
          />
        ) : (
          <div data-motion-id="MOTION-000320" className="divide-y divide-[var(--omni-border)]">
            {logs.map((log, idx) => (
              <div
                key={log.id}
                className="omni-card-stagger space-y-1.5 py-3.5 transition-colors hover:bg-[var(--omni-surface-2)]/30"
                style={{ animationDelay: `${Math.min(idx, 8) * 28}ms` }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge tone="primary">{log.action}</StatusBadge>
                    <span className="text-xs font-medium text-[var(--omni-text)]">
                      {log.actorEmail}
                    </span>
                    {log.targetType && (
                      <span className="text-xs text-[var(--omni-text-muted)]">
                        → {log.targetType}
                        {log.targetId ? ` (${log.targetId})` : ''}
                      </span>
                    )}
                  </div>
                  <time className="text-xs tabular-nums text-[var(--omni-text-subtle)]">
                    {new Date(log.createdAt).toLocaleString()}
                  </time>
                </div>
                {log.metadata != null && (
                  <pre className="max-h-28 overflow-auto rounded-lg border border-[var(--omni-border)] bg-[var(--omni-surface-2)]/60 p-2.5 font-mono text-[11px] text-[var(--omni-text-muted)]">
                    {JSON.stringify(log.metadata, null, 2)}
                  </pre>
                )}
              </div>
            ))}
          </div>
        )}
      </AdminPanelCard>
    </div>
  )
}
