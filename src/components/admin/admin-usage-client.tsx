'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import { Coins, Cpu, Trash2 } from 'lucide-react'
import {
  AdminEmptyState,
  AdminNoticeBanner,
  AdminPageHeader,
  AdminPanelCard,
  KpiCard,
  StatusBadge,
  formatCompactNumber,
} from './admin-ui'

type UsagePayload = {
  totals: {
    requests: number
    billableUnits: string
    inputTokens: string
    outputTokens: string
    cachedInputTokens: string
    reasoningTokens: string
  }
  byProvider: Array<{
    providerKey: string
    currency: string
    requests: number
    billableUnits: string
    providerCost: string
  }>
  reservations: Array<{
    requestId: string
    reservedUnits: string
    providerKey: string
    providerModelId: string
    expiresAt: string
    createdAt: string
    isExpired: boolean
    user: { id: string; email: string | null }
  }>
  adjustments: Array<{
    id: string
    deltaUnits: string
    periodStart: string
    reason: string
    createdAt: string
    user: { id: string; email: string | null }
    actorEmail: string
  }>
}

export function AdminUsageClient({
  initialData,
  canAdjustCredits,
}: {
  initialData: UsagePayload
  canAdjustCredits: boolean
}) {
  const [data, setData] = useState<UsagePayload>(initialData)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)

  async function releaseReservation(requestId: string) {
    setBusy(true)
    setNotice(null)
    try {
      const res = await fetch(`/api/admin/usage?reservationId=${encodeURIComponent(requestId)}`, {
        method: 'DELETE',
      })
      const body = await res.json()
      if (!res.ok) throw new Error(body.error || 'Could not release reservation.')
      setData((prev) => ({
        ...prev,
        reservations: prev.reservations.filter((r) => r.requestId !== requestId),
      }))
      setNotice({ tone: 'success', text: `Released reservation ${requestId}.` })
    } catch (err) {
      setNotice({ tone: 'error', text: err instanceof Error ? err.message : 'Release failed.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        eyebrow="Overview & Telemetry"
        title="Tokens, Quotas & Credits"
        description="Platform-wide token consumption, active usage reservation locks, and manual credit adjustments."
      />

      {notice && (
        <AdminNoticeBanner tone={notice.tone} message={notice.text} onDismiss={() => setNotice(null)} />
      )}

      <div data-motion-id="MOTION-000338" className="omni-card-stagger grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="30d Total Requests"
          value={formatCompactNumber(data.totals.requests)}
          icon={<Cpu className="h-5 w-5" />}
        />
        <KpiCard
          label="30d Billable Units"
          value={formatCompactNumber(data.totals.billableUnits)}
          sublabel={`${formatCompactNumber(data.totals.inputTokens)} in · ${formatCompactNumber(data.totals.outputTokens)} out`}
          icon={<Coins className="h-5 w-5" />}
        />
        <KpiCard
          label="Active Reservations"
          value={data.reservations.length}
          sublabel="In-flight or uncleaned quota locks"
          tone={data.reservations.some((r) => r.isExpired) ? 'warning' : 'primary'}
        />
        <KpiCard
          label="Credit Adjustments"
          value={data.adjustments.length}
          sublabel="Recent bonus / deduction entries"
          tone="success"
        />
      </div>

      <AdminPanelCard title="Provider Usage Breakdown (30d)" description="Token volume and cost by provider.">
        {data.byProvider.length === 0 ? (
          <AdminEmptyState title="No usage records" description="Usage records appear as users run AI requests." />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--omni-border)] text-left text-xs text-[var(--omni-text-muted)]">
                  <th className="pb-2.5 font-medium">Provider</th>
                  <th className="pb-2.5 font-medium">Requests</th>
                  <th className="pb-2.5 font-medium">Billable Units</th>
                  <th className="pb-2.5 text-right font-medium">Recorded Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--omni-border)]">
                {data.byProvider.map((p) => (
                  <tr key={`${p.providerKey}:${p.currency}`}>
                    <td className="py-2.5 font-medium capitalize text-[var(--omni-text)]">{p.providerKey}</td>
                    <td className="py-2.5 tabular-nums text-[var(--omni-text)]">{p.requests.toLocaleString()}</td>
                    <td className="py-2.5 tabular-nums text-[var(--omni-text)]">{formatCompactNumber(p.billableUnits)}</td>
                    <td className="py-2.5 text-right tabular-nums text-[var(--omni-text)]">
                      {Number(p.providerCost).toFixed(4)} {p.currency}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </AdminPanelCard>

      <div className="grid gap-6 lg:grid-cols-2">
        <AdminPanelCard
          title="Active & Stale Reservations"
          description="Release stuck reservations blocking a user's conversation or quota."
        >
          {data.reservations.length === 0 ? (
            <AdminEmptyState title="No active reservations" description="All usage reservations have been settled." />
          ) : (
            <div className="divide-y divide-[var(--omni-border)] text-xs">
              {data.reservations.map((r) => (
                <div key={r.requestId} className="flex items-center justify-between gap-2 py-2.5">
                  <div className="min-w-0">
                    <Link href={`/admin/users/${r.user.id}`} className="font-medium text-[var(--omni-text)] hover:text-[var(--omni-accent)]">
                      {r.user.email ?? r.user.id}
                    </Link>
                    <p className="truncate text-[var(--omni-text-muted)]">
                      {r.providerKey}:{r.providerModelId} · {formatCompactNumber(r.reservedUnits)} units
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge tone={r.isExpired ? 'warning' : 'primary'}>
                      {r.isExpired ? 'Expired' : 'Active'}
                    </StatusBadge>
                    {canAdjustCredits && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void releaseReservation(r.requestId)}
                        className="rounded-lg border border-rose-500/30 p-1.5 text-rose-500 hover:bg-rose-500/10"
                        title="Release reservation"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </AdminPanelCard>

        <AdminPanelCard
          title="Recent Credit Adjustments"
          description="Adjust individual user credits from any User Detail Inspector page."
        >
          {data.adjustments.length === 0 ? (
            <AdminEmptyState
              title="No credit adjustments"
              description="Open any user in Users & Accounts to grant bonus monthly tokens."
            />
          ) : (
            <div className="divide-y divide-[var(--omni-border)] text-xs">
              {data.adjustments.map((a) => (
                <div key={a.id} className="flex items-center justify-between gap-2 py-2.5">
                  <div className="min-w-0">
                    <Link href={`/admin/users/${a.user.id}`} className="font-medium text-[var(--omni-text)] hover:text-[var(--omni-accent)]">
                      {a.user.email ?? a.user.id}
                    </Link>
                    <p className="truncate text-[var(--omni-text-muted)]">
                      {BigInt(a.deltaUnits) > 0 ? `+${a.deltaUnits}` : a.deltaUnits} · {a.reason}
                    </p>
                  </div>
                  <span className="text-[var(--omni-text-subtle)]">{a.actorEmail}</span>
                </div>
              ))}
            </div>
          )}
        </AdminPanelCard>
      </div>
    </div>
  )
}
