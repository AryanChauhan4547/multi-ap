'use client'

import React, { FormEvent, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  Activity,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  Megaphone,
  MonitorSmartphone,
  MousePointerClick,
  Search,
  Send,
  Users,
} from 'lucide-react'
import {
  AdminEmptyState,
  AdminNoticeBanner,
  AdminPageHeader,
  AdminPanelCard,
  KpiCard,
  StatusBadge,
  formatCompactNumber,
} from './admin-ui'
import {
  INTEREST_OPTIONS,
  type UserConsentState,
  type UserDeviceSnapshot,
  type UserEngagementCounters,
  type UserPersonalProfile,
  type UserTelemetryEvent,
} from '@/lib/user-telemetry-types'

export interface AdminUserDataSummary {
  totalUsers: number
  acknowledgedUsers: number
  trackingEnabledUsers: number
  deviceEnabledUsers: number
  adsEnabledUsers: number
  profilesWithDetails: number
  totalTrackedPageViews: number
  totalAdImpressions: number
  totalAdClicks: number
  topRoutes: Array<{ path: string; visits: number }>
  interestBreakdown: Array<{ interest: string; count: number }>
  deviceBreakdown: Array<{ deviceType: string; count: number }>
}

export interface AdminUserDataRow {
  id: string
  name: string | null
  email: string | null
  role: string
  isActive: boolean
  emailVerified: boolean
  ageVerified: boolean
  createdAt: string
  planName: string
  conversationsCount: number
  requestsCount: number
  billableUnits: string
  memoriesCount: number
  consent: UserConsentState
  profile: UserPersonalProfile
  device: UserDeviceSnapshot | null
  counters: UserEngagementCounters
  recentEvents: UserTelemetryEvent[]
}

export function AdminUserDataClient({
  initialSummary,
  initialUsers,
  canPushAds,
}: {
  initialSummary: AdminUserDataSummary
  initialUsers: AdminUserDataRow[]
  canPushAds: boolean
}) {
  const [summary, setSummary] = useState(initialSummary)
  const [users, setUsers] = useState(initialUsers)
  const [query, setQuery] = useState('')
  const [expandedUserId, setExpandedUserId] = useState<string | null>(initialUsers[0]?.id ?? null)

  // Ad / Promotional Push form state
  const [category, setCategory] = useState<'ad' | 'promotion' | 'announcement'>('promotion')
  const [severity, setSeverity] = useState<'info' | 'success' | 'warning'>('info')
  const [audienceMode, setAudienceMode] = useState<'all' | 'interest' | 'user'>('all')
  const [targetInterest, setTargetInterest] = useState<string>(INTEREST_OPTIONS[0])
  const [targetEmail, setTargetEmail] = useState('')
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [ctaLabel, setCtaLabel] = useState('Explore Pro Plans')
  const [ctaUrl, setCtaUrl] = useState('/workspace/premium')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)

  const filteredUsers = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return users
    return users.filter((u) => {
      const hay = [
        u.name,
        u.email,
        u.profile.fullName,
        u.profile.phone,
        u.profile.city,
        u.profile.country,
        u.profile.occupation,
        u.profile.organization,
        ...u.profile.interests,
        u.device?.browser,
        u.device?.os,
        u.device?.timezone,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      return hay.includes(q)
    })
  }, [query, users])

  async function refreshData() {
    const res = await fetch('/api/admin/user-data', { cache: 'no-store' })
    if (!res.ok) return
    const payload = (await res.json()) as { summary: AdminUserDataSummary; users: AdminUserDataRow[] }
    setSummary(payload.summary)
    setUsers(payload.users)
  }

  async function pushAd(e: FormEvent) {
    e.preventDefault()
    if (!canPushAds || busy) return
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
          ...(audienceMode === 'user' && targetEmail.trim() ? { targetEmail: targetEmail.trim() } : {}),
          ...(audienceMode === 'interest' && targetInterest ? { targetInterest } : {}),
          ...(ctaLabel.trim() ? { ctaLabel: ctaLabel.trim() } : {}),
          ...(ctaUrl.trim() ? { ctaUrl: ctaUrl.trim() } : {}),
        }),
      })
      const payload = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) throw new Error(payload.error || 'Could not publish promotional push.')
      setTitle('')
      setBody('')
      setNotice({
        tone: 'success',
        text:
          audienceMode === 'user'
            ? `Targeted ${category} pushed live to ${targetEmail.trim()}.`
            : audienceMode === 'interest'
              ? `${category} pushed live to users interested in "${targetInterest}".`
              : `${category} pushed live to all opted-in workspace users.`,
      })
      await refreshData()
    } catch (err) {
      setNotice({ tone: 'error', text: err instanceof Error ? err.message : 'Push failed.' })
    } finally {
      setBusy(false)
    }
  }

  const ctr =
    summary.totalAdImpressions > 0
      ? `${((summary.totalAdClicks / summary.totalAdImpressions) * 100).toFixed(1)}% CTR`
      : 'No clicks yet'

  return (
    <div className="omni-section-settle space-y-6">
      <AdminPageHeader
        eyebrow="Users, Telemetry & Growth"
        title="User Data, Tracking & Ad Push"
        description="Complete visibility into consented personal profiles, device diagnostics, route engagement, and live promotional ad pushes."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <a
              href="/api/admin/user-data?export=1"
              className="omni-btn-secondary inline-flex h-9 items-center gap-1.5 px-3 text-xs"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export All User Data (JSON)
            </a>
          </div>
        }
      />

      {notice && (
        <AdminNoticeBanner tone={notice.tone} message={notice.text} onDismiss={() => setNotice(null)} />
      )}

      {/* KPI Row */}
      <div className="omni-card-stagger grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Tracked / Consented Users"
          value={`${summary.trackingEnabledUsers} / ${summary.totalUsers}`}
          sublabel={`${summary.acknowledgedUsers} acknowledged · ${summary.profilesWithDetails} enriched profiles`}
          icon={<Users className="h-4 w-4" />}
          tone="primary"
        />
        <KpiCard
          label="Ad-Push Reachable"
          value={summary.adsEnabledUsers}
          sublabel="Opted-in for targeted offers & ads"
          icon={<Megaphone className="h-4 w-4" />}
          tone="success"
        />
        <KpiCard
          label="Tracked Page Views"
          value={formatCompactNumber(summary.totalTrackedPageViews)}
          sublabel={`${summary.deviceEnabledUsers} device snapshots captured`}
          icon={<Activity className="h-4 w-4" />}
        />
        <KpiCard
          label="Ad Impressions / Clicks"
          value={`${summary.totalAdImpressions} / ${summary.totalAdClicks}`}
          sublabel={ctr}
          icon={<MousePointerClick className="h-4 w-4" />}
        />
      </div>

      {/* Live Ad & Promotional Push Studio */}
      {canPushAds && (
        <AdminPanelCard
          title="Push Live Ad / Promotional Offer"
          description="Deliver sponsored offers, upgrade deals, or targeted announcements directly into users' workspaces with impression & click tracking."
        >
          <form onSubmit={pushAd} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="text-xs font-medium text-[var(--omni-text-muted)]">
                Push Category
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as 'ad' | 'promotion' | 'announcement')}
                  className="omni-input mt-1.5 w-full rounded-xl border border-[var(--ds-line-strong)] bg-[var(--ds-panel)] px-3 py-2 text-xs text-[var(--ds-text)]"
                >
                  <option value="promotion">Promotional Offer</option>
                  <option value="ad">Sponsored Ad</option>
                  <option value="announcement">Announcement</option>
                </select>
              </label>

              <label className="text-xs font-medium text-[var(--omni-text-muted)]">
                Target Audience
                <select
                  value={audienceMode}
                  onChange={(e) => setAudienceMode(e.target.value as 'all' | 'interest' | 'user')}
                  className="omni-input mt-1.5 w-full rounded-xl border border-[var(--ds-line-strong)] bg-[var(--ds-panel)] px-3 py-2 text-xs text-[var(--ds-text)]"
                >
                  <option value="all">All Opted-In Users</option>
                  <option value="interest">By User Interest Segment</option>
                  <option value="user">Specific User Email</option>
                </select>
              </label>

              {audienceMode === 'interest' ? (
                <label className="text-xs font-medium text-[var(--omni-text-muted)]">
                  Target Interest
                  <select
                    value={targetInterest}
                    onChange={(e) => setTargetInterest(e.target.value)}
                    className="omni-input mt-1.5 w-full rounded-xl border border-[var(--ds-line-strong)] bg-[var(--ds-panel)] px-3 py-2 text-xs text-[var(--ds-text)]"
                  >
                    {INTEREST_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                </label>
              ) : audienceMode === 'user' ? (
                <label className="text-xs font-medium text-[var(--omni-text-muted)]">
                  Target User Email
                  <input
                    required
                    type="email"
                    value={targetEmail}
                    onChange={(e) => setTargetEmail(e.target.value)}
                    placeholder="user@example.com"
                    className="omni-input mt-1.5 w-full rounded-xl border border-[var(--ds-line-strong)] bg-[var(--ds-panel)] px-3 py-2 text-xs text-[var(--ds-text)]"
                  />
                </label>
              ) : (
                <label className="text-xs font-medium text-[var(--omni-text-muted)]">
                  Banner Tone
                  <select
                    value={severity}
                    onChange={(e) => setSeverity(e.target.value as 'info' | 'success' | 'warning')}
                    className="omni-input mt-1.5 w-full rounded-xl border border-[var(--ds-line-strong)] bg-[var(--ds-panel)] px-3 py-2 text-xs text-[var(--ds-text)]"
                  >
                    <option value="info">Info / Accent</option>
                    <option value="success">Success / Deal</option>
                    <option value="warning">Highlight / Limited Time</option>
                  </select>
                </label>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-medium text-[var(--omni-text-muted)]">
                Headline / Title
                <input
                  required
                  minLength={2}
                  maxLength={120}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Unlock Pro · 4× More AI Tokens"
                  className="omni-input mt-1.5 w-full rounded-xl border border-[var(--ds-line-strong)] bg-[var(--ds-panel)] px-3 py-2 text-xs text-[var(--ds-text)]"
                />
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-xs font-medium text-[var(--omni-text-muted)]">
                  CTA Button Label
                  <input
                    maxLength={60}
                    value={ctaLabel}
                    onChange={(e) => setCtaLabel(e.target.value)}
                    placeholder="Explore Pro Plans"
                    className="omni-input mt-1.5 w-full rounded-xl border border-[var(--ds-line-strong)] bg-[var(--ds-panel)] px-3 py-2 text-xs text-[var(--ds-text)]"
                  />
                </label>
                <label className="text-xs font-medium text-[var(--omni-text-muted)]">
                  CTA Destination URL
                  <input
                    maxLength={300}
                    value={ctaUrl}
                    onChange={(e) => setCtaUrl(e.target.value)}
                    placeholder="/workspace/premium"
                    className="omni-input mt-1.5 w-full rounded-xl border border-[var(--ds-line-strong)] bg-[var(--ds-panel)] px-3 py-2 font-mono text-xs text-[var(--ds-text)]"
                  />
                </label>
              </div>
            </div>

            <label className="block text-xs font-medium text-[var(--omni-text-muted)]">
              Offer / Ad Message
              <textarea
                required
                rows={2}
                maxLength={2000}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Write a crisp promotional message for your workspace users..."
                className="omni-input mt-1.5 w-full rounded-xl px-3 py-2 text-xs"
              />
            </label>

            <div className="flex justify-end">
              <button type="submit" disabled={busy} className="omni-btn-primary text-xs">
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                {busy ? 'Pushing…' : 'Push Live to Workspace'}
              </button>
            </div>
          </form>
        </AdminPanelCard>
      )}

      {/* Route & Interest Analytics */}
      <div className="grid gap-6 lg:grid-cols-2">
        <AdminPanelCard
          title="Top Tracked Workspace Routes"
          description="Aggregated page visits across all consented users."
        >
          {summary.topRoutes.length === 0 ? (
            <p className="text-xs text-[var(--omni-text-muted)]">
              No route visits tracked yet. Visits appear automatically once users consent to tracking.
            </p>
          ) : (
            <div className="space-y-2">
              {summary.topRoutes.map((r) => (
                <div
                  key={r.path}
                  className="flex items-center justify-between rounded-lg border border-[var(--omni-border)] bg-[var(--omni-surface-2)]/45 px-3 py-2 text-xs"
                >
                  <span className="font-mono text-[var(--omni-text)]">{r.path}</span>
                  <span className="font-mono font-semibold tabular-nums text-[var(--omni-accent)]">
                    {r.visits} visits
                  </span>
                </div>
              ))}
            </div>
          )}
        </AdminPanelCard>

        <AdminPanelCard
          title="User Interests & Device Mix"
          description="Self-reported AI interests and captured device form factors."
        >
          <div className="space-y-4">
            <div>
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--omni-text-muted)]">
                Audience Interests
              </p>
              {summary.interestBreakdown.length === 0 ? (
                <p className="text-xs text-[var(--omni-text-muted)]">No user interests recorded yet.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {summary.interestBreakdown.map((item) => (
                    <span
                      key={item.interest}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[var(--omni-border)] bg-[var(--omni-surface-2)] px-2.5 py-1 text-xs text-[var(--omni-text)]"
                    >
                      <span>{item.interest}</span>
                      <span className="font-mono text-[11px] font-semibold text-[var(--omni-accent)]">
                        {item.count}
                      </span>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="border-t border-[var(--omni-border)] pt-3">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--omni-text-muted)]">
                Device Types
              </p>
              {summary.deviceBreakdown.length === 0 ? (
                <p className="text-xs text-[var(--omni-text-muted)]">No device diagnostics captured yet.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {summary.deviceBreakdown.map((d) => (
                    <span
                      key={d.deviceType}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--omni-border)] bg-[var(--omni-surface-2)] px-3 py-1 text-xs capitalize text-[var(--omni-text)]"
                    >
                      <MonitorSmartphone className="h-3.5 w-3.5 text-[var(--omni-accent)]" aria-hidden="true" />
                      <span>{d.deviceType}</span>
                      <strong className="font-mono">{d.count}</strong>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </AdminPanelCard>
      </div>

      {/* Complete User Data Directory */}
      <AdminPanelCard
        title="Complete User Data Directory"
        description={`${filteredUsers.length} of ${users.length} accounts · expand any row to inspect personal profile, device fingerprint, consent status, and recent events.`}
        actions={
          <div className="relative w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--omni-text-subtle)]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, email, city, interest…"
              className="omni-input h-8 w-full rounded-xl pl-8 pr-3 text-xs"
            />
          </div>
        }
      >
        {filteredUsers.length === 0 ? (
          <AdminEmptyState
            title="No matching users"
            description="Try a different search query or clear the filter."
          />
        ) : (
          <div className="divide-y divide-[var(--omni-border)]">
            {filteredUsers.map((u) => {
              const isExpanded = expandedUserId === u.id
              return (
                <div key={u.id} className="py-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-[var(--omni-text)]">
                          {u.profile.fullName || u.name || u.email || u.id}
                        </span>
                        <span className="font-mono text-xs text-[var(--omni-text-muted)]">{u.email}</span>
                        <StatusBadge tone={u.consent.acknowledgedAt ? 'success' : 'warning'} dot>
                          {u.consent.acknowledgedAt ? 'Consent Recorded' : 'Pending Consent'}
                        </StatusBadge>
                        {u.consent.personalizedAdsAndPush && (
                          <StatusBadge tone="primary">Ad-Ready</StatusBadge>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-[var(--omni-text-muted)]">
                        {u.profile.occupation || 'Role unset'}
                        {u.profile.city || u.profile.country
                          ? ` · ${[u.profile.city, u.profile.country].filter(Boolean).join(', ')}`
                          : ''}
                        {u.profile.phone ? ` · ${u.profile.phone}` : ''}
                        {' · '}
                        {u.counters.totalPageViews} views · {Math.round((u.counters.totalSessionSeconds ?? 0) / 60)}m dwell · {u.counters.totalPromptsSent ?? 0} prompts · {u.counters.totalImagesGenerated ?? 0} imgs · {u.requestsCount} AI reqs
                        {u.device ? ` · ${u.device.browser}/${u.device.os} (${u.device.timezone || 'UTC'})` : ''}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {canPushAds && u.email && (
                        <button
                          type="button"
                          onClick={() => {
                            setAudienceMode('user')
                            setTargetEmail(u.email ?? '')
                            window.scrollTo({ top: 0, behavior: 'smooth' })
                          }}
                          className="omni-btn-secondary h-8 px-2.5 text-xs"
                        >
                          Target Ad
                        </button>
                      )}
                      <Link
                        href={`/admin/users/${u.id}`}
                        className="omni-btn-secondary inline-flex h-8 items-center gap-1 px-2.5 text-xs"
                      >
                        Inspector
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => setExpandedUserId(isExpanded ? null : u.id)}
                        className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-[var(--omni-border)] bg-[var(--omni-surface-2)] px-2.5 text-xs text-[var(--omni-text)]"
                      >
                        {isExpanded ? 'Hide' : 'Full Data'}
                        {isExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="mt-3 grid gap-3 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)]/45 p-4 text-xs lg:grid-cols-3">
                      <div className="space-y-1.5">
                        <p className="font-semibold text-[var(--omni-text)]">Personal Profile &amp; Consent</p>
                        <p><span className="text-[var(--omni-text-muted)]">Phone:</span> {u.profile.phone || '—'}</p>
                        <p><span className="text-[var(--omni-text-muted)]">Location:</span> {[u.profile.city, u.profile.country].filter(Boolean).join(', ') || '—'}</p>
                        <p><span className="text-[var(--omni-text-muted)]">Occupation:</span> {u.profile.occupation || '—'}</p>
                        <p><span className="text-[var(--omni-text-muted)]">Organization:</span> {u.profile.organization || '—'}</p>
                        <p><span className="text-[var(--omni-text-muted)]">Age / Source:</span> {u.profile.ageGroup || '—'} · {u.profile.marketingSource || '—'}</p>
                        <p><span className="text-[var(--omni-text-muted)]">Interests:</span> {u.profile.interests.length ? u.profile.interests.join(', ') : '—'}</p>
                        <p className="pt-1 text-[11px] text-[var(--omni-text-muted)]">
                          Consent: Tracking={u.consent.usageAndRouteTracking ? 'ON' : 'OFF'} · Device={u.consent.deviceAndEnvironment ? 'ON' : 'OFF'} · Profile={u.consent.personalProfileAndInterests ? 'ON' : 'OFF'} · Ads={u.consent.personalizedAdsAndPush ? 'ON' : 'OFF'}
                        </p>
                      </div>

                      <div className="space-y-1.5">
                        <p className="font-semibold text-[var(--omni-text)]">Device &amp; Network Diagnostics</p>
                        {u.device ? (
                          <>
                            <p><span className="text-[var(--omni-text-muted)]">Browser / OS:</span> {u.device.browser} · {u.device.os} ({u.device.deviceType})</p>
                            <p><span className="text-[var(--omni-text-muted)]">Screen / Viewport:</span> {u.device.screenResolution || '—'} / {u.device.viewport || '—'}</p>
                            <p><span className="text-[var(--omni-text-muted)]">CPU / RAM / GPU:</span> <span className="font-mono">{u.device.cpuCores ? `${u.device.cpuCores} cores` : '—'} · {u.device.memoryGb ? `${u.device.memoryGb} GB` : '—'} · {u.device.gpuRenderer || '—'}</span></p>
                            <p><span className="text-[var(--omni-text-muted)]">Timezone / Lang:</span> {u.device.timezone || '—'} ({u.device.language || '—'})</p>
                            <p><span className="text-[var(--omni-text-muted)]">Theme / Network:</span> {u.device.colorScheme || '—'} · {u.device.connectionType || '—'}{u.device.downlinkMbps ? ` (${u.device.downlinkMbps} Mbps)` : ''}</p>
                            <p><span className="text-[var(--omni-text-muted)]">Masked IP / Hash:</span> <span className="font-mono">{u.device.ipMasked || '—'} ({u.device.ipFingerprint || '—'})</span></p>
                            <p><span className="text-[var(--omni-text-muted)]">Last Route:</span> <span className="font-mono">{u.device.lastActivePath || '—'}</span></p>
                          </>
                        ) : (
                          <p className="text-[var(--omni-text-muted)]">No device snapshot recorded yet.</p>
                        )}
                        {Object.keys(u.counters.inferredInterests ?? {}).length > 0 && (
                          <p className="pt-1 text-[11px]">
                            <span className="text-[var(--omni-text-muted)]">Auto-Inferred Interests:</span>{' '}
                            {Object.entries(u.counters.inferredInterests)
                              .sort((a, b) => b[1] - a[1])
                              .slice(0, 4)
                              .map(([k, v]) => `${k} (${v})`)
                              .join(', ')}
                          </p>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <p className="font-semibold text-[var(--omni-text)]">Recent Tracked Activity ({u.recentEvents.length})</p>
                        {u.recentEvents.length === 0 ? (
                          <p className="text-[var(--omni-text-muted)]">No events recorded yet.</p>
                        ) : (
                          <ul className="max-h-36 space-y-1 overflow-y-auto pr-1">
                            {u.recentEvents.slice(0, 8).map((ev) => (
                              <li key={ev.id} className="flex items-center justify-between gap-2 text-[11px]">
                                <span className="truncate font-mono text-[var(--omni-text)]">
                                  [{ev.type}] {ev.path}
                                </span>
                                <span suppressHydrationWarning className="shrink-0 font-mono text-[10px] text-[var(--omni-text-subtle)]">
                                  {new Date(ev.createdAt).toLocaleTimeString()}
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </AdminPanelCard>
    </div>
  )
}
