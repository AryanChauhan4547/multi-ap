'use client'

import React, { FormEvent, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, Coins, Shield, UserCheck, UserX } from 'lucide-react'
import {
  AdminEmptyState,
  AdminNoticeBanner,
  AdminPageHeader,
  AdminPanelCard,
  KpiCard,
  StatusBadge,
  formatCompactNumber,
} from './admin-ui'
import type { UserTelemetryRecord } from '@/lib/user-telemetry-types'

type UserDetailPayload = {
  user: {
    id: string
    name: string | null
    email: string | null
    emailVerified: string | null
    role: 'USER' | 'ADMIN' | 'SUPER_ADMIN'
    isActive: boolean
    billingExempt: boolean
    sessionVersion: number
    trialStartedAt: string | null
    ageVerified: boolean
    ageConsentGiven: boolean
    createdAt: string
    accounts: Array<{ provider: string; type: string }>
    subscriptions: Array<{
      id: string
      status: string
      billingInterval: string | null
      paymentProvider: string | null
      trialEndsAt: string | null
      currentPeriodEndsAt: string | null
      cancelAtPeriodEnd: boolean
      createdAt: string
      plan: { id: string; key: string; name: string; monthlyTokenAllowance: string | null }
    }>
    _count: {
      conversations: number
      usageRecords: number
      comparisonRuns: number
      experts: number
      knowledgeBases: number
      supportTickets: number
    }
    canManage: boolean
  }
  usage: {
    monthStart: string
    requests: number
    billableUnits: string
    inputTokens: string
    outputTokens: string
    providerCost: string
    activeReservations: number
    reservedUnits: string
    creditAdjustmentsMonth: string
  }
  creditHistory: Array<{
    id: string
    deltaUnits: string
    periodStart: string
    reason: string
    createdAt: string
    actorEmail: string
  }>
  auditLogs: Array<{
    id: string
    action: string
    targetType: string | null
    targetId: string | null
    createdAt: string
    actorEmail: string
  }>
  tickets: Array<{
    id: string
    subject: string
    status: string
    priority: string
    updatedAt: string
  }>
  telemetry?: UserTelemetryRecord
}

export function AdminUserDetailClient({
  initialData,
  isOwner,
  canAdjustCredits,
}: {
  initialData: UserDetailPayload
  isOwner: boolean
  canAdjustCredits: boolean
}) {
  const [data, setData] = useState<UserDetailPayload>(initialData)
  const [deltaUnits, setDeltaUnits] = useState('50000')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)

  const { user, usage, creditHistory, auditLogs, tickets, telemetry } = data

  async function reload() {
    const res = await fetch(`/api/admin/users/${user.id}`, { cache: 'no-store' })
    if (res.ok) {
      setData(await res.json())
    }
  }

  async function toggleStatus() {
    setBusy(true)
    setNotice(null)
    try {
      const res = await fetch(`/api/admin/users/${user.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ isActive: !user.isActive }),
      })
      const body = await res.json()
      if (!res.ok) throw new Error(body.error || 'Could not update status.')
      await reload()
      setNotice({ tone: 'success', text: 'Account status updated and sessions invalidated.' })
    } catch (err) {
      setNotice({ tone: 'error', text: err instanceof Error ? err.message : 'Update failed.' })
    } finally {
      setBusy(false)
    }
  }

  async function toggleBillingExempt() {
    setBusy(true)
    setNotice(null)
    try {
      const res = await fetch(`/api/admin/users/${user.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ billingExempt: !user.billingExempt }),
      })
      const body = await res.json()
      if (!res.ok) throw new Error(body.error || 'Could not update billing exemption.')
      await reload()
      setNotice({ tone: 'success', text: 'Billing exemption updated.' })
    } catch (err) {
      setNotice({ tone: 'error', text: err instanceof Error ? err.message : 'Update failed.' })
    } finally {
      setBusy(false)
    }
  }

  async function submitCreditAdjustment(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setNotice(null)
    try {
      const res = await fetch('/api/admin/credits', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          userId: user.id,
          deltaUnits: deltaUnits.trim(),
          reason: reason.trim(),
        }),
      })
      const body = await res.json()
      if (!res.ok) throw new Error(body.error || 'Could not adjust credits.')
      setReason('')
      await reload()
      setNotice({ tone: 'success', text: 'Monthly token credit adjustment recorded.' })
    } catch (err) {
      setNotice({ tone: 'error', text: err instanceof Error ? err.message : 'Adjustment failed.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div data-motion-id="MOTION-000339" className="omni-section-settle space-y-6">
      <div className="flex items-center gap-2 text-xs text-[var(--omni-text-muted)]">
        <Link href="/admin/users" className="inline-flex items-center gap-1 transition-colors hover:text-[var(--omni-text)]">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Users
        </Link>
      </div>

      <AdminPageHeader
        eyebrow={`Account Inspector · ${user.role}`}
        title={user.name || user.email || 'User Account'}
        description={`${user.email ?? 'No email'} · ID: ${user.id} · Session v${user.sessionVersion}`}
        actions={
          user.canManage && (
            <div className="flex flex-wrap gap-2">
              {isOwner && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={toggleBillingExempt}
                  className="omni-btn-secondary px-3 py-2 text-xs"
                >
                  {user.billingExempt ? 'Remove Billing Exempt' : 'Mark Billing Exempt'}
                </button>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={toggleStatus}
                className={
                  user.isActive
                    ? 'inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-600 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40 disabled:pointer-events-none disabled:opacity-45'
                    : 'omni-btn-primary px-3.5 py-2 text-xs'
                }
              >
                {user.isActive ? (
                  <>
                    <UserX className="h-3.5 w-3.5" /> Suspend Account
                  </>
                ) : (
                  <>
                    <UserCheck className="h-3.5 w-3.5" /> Reactivate Account
                  </>
                )}
              </button>
            </div>
          )
        }
      />

      {notice && (
        <AdminNoticeBanner tone={notice.tone} message={notice.text} onDismiss={() => setNotice(null)} />
      )}

      {/* KPI Row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Monthly Billable Units"
          value={formatCompactNumber(usage.billableUnits)}
          sublabel={`${usage.requests} requests this UTC month`}
          icon={<Coins className="h-5 w-5" />}
        />
        <KpiCard
          label="Credit Adjustments (Month)"
          value={formatCompactNumber(usage.creditAdjustmentsMonth)}
          sublabel={`${usage.activeReservations} active reservations`}
          tone="success"
        />
        <KpiCard
          label="Workspace Assets"
          value={user._count.conversations.toLocaleString()}
          sublabel={`${user._count.experts} agents · ${user._count.knowledgeBases} knowledge bases`}
        />
        <KpiCard
          label="Account Status"
          value={user.isActive ? 'Active' : 'Suspended'}
          sublabel={user.emailVerified ? 'Email verified' : 'Email unverified'}
          tone={user.isActive ? 'success' : 'danger'}
          icon={<Shield className="h-5 w-5" />}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Identity & Subscriptions */}
        <AdminPanelCard title="Identity & Subscriptions" description="Persisted account security & plan history.">
          <dl className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <dt className="text-[var(--omni-text-muted)]">Role</dt>
              <dd className="mt-1 font-medium text-[var(--omni-text)]">{user.role}</dd>
            </div>
            <div>
              <dt className="text-[var(--omni-text-muted)]">Billing Exempt</dt>
              <dd className="mt-1 font-medium text-[var(--omni-text)]">{user.billingExempt ? 'Yes' : 'No'}</dd>
            </div>
            <div>
              <dt className="text-[var(--omni-text-muted)]">Auth Providers</dt>
              <dd className="mt-1 font-medium text-[var(--omni-text)]">
                {user.accounts.length ? user.accounts.map((a) => a.provider).join(', ') : 'Email / Password'}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--omni-text-muted)]">Age Consent</dt>
              <dd className="mt-1 font-medium text-[var(--omni-text)]">{user.ageConsentGiven ? 'Confirmed' : 'Not given'}</dd>
            </div>
          </dl>

          <h3 className="mt-5 mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--omni-text-muted)]">
            Subscription History
          </h3>
          {user.subscriptions.length === 0 ? (
            <p className="text-xs text-[var(--omni-text-muted)]">No subscriptions recorded.</p>
          ) : (
            <div className="divide-y divide-[var(--omni-border)] text-xs">
              {user.subscriptions.map((s) => (
                <div key={s.id} className="flex items-center justify-between py-2">
                  <div>
                    <span className="font-medium text-[var(--omni-text)]">{s.plan.name}</span>
                    <span className="ml-2 text-[var(--omni-text-muted)]">
                      {s.paymentProvider ?? 'MANUAL'} · {s.billingInterval ?? 'CUSTOM'}
                    </span>
                  </div>
                  <StatusBadge tone={s.status === 'ACTIVE' ? 'success' : s.status === 'TRIALING' ? 'primary' : 'neutral'}>
                    {s.status}
                  </StatusBadge>
                </div>
              ))}
            </div>
          )}
        </AdminPanelCard>

        {/* Token Credit Adjustments */}
        <AdminPanelCard
          title="Token Credit Adjustments"
          description="Grant bonus tokens or apply deductions for the current UTC billing month."
        >
          {canAdjustCredits && (
            <form onSubmit={submitCreditAdjustment} className="mb-4 space-y-3 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)] p-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-xs font-medium text-[var(--omni-text)]">
                  Token Delta (e.g. 50000 or -10000)
                  <input
                    required
                    value={deltaUnits}
                    onChange={(e) => setDeltaUnits(e.target.value)}
                    className="omni-input mt-1 py-2 text-xs"
                  />
                </label>
                <label className="text-xs font-medium text-[var(--omni-text)]">
                  Reason
                  <input
                    required
                    maxLength={200}
                    placeholder="Promotional bonus / Support goodwill"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    className="omni-input mt-1 py-2 text-xs"
                  />
                </label>
              </div>
              <button type="submit" disabled={busy} className="omni-btn-primary px-3.5 py-2 text-xs">
                {busy ? 'Applying…' : 'Apply Credit Adjustment'}
              </button>
            </form>
          )}

          {creditHistory.length === 0 ? (
            <AdminEmptyState
              title="No credit adjustments"
              description="Manual token bonuses or deductions will appear here."
            />
          ) : (
            <div className="divide-y divide-[var(--omni-border)] text-xs">
              {creditHistory.map((item) => (
                <div key={item.id} className="flex items-center justify-between py-2.5">
                  <div>
                    <span className="font-semibold tabular-nums text-[var(--omni-text)]">
                      {BigInt(item.deltaUnits) > 0 ? `+${item.deltaUnits}` : item.deltaUnits} units
                    </span>
                    <p className="text-[var(--omni-text-muted)]">
                      {item.reason} · by {item.actorEmail}
                    </p>
                  </div>
                  <time className="text-[var(--omni-text-muted)]">
                    {new Date(item.createdAt).toLocaleDateString()}
                  </time>
                </div>
              ))}
            </div>
          )}
        </AdminPanelCard>
      </div>

      {telemetry && (
        <AdminPanelCard
          title="Collected Personal Profile, Device Diagnostics & Activity Stream"
          description="Consent-governed personal profile, browser/device fingerprint, route visits, and ad engagement."
        >
          <div className="grid gap-4 text-xs lg:grid-cols-3">
            <div className="space-y-1.5 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)]/50 p-3.5">
              <p className="font-semibold text-[var(--omni-text)]">Personal Profile &amp; Consent</p>
              <p><span className="text-[var(--omni-text-muted)]">Phone:</span> {telemetry.profile.phone || '—'}</p>
              <p><span className="text-[var(--omni-text-muted)]">Location:</span> {[telemetry.profile.city, telemetry.profile.country].filter(Boolean).join(', ') || '—'}</p>
              <p><span className="text-[var(--omni-text-muted)]">Occupation:</span> {telemetry.profile.occupation || '—'}</p>
              <p><span className="text-[var(--omni-text-muted)]">Organization:</span> {telemetry.profile.organization || '—'}</p>
              <p><span className="text-[var(--omni-text-muted)]">Age Group:</span> {telemetry.profile.ageGroup || '—'}</p>
              <p><span className="text-[var(--omni-text-muted)]">Interests:</span> {telemetry.profile.interests.length ? telemetry.profile.interests.join(', ') : '—'}</p>
              <p className="pt-1 text-[11px] text-[var(--omni-text-muted)]">
                Consent: Tracking {telemetry.consent.usageAndRouteTracking ? 'ON' : 'OFF'} · Device {telemetry.consent.deviceAndEnvironment ? 'ON' : 'OFF'} · Ads {telemetry.consent.personalizedAdsAndPush ? 'ON' : 'OFF'}
              </p>
            </div>

            <div className="space-y-1.5 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)]/50 p-3.5">
              <p className="font-semibold text-[var(--omni-text)]">Device &amp; Network</p>
              {telemetry.device ? (
                <>
                  <p><span className="text-[var(--omni-text-muted)]">Browser / OS:</span> {telemetry.device.browser} · {telemetry.device.os} ({telemetry.device.deviceType})</p>
                  <p><span className="text-[var(--omni-text-muted)]">Screen / Viewport:</span> {telemetry.device.screenResolution || '—'} / {telemetry.device.viewport || '—'}</p>
                  <p><span className="text-[var(--omni-text-muted)]">Timezone / Lang:</span> {telemetry.device.timezone || '—'} ({telemetry.device.language || '—'})</p>
                  <p><span className="text-[var(--omni-text-muted)]">Masked IP:</span> <span className="font-mono">{telemetry.device.ipMasked || '—'}</span></p>
                  <p><span className="text-[var(--omni-text-muted)]">Last Path:</span> <span className="font-mono">{telemetry.device.lastActivePath || '—'}</span></p>
                </>
              ) : (
                <p className="text-[var(--omni-text-muted)]">No device diagnostics captured yet.</p>
              )}
            </div>

            <div className="space-y-1.5 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)]/50 p-3.5">
              <p className="font-semibold text-[var(--omni-text)]">Engagement &amp; Ads</p>
              <p><span className="text-[var(--omni-text-muted)]">Page Views:</span> {telemetry.counters.totalPageViews}</p>
              <p><span className="text-[var(--omni-text-muted)]">Ad Impressions / Clicks:</span> {telemetry.counters.adImpressions} / {telemetry.counters.adClicks}</p>
              <div className="mt-2 max-h-28 space-y-1 overflow-y-auto">
                {telemetry.events.slice(0, 6).map((ev) => (
                  <p key={ev.id} className="truncate font-mono text-[11px] text-[var(--omni-text-muted)]">
                    [{ev.type}] {ev.path}
                  </p>
                ))}
              </div>
            </div>
          </div>
        </AdminPanelCard>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <AdminPanelCard title="Recent Audit Events" description="Events where this account was actor or target.">
          {auditLogs.length === 0 ? (
            <p className="text-xs text-[var(--omni-text-muted)]">No audit events recorded.</p>
          ) : (
            <div className="divide-y divide-[var(--omni-border)] text-xs">
              {auditLogs.map((log) => (
                <div key={log.id} className="flex items-center justify-between py-2">
                  <div>
                    <StatusBadge tone="primary">{log.action}</StatusBadge>
                    <span className="ml-2 text-[var(--omni-text-muted)]">by {log.actorEmail}</span>
                  </div>
                  <time className="text-[var(--omni-text-muted)]">
                    {new Date(log.createdAt).toLocaleString()}
                  </time>
                </div>
              ))}
            </div>
          )}
        </AdminPanelCard>

        <AdminPanelCard title="Support Tickets" description="Tickets opened by this user.">
          {tickets.length === 0 ? (
            <p className="text-xs text-[var(--omni-text-muted)]">No support tickets.</p>
          ) : (
            <div className="divide-y divide-[var(--omni-border)] text-xs">
              {tickets.map((t) => (
                <Link
                  key={t.id}
                  href={`/admin/support?ticketId=${t.id}`}
                  className="flex items-center justify-between py-2.5 text-[var(--omni-text)] transition-colors hover:text-[var(--omni-accent)]"
                >
                  <span className="font-medium">{t.subject}</span>
                  <StatusBadge tone={t.status === 'resolved' || t.status === 'closed' ? 'success' : 'warning'}>
                    {t.status}
                  </StatusBadge>
                </Link>
              ))}
            </div>
          )}
        </AdminPanelCard>
      </div>
    </div>
  )
}
