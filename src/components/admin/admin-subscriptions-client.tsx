'use client'

import React, { FormEvent, useState } from 'react'
import Link from 'next/link'
import { Search, UserCog } from 'lucide-react'
import {
  AdminEmptyState,
  AdminNoticeBanner,
  AdminPageHeader,
  AdminPanelCard,
  KpiCard,
  StatusBadge,
} from './admin-ui'

export type SubscriptionRow = {
  id: string
  status: string
  billingInterval: string | null
  paymentProvider: string | null
  providerSubscriptionId: string | null
  trialEndsAt: string | null
  currentPeriodEndsAt: string | null
  cancelAtPeriodEnd: boolean
  createdAt: string
  user: { id: string; name: string | null; email: string | null }
  plan: {
    id: string
    key: string
    name: string
    currency: string
    monthlyPriceMinor: number | null
    yearlyPriceMinor: number | null
  }
}

export function AdminSubscriptionsClient({
  initialSubscriptions,
  initialTotal,
  statusCounts,
  canWrite,
}: {
  initialSubscriptions: SubscriptionRow[]
  initialTotal: number
  statusCounts: Record<string, number>
  canWrite: boolean
}) {
  const [rows, setRows] = useState<SubscriptionRow[]>(initialSubscriptions)
  const [total, setTotal] = useState(initialTotal)
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('')
  const [provider, setProvider] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)

  async function load(opts?: { q?: string; status?: string; provider?: string }) {
    setBusy(true)
    setNotice(null)
    try {
      const params = new URLSearchParams()
      const nextQ = opts?.q ?? q.trim()
      const nextStatus = opts?.status ?? status
      const nextProvider = opts?.provider ?? provider
      if (nextQ) params.set('q', nextQ)
      if (nextStatus) params.set('status', nextStatus)
      if (nextProvider) params.set('provider', nextProvider)
      const res = await fetch(`/api/admin/subscriptions?${params.toString()}`, { cache: 'no-store' })
      const body = (await res.json().catch(() => ({}))) as {
        subscriptions?: SubscriptionRow[]
        total?: number
        error?: string
      }
      if (!res.ok) throw new Error(body.error || 'Could not load subscriptions.')
      setRows(body.subscriptions ?? [])
      setTotal(body.total ?? 0)
    } catch (err) {
      setNotice({ tone: 'error', text: err instanceof Error ? err.message : 'Load failed.' })
    } finally {
      setBusy(false)
    }
  }

  async function handleSearch(e: FormEvent) {
    e.preventDefault()
    await load()
  }

  async function revokeManual(sub: SubscriptionRow) {
    setBusy(true)
    setNotice(null)
    try {
      const res = await fetch('/api/admin/subscriptions', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ subscriptionId: sub.id, action: 'cancel' }),
      })
      const body = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) throw new Error(body.error || 'Could not revoke subscription.')
      await load()
      setNotice({ tone: 'success', text: `Revoked manual subscription for ${sub.user.email ?? sub.user.id}.` })
    } catch (err) {
      setNotice({ tone: 'error', text: err instanceof Error ? err.message : 'Revocation failed.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        eyebrow="Revenue & Plans"
        title="Subscriptions"
        description="Monitor active trials, paid Stripe/Razorpay subscriptions, past-due renewals, and manual owner grants."
        actions={
          <Link href="/admin/plans" className="omni-btn-secondary px-3.5 py-2 text-xs">
            Manage Plans &amp; Coupons
          </Link>
        }
      />

      {notice && (
        <AdminNoticeBanner tone={notice.tone} message={notice.text} onDismiss={() => setNotice(null)} />
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard label="Active Paid" value={statusCounts.ACTIVE ?? 0} tone="success" />
        <KpiCard label="Trialing" value={statusCounts.TRIALING ?? 0} tone="primary" />
        <KpiCard label="Past Due" value={statusCounts.PAST_DUE ?? 0} tone="warning" />
        <KpiCard
          label="Canceled / Expired"
          value={(statusCounts.CANCELED ?? 0) + (statusCounts.EXPIRED ?? 0)}
          tone="neutral"
        />
      </div>

      <AdminPanelCard title="Subscription Ledger" description={`${total} matching subscription records`}>
        <form
          onSubmit={handleSearch}
          data-motion-id="MOTION-000336"
          className="omni-focus-sweep mb-5 flex flex-wrap items-center gap-3 rounded-xl transition-shadow duration-200"
        >
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--omni-text-muted)]" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Filter by user email or name..."
              className="omni-input w-full rounded-xl py-2 pl-9 pr-3 text-sm"
            />
          </div>
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value)
              void load({ status: e.target.value })
            }}
            className="omni-input w-auto rounded-xl px-3 py-2 text-sm"
          >
            <option value="">All statuses</option>
            <option value="ACTIVE">ACTIVE</option>
            <option value="TRIALING">TRIALING</option>
            <option value="PAST_DUE">PAST_DUE</option>
            <option value="CANCELED">CANCELED</option>
            <option value="EXPIRED">EXPIRED</option>
          </select>
          <select
            value={provider}
            onChange={(e) => {
              setProvider(e.target.value)
              void load({ provider: e.target.value })
            }}
            className="omni-input w-auto rounded-xl px-3 py-2 text-sm"
          >
            <option value="">All sources</option>
            <option value="STRIPE">Stripe</option>
            <option value="RAZORPAY">Razorpay</option>
            <option value="MANUAL">Manual / Trial</option>
          </select>
          <button type="submit" disabled={busy} className="omni-btn-primary px-4 py-2 text-xs">
            Filter
          </button>
        </form>

        {rows.length === 0 ? (
          <AdminEmptyState
            icon={<UserCog className="h-5 w-5" />}
            title="No subscriptions found"
            description="Adjust filters or grant a plan from Users & Accounts."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--omni-border)] text-left text-xs text-[var(--omni-text-muted)]">
                  <th className="pb-2.5 pr-4 font-medium">Customer</th>
                  <th className="pb-2.5 pr-4 font-medium">Plan</th>
                  <th className="pb-2.5 pr-4 font-medium">Source</th>
                  <th className="pb-2.5 pr-4 font-medium">Status</th>
                  <th className="pb-2.5 pr-4 font-medium">Period End</th>
                  {canWrite && <th className="pb-2.5 text-right font-medium">Action</th>}
                </tr>
              </thead>
              <tbody data-motion-id="MOTION-000335" className="divide-y divide-[var(--omni-border)]">
                {rows.map((s, idx) => (
                  <tr
                    key={s.id}
                    className="omni-card-stagger transition-colors hover:bg-[var(--omni-surface-2)]/60"
                    style={{ animationDelay: `${Math.min(idx, 8) * 26}ms` }}
                  >
                    <td className="py-3 pr-4">
                      <Link
                        href={`/admin/users/${s.user.id}`}
                        className="font-medium text-[var(--omni-text)] hover:text-[var(--omni-accent)]"
                      >
                        {s.user.email || s.user.name || s.user.id}
                      </Link>
                    </td>
                    <td className="py-3 pr-4">
                      <span className="font-medium text-[var(--omni-text)]">{s.plan.name}</span>
                      <span className="ml-1.5 font-mono text-xs text-[var(--omni-text-muted)]">
                        {s.billingInterval ?? 'CUSTOM'}
                      </span>
                    </td>
                    <td className="py-3 pr-4 text-xs text-[var(--omni-text-muted)]">
                      {s.paymentProvider ?? 'Manual / Trial'}
                    </td>
                    <td className="py-3 pr-4">
                      <StatusBadge
                        tone={
                          s.status === 'ACTIVE'
                            ? 'success'
                            : s.status === 'TRIALING'
                              ? 'primary'
                              : s.status === 'PAST_DUE'
                                ? 'warning'
                                : 'neutral'
                        }
                        dot
                      >
                        {s.status}
                      </StatusBadge>
                    </td>
                    <td className="py-3 pr-4 font-mono text-xs tabular-nums text-[var(--omni-text-muted)]">
                      {s.currentPeriodEndsAt
                        ? new Date(s.currentPeriodEndsAt).toLocaleDateString()
                        : s.trialEndsAt
                          ? new Date(s.trialEndsAt).toLocaleDateString()
                          : '—'}
                    </td>
                    {canWrite && (
                      <td className="py-3 text-right">
                        {!s.paymentProvider && (s.status === 'ACTIVE' || s.status === 'TRIALING') ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void revokeManual(s)}
                            className="rounded-lg border border-rose-500/30 px-2.5 py-1 text-xs text-rose-500 transition-colors hover:bg-rose-500/10 disabled:opacity-45"
                          >
                            Revoke
                          </button>
                        ) : (
                          <span className="text-xs text-[var(--omni-text-subtle)]">—</span>
                        )}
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
