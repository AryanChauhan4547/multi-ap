'use client'

import { FormEvent, useCallback, useEffect, useState } from 'react'
import {
  Activity,
  Check,
  Database,
  Download,
  Eye,
  MonitorSmartphone,
  Save,
  ShieldCheck,
  Trash2,
} from 'lucide-react'
import {
  AGE_GROUP_OPTIONS,
  INTEREST_OPTIONS,
  OCCUPATION_OPTIONS,
  type UserConsentState,
  type UserDeviceSnapshot,
  type UserEngagementCounters,
  type UserPersonalProfile,
  type UserTelemetryEvent,
} from '@/lib/user-telemetry-types'

interface TelemetryPayload {
  account: {
    id: string
    name: string | null
    email: string | null
    role: string
    emailVerified: boolean
    ageVerified: boolean
    createdAt: string | null
    planName: string
    conversationsCount: number
    messagesCount: number
    totalRequests: number
    totalTokensUsed: string
    memoriesCount: number
    memoryEnabled: boolean
  }
  consent: UserConsentState
  profile: UserPersonalProfile
  device: UserDeviceSnapshot | null
  counters: UserEngagementCounters
  events: UserTelemetryEvent[]
}

export function UserDataPrivacyCard() {
  const [data, setData] = useState<TelemetryPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)

  const [consent, setConsent] = useState<UserConsentState>({
    acknowledgedAt: null,
    essentialAccountAndSecurity: true,
    usageAndRouteTracking: false,
    deviceAndEnvironment: false,
    personalProfileAndInterests: false,
    personalizedAdsAndPush: false,
    updatedAt: null,
  })
  const [profile, setProfile] = useState<UserPersonalProfile>({
    fullName: '',
    phone: '',
    city: '',
    country: '',
    occupation: '',
    organization: '',
    ageGroup: '',
    preferredLanguage: '',
    marketingSource: '',
    interests: [],
  })

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/user/telemetry', { cache: 'no-store' })
      if (!res.ok) return
      const payload = (await res.json()) as TelemetryPayload
      setData(payload)
      setConsent(payload.consent)
      setProfile({
        ...payload.profile,
        fullName: payload.profile.fullName || payload.account.name || '',
      })
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  async function savePreferences(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setNotice(null)
    try {
      const res = await fetch('/api/user/telemetry', {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          consent: {
            acknowledge: true,
            usageAndRouteTracking: consent.usageAndRouteTracking,
            deviceAndEnvironment: consent.deviceAndEnvironment,
            personalProfileAndInterests: consent.personalProfileAndInterests,
            personalizedAdsAndPush: consent.personalizedAdsAndPush,
          },
          profile,
        }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.error || 'Could not save privacy and profile settings.')
      window.dispatchEvent(new CustomEvent('omni:telemetry-updated'))
      await load()
      setNotice({ tone: 'success', text: 'Your personal profile, data collection consent, and ad preferences have been saved.' })
    } catch (err) {
      setNotice({ tone: 'error', text: err instanceof Error ? err.message : 'Save failed.' })
    } finally {
      setBusy(false)
    }
  }

  async function clearActivity() {
    setBusy(true)
    setNotice(null)
    try {
      const res = await fetch('/api/user/telemetry', {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ includeProfile: false }),
      })
      if (!res.ok) throw new Error('Could not clear collected activity.')
      window.dispatchEvent(new CustomEvent('omni:telemetry-updated'))
      await load()
      setNotice({ tone: 'success', text: 'Collected activity log, route counters, and device snapshot cleared.' })
    } catch (err) {
      setNotice({ tone: 'error', text: err instanceof Error ? err.message : 'Clear failed.' })
    } finally {
      setBusy(false)
    }
  }

  function toggleInterest(label: string) {
    setProfile((prev) => ({
      ...prev,
      interests: prev.interests.includes(label)
        ? prev.interests.filter((item) => item !== label)
        : [...prev.interests, label],
    }))
  }

  if (loading) {
    return (
      <section className="omni-card p-6 text-xs text-[var(--omni-text-muted)]">
        Loading your data collection &amp; privacy dashboard…
      </section>
    )
  }

  const topRoutes = Object.entries(data?.counters.routeVisits ?? {})
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)

  return (
    <div className="space-y-6">
      {/* Transparency Summary */}
      <section className="omni-card space-y-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--omni-border)] pb-4">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--omni-accent-soft)] text-[var(--omni-accent)]">
              <Eye className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-[var(--omni-text)]">
                Your Data Transparency &amp; Collection Center
              </h2>
              <p className="mt-0.5 text-xs text-[var(--omni-text-muted)]">
                See everything OmniAI Studio collects — from account &amp; personal profile details to activity tracking, device info, and ad personalization.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href="/api/user/telemetry?export=1"
              className="omni-btn-secondary inline-flex h-8 items-center gap-1.5 px-3 text-xs"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Download My Data (JSON)
            </a>
            <button
              type="button"
              disabled={busy}
              onClick={() => void clearActivity()}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 text-xs font-medium text-rose-600 transition-colors hover:bg-rose-500/20 disabled:opacity-50 dark:text-rose-300"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Clear Activity
            </button>
          </div>
        </div>

        {notice && (
          <div
            role="status"
            className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
              notice.tone === 'success'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
            }`}
          >
            {notice.text}
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)]/60 p-3">
            <p className="text-[11px] text-[var(--omni-text-muted)]">Account &amp; Plan</p>
            <p className="mt-1 truncate text-sm font-semibold text-[var(--omni-text)]">
              {data?.account.planName ?? 'Free'}
            </p>
            <p className="mt-0.5 truncate text-[11px] text-[var(--omni-text-subtle)]">{data?.account.email}</p>
          </div>
          <div className="rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)]/60 p-3">
            <p className="text-[11px] text-[var(--omni-text-muted)]">AI Usage Stored</p>
            <p className="mt-1 text-sm font-semibold tabular-nums text-[var(--omni-text)]">
              {data?.account.conversationsCount ?? 0} chats · {data?.account.messagesCount ?? 0} msgs
            </p>
            <p className="mt-0.5 text-[11px] text-[var(--omni-text-subtle)]">
              {Number(data?.account.totalTokensUsed ?? '0').toLocaleString()} tokens · {data?.account.memoriesCount ?? 0} memories
            </p>
          </div>
          <div className="rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)]/60 p-3">
            <p className="text-[11px] text-[var(--omni-text-muted)]">Tracked Activity</p>
            <p className="mt-1 text-sm font-semibold tabular-nums text-[var(--omni-text)]">
              {data?.counters.totalPageViews ?? 0} views · {Math.round((data?.counters.totalSessionSeconds ?? 0) / 60)}m dwell
            </p>
            <p className="mt-0.5 text-[11px] text-[var(--omni-text-subtle)]">
              {data?.counters.totalPromptsSent ?? 0} prompts · {data?.counters.totalImagesGenerated ?? 0} images · {data?.counters.totalModelSwitches ?? 0} switches
            </p>
          </div>
          <div className="rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)]/60 p-3">
            <p className="text-[11px] text-[var(--omni-text-muted)]">Ads &amp; Offers</p>
            <p className="mt-1 text-sm font-semibold tabular-nums text-[var(--omni-text)]">
              {consent.personalizedAdsAndPush ? 'Enabled' : 'Paused'}
            </p>
            <p className="mt-0.5 text-[11px] text-[var(--omni-text-subtle)]">
              {data?.counters.adImpressions ?? 0} shown · {data?.counters.adClicks ?? 0} clicked
            </p>
          </div>
        </div>
      </section>

      {/* Consent Controls + Personal Profile Form */}
      <form onSubmit={savePreferences} className="omni-card space-y-5 p-5 sm:p-6">
        <div className="border-b border-[var(--omni-border)] pb-3">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-[var(--omni-text)]">
            <ShieldCheck className="h-4 w-4 text-[var(--omni-accent)]" aria-hidden="true" />
            Data Collection Permissions &amp; Personal Profile
          </h3>
          <p className="mt-0.5 text-xs text-[var(--omni-text-muted)]">
            Control each data category below. We never collect raw passwords, API keys, or card details for analytics or ads.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)]/50 p-3.5 text-xs">
            <input
              type="checkbox"
              checked={consent.usageAndRouteTracking}
              onChange={(e) => setConsent((c) => ({ ...c, usageAndRouteTracking: e.target.checked }))}
              className="mt-0.5 h-4 w-4 accent-[var(--omni-accent)]"
            />
            <span>
              <strong className="block text-[var(--omni-text)]">Usage &amp; Route Activity Tracking</strong>
              <span className="mt-0.5 block text-[var(--omni-text-muted)]">
                Tracks visited workspace routes, feature interactions, and engagement timestamps.
              </span>
            </span>
          </label>

          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)]/50 p-3.5 text-xs">
            <input
              type="checkbox"
              checked={consent.deviceAndEnvironment}
              onChange={(e) => setConsent((c) => ({ ...c, deviceAndEnvironment: e.target.checked }))}
              className="mt-0.5 h-4 w-4 accent-[var(--omni-accent)]"
            />
            <span>
              <strong className="block text-[var(--omni-text)]">Device, Browser &amp; Network Diagnostics</strong>
              <span className="mt-0.5 block text-[var(--omni-text-muted)]">
                Collects OS, browser, screen/viewport size, timezone, language, theme, and masked IP.
              </span>
            </span>
          </label>

          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)]/50 p-3.5 text-xs">
            <input
              type="checkbox"
              checked={consent.personalProfileAndInterests}
              onChange={(e) => setConsent((c) => ({ ...c, personalProfileAndInterests: e.target.checked }))}
              className="mt-0.5 h-4 w-4 accent-[var(--omni-accent)]"
            />
            <span>
              <strong className="block text-[var(--omni-text)]">Personal Profile &amp; Interests</strong>
              <span className="mt-0.5 block text-[var(--omni-text-muted)]">
                Stores your profile details (phone, location, occupation, company, AI interests).
              </span>
            </span>
          </label>

          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)]/50 p-3.5 text-xs">
            <input
              type="checkbox"
              checked={consent.personalizedAdsAndPush}
              onChange={(e) => setConsent((c) => ({ ...c, personalizedAdsAndPush: e.target.checked }))}
              className="mt-0.5 h-4 w-4 accent-[var(--omni-accent)]"
            />
            <span>
              <strong className="block text-[var(--omni-text)]">Personalized Ads &amp; Promotional Push</strong>
              <span className="mt-0.5 block text-[var(--omni-text-muted)]">
                Allows targeted workspace offers, plan deals, and announcement pushes based on interests.
              </span>
            </span>
          </label>
        </div>

        <div className="grid gap-3 border-t border-[var(--omni-border)] pt-4 sm:grid-cols-2">
          <label className="text-xs font-medium text-[var(--omni-text-muted)]">
            Full Name
            <input
              type="text"
              maxLength={120}
              value={profile.fullName}
              onChange={(e) => setProfile((p) => ({ ...p, fullName: e.target.value }))}
              placeholder="Your full name"
              className="omni-input mt-1.5 w-full rounded-xl px-3 py-2 text-xs"
            />
          </label>
          <label className="text-xs font-medium text-[var(--omni-text-muted)]">
            Phone / WhatsApp
            <input
              type="tel"
              maxLength={32}
              value={profile.phone}
              onChange={(e) => setProfile((p) => ({ ...p, phone: e.target.value }))}
              placeholder="+91 98765 43210"
              className="omni-input mt-1.5 w-full rounded-xl px-3 py-2 text-xs"
            />
          </label>
          <label className="text-xs font-medium text-[var(--omni-text-muted)]">
            City
            <input
              type="text"
              maxLength={80}
              value={profile.city}
              onChange={(e) => setProfile((p) => ({ ...p, city: e.target.value }))}
              placeholder="e.g. Bengaluru, Delhi"
              className="omni-input mt-1.5 w-full rounded-xl px-3 py-2 text-xs"
            />
          </label>
          <label className="text-xs font-medium text-[var(--omni-text-muted)]">
            Country
            <input
              type="text"
              maxLength={80}
              value={profile.country}
              onChange={(e) => setProfile((p) => ({ ...p, country: e.target.value }))}
              placeholder="e.g. India"
              className="omni-input mt-1.5 w-full rounded-xl px-3 py-2 text-xs"
            />
          </label>
          <label className="text-xs font-medium text-[var(--omni-text-muted)]">
            Occupation / Role
            <select
              value={profile.occupation}
              onChange={(e) => setProfile((p) => ({ ...p, occupation: e.target.value }))}
              className="omni-input mt-1.5 w-full rounded-xl px-3 py-2 text-xs"
            >
              <option value="">Select occupation</option>
              {OCCUPATION_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>{opt}</option>
              ))}
            </select>
          </label>
          <label className="text-xs font-medium text-[var(--omni-text-muted)]">
            Company / College
            <input
              type="text"
              maxLength={120}
              value={profile.organization}
              onChange={(e) => setProfile((p) => ({ ...p, organization: e.target.value }))}
              placeholder="Organization or university"
              className="omni-input mt-1.5 w-full rounded-xl px-3 py-2 text-xs"
            />
          </label>
          <label className="text-xs font-medium text-[var(--omni-text-muted)]">
            Age Group
            <select
              value={profile.ageGroup}
              onChange={(e) => setProfile((p) => ({ ...p, ageGroup: e.target.value }))}
              className="omni-input mt-1.5 w-full rounded-xl px-3 py-2 text-xs"
            >
              <option value="">Select age group</option>
              {AGE_GROUP_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>{opt}</option>
              ))}
            </select>
          </label>
          <label className="text-xs font-medium text-[var(--omni-text-muted)]">
            How did you find OmniAI Studio?
            <input
              type="text"
              maxLength={80}
              value={profile.marketingSource}
              onChange={(e) => setProfile((p) => ({ ...p, marketingSource: e.target.value }))}
              placeholder="e.g. Google Search, YouTube, GitHub, Friend"
              className="omni-input mt-1.5 w-full rounded-xl px-3 py-2 text-xs"
            />
          </label>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-medium text-[var(--omni-text-muted)]">AI Topics &amp; Interests</p>
          <div className="flex flex-wrap gap-2">
            {INTEREST_OPTIONS.map((interest) => {
              const active = profile.interests.includes(interest)
              return (
                <button
                  key={interest}
                  type="button"
                  onClick={() => toggleInterest(interest)}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition-colors ${
                    active
                      ? 'border-[var(--omni-accent)] bg-[var(--omni-accent-soft)] font-medium text-[var(--omni-accent)]'
                      : 'border-[var(--omni-border)] bg-[var(--omni-surface-2)] text-[var(--omni-text-muted)] hover:text-[var(--omni-text)]'
                  }`}
                >
                  {active && <Check className="h-3 w-3" aria-hidden="true" />}
                  {interest}
                </button>
              )
            })}
          </div>
        </div>

        <div className="flex justify-end border-t border-[var(--omni-border)] pt-4">
          <button type="submit" disabled={busy} className="omni-btn-primary text-xs">
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            {busy ? 'Saving…' : 'Save Profile & Consent Preferences'}
          </button>
        </div>
      </form>

      {/* Live Collected Data Inspector */}
      <section className="omni-card space-y-4 p-5 sm:p-6">
        <div className="border-b border-[var(--omni-border)] pb-3">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-[var(--omni-text)]">
            <Database className="h-4 w-4 text-[var(--omni-accent)]" aria-hidden="true" />
            What Data We Currently Hold About You
          </h3>
          <p className="mt-0.5 text-xs text-[var(--omni-text-muted)]">
            Live read-out of your captured technical diagnostics, visited routes, and recent tracked events.
          </p>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)]/50 p-4">
            <h4 className="flex items-center gap-1.5 text-xs font-semibold text-[var(--omni-text)]">
              <MonitorSmartphone className="h-3.5 w-3.5 text-[var(--omni-accent)]" aria-hidden="true" />
              Device &amp; Environment Snapshot
            </h4>
            {data?.device ? (
              <dl className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
                <div><dt className="text-[var(--omni-text-muted)]">Browser / OS</dt><dd className="font-medium text-[var(--omni-text)]">{data.device.browser} · {data.device.os}</dd></div>
                <div><dt className="text-[var(--omni-text-muted)]">Device Type</dt><dd className="font-medium capitalize text-[var(--omni-text)]">{data.device.deviceType}</dd></div>
                <div><dt className="text-[var(--omni-text-muted)]">Screen / Viewport</dt><dd className="font-mono text-[var(--omni-text)]">{data.device.screenResolution || '—'} / {data.device.viewport || '—'}</dd></div>
                <div><dt className="text-[var(--omni-text-muted)]">Timezone / Lang</dt><dd className="font-mono text-[var(--omni-text)]">{data.device.timezone || '—'} ({data.device.language || '—'})</dd></div>
                <div><dt className="text-[var(--omni-text-muted)]">Masked IP</dt><dd className="font-mono text-[var(--omni-text)]">{data.device.ipMasked ?? '—'}</dd></div>
                <div><dt className="text-[var(--omni-text-muted)]">Hardware / GPU</dt><dd className="truncate font-mono text-[var(--omni-text)]">{data.device.cpuCores ? `${data.device.cpuCores}c` : '—'}{data.device.memoryGb ? `/${data.device.memoryGb}GB` : ''}{data.device.gpuRenderer ? ` · ${data.device.gpuRenderer}` : ''}</dd></div>
                <div><dt className="text-[var(--omni-text-muted)]">Last Active Route</dt><dd className="truncate font-mono text-[var(--omni-text)]">{data.device.lastActivePath || '—'}</dd></div>
              </dl>
            ) : (
              <p className="mt-2 text-xs text-[var(--omni-text-muted)]">
                No device snapshot stored yet. Enable Device Diagnostics above and browse any page.
              </p>
            )}
          </div>

          <div className="rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)]/50 p-4">
            <h4 className="flex items-center gap-1.5 text-xs font-semibold text-[var(--omni-text)]">
              <Activity className="h-3.5 w-3.5 text-[var(--omni-accent)]" aria-hidden="true" />
              Most Visited Workspace Routes
            </h4>
            {topRoutes.length > 0 ? (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {topRoutes.map(([route, count]) => (
                  <span
                    key={route}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--omni-border)] bg-[var(--omni-surface)] px-2.5 py-1 font-mono text-[11px] text-[var(--omni-text)]"
                  >
                    <span>{route}</span>
                    <span className="rounded bg-[var(--omni-surface-2)] px-1.5 text-[10px] text-[var(--omni-text-muted)]">
                      {count}×
                    </span>
                  </span>
                ))}
              </div>
            ) : (
              <p className="mt-2 text-xs text-[var(--omni-text-muted)]">No route visits recorded yet.</p>
            )}
          </div>
        </div>

        {data && data.events.length > 0 && (
          <div className="overflow-x-auto rounded-xl border border-[var(--omni-border)]">
            <table className="min-w-full text-xs">
              <thead>
                <tr className="border-b border-[var(--omni-border)] bg-[var(--omni-surface-2)]/60 text-left text-[10px] font-semibold uppercase tracking-wider text-[var(--omni-text-subtle)]">
                  <th className="px-3.5 py-2">Event</th>
                  <th className="px-3.5 py-2">Route</th>
                  <th className="px-3.5 py-2">Detail</th>
                  <th className="px-3.5 py-2 text-right">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--omni-border)]">
                {data.events.slice(0, 12).map((ev) => (
                  <tr key={ev.id}>
                    <td className="whitespace-nowrap px-3.5 py-2 font-mono text-[11px] text-[var(--omni-accent)]">{ev.type}</td>
                    <td className="whitespace-nowrap px-3.5 py-2 font-mono text-[11px] text-[var(--omni-text)]">{ev.path}</td>
                    <td className="max-w-[260px] truncate px-3.5 py-2 text-[var(--omni-text-muted)]">{ev.label}</td>
                    <td suppressHydrationWarning className="whitespace-nowrap px-3.5 py-2 text-right font-mono text-[11px] text-[var(--omni-text-subtle)]">
                      {new Date(ev.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
