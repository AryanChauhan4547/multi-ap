'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Check, ChevronDown, ChevronUp, ShieldCheck, SlidersHorizontal, Sparkles } from 'lucide-react'
import { usePresenceState } from '@/lib/motion/presence'
import { useMotion } from '@/providers/MotionProvider'
import {
  INTEREST_OPTIONS,
  OCCUPATION_OPTIONS,
  type UserConsentState,
  type UserPersonalProfile,
} from '@/lib/user-telemetry-types'

function detectGpuRenderer(): string | null {
  try {
    const canvas = document.createElement('canvas')
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl')
    if (!gl) return null
    const ext = gl.getExtension('WEBGL_debug_renderer_info')
    const raw = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)
    return typeof raw === 'string' && raw.trim() ? raw.trim().slice(0, 140) : null
  } catch {
    return null
  }
}

function collectClientDeviceSnapshot() {
  if (typeof window === 'undefined') return undefined
  const nav = navigator as Navigator & {
    connection?: { effectiveType?: string; downlink?: number; rtt?: number }
    deviceMemory?: number
  }
  let referrerHost: string | null = null
  try {
    if (document.referrer) {
      referrerHost = new URL(document.referrer).host
    }
  } catch {
    referrerHost = null
  }
  const search = new URLSearchParams(window.location.search)
  const isDark = document.documentElement.classList.contains('dark')
  return {
    screenResolution: `${window.screen?.width ?? 0}x${window.screen?.height ?? 0}`,
    viewport: `${window.innerWidth}x${window.innerHeight}`,
    language: navigator.language || 'en-US',
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    colorScheme: isDark ? 'dark' : 'light',
    connectionType: nav.connection?.effectiveType ?? null,
    downlinkMbps: typeof nav.connection?.downlink === 'number' ? nav.connection.downlink : null,
    rttMs: typeof nav.connection?.rtt === 'number' ? Math.round(nav.connection.rtt) : null,
    cpuCores: typeof navigator.hardwareConcurrency === 'number' ? navigator.hardwareConcurrency : null,
    memoryGb: typeof nav.deviceMemory === 'number' ? nav.deviceMemory : null,
    gpuRenderer: detectGpuRenderer(),
    pixelRatio: typeof window.devicePixelRatio === 'number' ? Number(window.devicePixelRatio.toFixed(2)) : null,
    platform: navigator.platform || null,
    touchPoints: typeof navigator.maxTouchPoints === 'number' ? navigator.maxTouchPoints : null,
    utmSource: search.get('utm_source')?.slice(0, 80) ?? null,
    utmCampaign: search.get('utm_campaign')?.slice(0, 80) ?? null,
    referrerHost,
  }
}

export function UserTelemetryConsentGate({ enabled }: { enabled: boolean }) {
  const pathname = usePathname()
  const { effectiveQuality } = useMotion()
  const isStatic = effectiveQuality === 'static'

  const [loaded, setLoaded] = useState(false)
  const [consent, setConsent] = useState<UserConsentState | null>(null)
  const [customizeOpen, setCustomizeOpen] = useState(false)
  const [busy, setBusy] = useState(false)

  const [draftTracking, setDraftTracking] = useState(true)
  const [draftDevice, setDraftDevice] = useState(true)
  const [draftProfile, setDraftProfile] = useState(true)
  const [draftAds, setDraftAds] = useState(true)

  const [phone, setPhone] = useState('')
  const [city, setCity] = useState('')
  const [country, setCountry] = useState('')
  const [occupation, setOccupation] = useState('')
  const [interests, setInterests] = useState<string[]>([])

  const lastTrackedPathRef = useRef<string | null>(null)

  const shouldShowModal = enabled && loaded && consent !== null && consent.acknowledgedAt === null
  const presence = usePresenceState(shouldShowModal, 220)

  const fetchTelemetryState = useCallback(async () => {
    if (!enabled) return
    try {
      const res = await fetch('/api/user/telemetry', { cache: 'no-store' })
      if (!res.ok) return
      const data = (await res.json()) as { consent?: UserConsentState; profile?: UserPersonalProfile }
      if (data.consent) {
        setConsent(data.consent)
        if (data.consent.acknowledgedAt) {
          setDraftTracking(data.consent.usageAndRouteTracking)
          setDraftDevice(data.consent.deviceAndEnvironment)
          setDraftProfile(data.consent.personalProfileAndInterests)
          setDraftAds(data.consent.personalizedAdsAndPush)
        }
      }
      if (data.profile) {
        setPhone(data.profile.phone || '')
        setCity(data.profile.city || '')
        setCountry(data.profile.country || '')
        setOccupation(data.profile.occupation || '')
        setInterests(Array.isArray(data.profile.interests) ? data.profile.interests : [])
      }
    } catch {
      // ignore offline/transient errors
    } finally {
      setLoaded(true)
    }
  }, [enabled])

  useEffect(() => {
    void fetchTelemetryState()
  }, [fetchTelemetryState])

  useEffect(() => {
    if (!enabled) return
    const onUpdated = () => {
      void fetchTelemetryState()
    }
    window.addEventListener('omni:telemetry-updated', onUpdated)
    return () => window.removeEventListener('omni:telemetry-updated', onUpdated)
  }, [enabled, fetchTelemetryState])

  // Send live page_view, dwell heartbeat, custom feature events & device diagnostics
  useEffect(() => {
    if (!enabled || !consent) return
    if (!consent.usageAndRouteTracking && !consent.deviceAndEnvironment) return
    if (lastTrackedPathRef.current === pathname) return
    lastTrackedPathRef.current = pathname

    const device = consent.deviceAndEnvironment ? collectClientDeviceSnapshot() : undefined
    void fetch('/api/user/telemetry', {
      method: 'POST',
      keepalive: true,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        type: pathname.startsWith('/workspace/premium') ? 'plan_view' : 'page_view',
        path: pathname,
        label: (typeof document !== 'undefined' && document.title.trim() ? document.title.trim().slice(0, 120) : pathname),
        ...(device ? { device } : {}),
      }),
    }).catch(() => undefined)
  }, [enabled, consent, pathname])

  useEffect(() => {
    if (!enabled || !consent?.usageAndRouteTracking) return
    const sendDwell = (seconds: number) => {
      if (document.visibilityState !== 'visible') return
      void fetch('/api/user/telemetry', {
        method: 'POST',
        keepalive: true,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          type: 'dwell_heartbeat',
          path: pathname,
          label: `Active on ${pathname}`,
          metadata: { dwellSeconds: seconds },
        }),
      }).catch(() => undefined)
    }
    const timer = window.setInterval(() => sendDwell(30), 30_000)

    const onCustomTrack = (event: Event) => {
      const detail = (event as CustomEvent<{
        type?: 'feature_use' | 'chat_activity' | 'model_switch' | 'image_generate' | 'search_query' | 'cta_click'
        label?: string
        metadata?: Record<string, string | number | boolean | null>
      }>).detail
      if (!detail?.type || !detail?.label) return
      void fetch('/api/user/telemetry', {
        method: 'POST',
        keepalive: true,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          type: detail.type,
          path: pathname,
          label: detail.label.slice(0, 160),
          ...(detail.metadata ? { metadata: detail.metadata } : {}),
        }),
      }).catch(() => undefined)
    }
    window.addEventListener('omni:telemetry-track', onCustomTrack)

    return () => {
      window.clearInterval(timer)
      window.removeEventListener('omni:telemetry-track', onCustomTrack)
    }
  }, [enabled, consent?.usageAndRouteTracking, pathname])

  async function saveChoice(mode: 'accept_all' | 'custom' | 'essential_only') {
    if (busy) return
    setBusy(true)
    try {
      const nextConsent =
        mode === 'accept_all'
          ? {
              acknowledge: true,
              usageAndRouteTracking: true,
              deviceAndEnvironment: true,
              personalProfileAndInterests: true,
              personalizedAdsAndPush: true,
            }
          : mode === 'essential_only'
            ? {
                acknowledge: true,
                usageAndRouteTracking: false,
                deviceAndEnvironment: false,
                personalProfileAndInterests: false,
                personalizedAdsAndPush: false,
              }
            : {
                acknowledge: true,
                usageAndRouteTracking: draftTracking,
                deviceAndEnvironment: draftDevice,
                personalProfileAndInterests: draftProfile,
                personalizedAdsAndPush: draftAds,
              }

      const hasProfileInput = Boolean(
        phone.trim() || city.trim() || country.trim() || occupation.trim() || interests.length > 0,
      )
      const res = await fetch('/api/user/telemetry', {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          consent: nextConsent,
          ...(hasProfileInput && nextConsent.personalProfileAndInterests
            ? {
                profile: {
                  phone: phone.trim(),
                  city: city.trim(),
                  country: country.trim(),
                  occupation: occupation.trim(),
                  interests,
                },
              }
            : {}),
        }),
      })
      if (res.ok) {
        const updated = (await res.json()) as { consent?: UserConsentState }
        if (updated.consent) {
          setConsent(updated.consent)
          lastTrackedPathRef.current = null
        }
        window.dispatchEvent(new CustomEvent('omni:telemetry-updated'))
      }
    } finally {
      setBusy(false)
    }
  }

  function toggleInterest(label: string) {
    setInterests((prev) => (prev.includes(label) ? prev.filter((item) => item !== label) : [...prev, label]))
  }

  if (!presence.rendered) return null

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-label="Data collection and personalization transparency"
      data-state={presence.phase}
      className={`fixed inset-x-3 bottom-3 z-40 mx-auto max-w-2xl rounded-2xl border border-[var(--ds-line-strong)] bg-[var(--ds-panel)]/98 p-4 shadow-2xl backdrop-blur-xl sm:inset-x-auto sm:right-5 sm:bottom-5 sm:p-5 ${
        isStatic
          ? ''
          : 'transition-[opacity,transform] duration-220 ease-[cubic-bezier(0.16,1,0.3,1)]'
      } ${presence.phase === 'entered' ? 'translate-y-0 opacity-100' : 'translate-y-3 opacity-0'}`}
    >
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--ds-line)] bg-[var(--ds-accent-soft)] text-[var(--ds-accent)]">
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[var(--ds-text)]">
              Data Collection &amp; Personalization Transparency
            </h2>
            <Link
              href="/workspace/settings?tab=privacy"
              className="text-[11px] font-medium text-[var(--ds-accent)] hover:underline"
            >
              Inspect my data →
            </Link>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-[var(--ds-text-2)]">
            We believe you should know exactly what data OmniAI Studio collects. Choose what you allow us to track for
            personalization, analytics, and in-app offers:
          </p>

          <ul className="mt-2.5 grid gap-1.5 text-[11px] text-[var(--ds-text-2)] sm:grid-cols-2">
            <li className="rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-2)]/70 px-2.5 py-1.5">
              <strong className="text-[var(--ds-text)]">Personal Profile:</strong> Name, email, optional phone/city, role &amp; AI interests
            </li>
            <li className="rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-2)]/70 px-2.5 py-1.5">
              <strong className="text-[var(--ds-text)]">Activity Tracking:</strong> Pages visited, tools &amp; models used, engagement
            </li>
            <li className="rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-2)]/70 px-2.5 py-1.5">
              <strong className="text-[var(--ds-text)]">Device &amp; Network:</strong> Browser, OS, screen size, timezone &amp; masked IP
            </li>
            <li className="rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-2)]/70 px-2.5 py-1.5">
              <strong className="text-[var(--ds-text)]">Ads &amp; Offers:</strong> Targeted workspace promotions, deals &amp; updates
            </li>
          </ul>

          <p className="mt-2 text-[10px] text-[var(--ds-text-3)]">
            Passwords, private API keys, and payment secrets are never collected for tracking. View, export, or clear all
            collected data anytime in Settings → Privacy &amp; Data.
          </p>

          {customizeOpen && (
            <div className="mt-3 space-y-3 rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel-2)]/50 p-3">
              <div className="grid gap-2 text-xs sm:grid-cols-2">
                <label className="flex cursor-pointer items-center gap-2 text-[var(--ds-text)]">
                  <input
                    type="checkbox"
                    checked={draftTracking}
                    onChange={(e) => setDraftTracking(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[var(--ds-accent)]"
                  />
                  <span>Activity &amp; Route Tracking</span>
                </label>
                <label className="flex cursor-pointer items-center gap-2 text-[var(--ds-text)]">
                  <input
                    type="checkbox"
                    checked={draftDevice}
                    onChange={(e) => setDraftDevice(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[var(--ds-accent)]"
                  />
                  <span>Device &amp; Browser Diagnostics</span>
                </label>
                <label className="flex cursor-pointer items-center gap-2 text-[var(--ds-text)]">
                  <input
                    type="checkbox"
                    checked={draftProfile}
                    onChange={(e) => setDraftProfile(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[var(--ds-accent)]"
                  />
                  <span>Personal Profile &amp; Interests</span>
                </label>
                <label className="flex cursor-pointer items-center gap-2 text-[var(--ds-text)]">
                  <input
                    type="checkbox"
                    checked={draftAds}
                    onChange={(e) => setDraftAds(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[var(--ds-accent)]"
                  />
                  <span>Personalized Ads &amp; Push Offers</span>
                </label>
              </div>

              {draftProfile && (
                <div className="space-y-2.5 border-t border-[var(--ds-line)] pt-2.5">
                  <p className="text-[11px] font-medium text-[var(--ds-text)]">
                    Optional personal details (helps personalize recommendations &amp; offers)
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <select
                      aria-label="Occupation"
                      value={occupation}
                      onChange={(e) => setOccupation(e.target.value)}
                      className="omni-input h-8 px-2.5 text-xs"
                    >
                      <option value="">Occupation / Role (optional)</option>
                      {OCCUPATION_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>{opt}</option>
                      ))}
                    </select>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="Phone / WhatsApp (optional)"
                      maxLength={32}
                      className="omni-input h-8 px-2.5 text-xs"
                    />
                    <input
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="City (optional)"
                      maxLength={80}
                      className="omni-input h-8 px-2.5 text-xs"
                    />
                    <input
                      type="text"
                      value={country}
                      onChange={(e) => setCountry(e.target.value)}
                      placeholder="Country (optional)"
                      maxLength={80}
                      className="omni-input h-8 px-2.5 text-xs"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {INTEREST_OPTIONS.map((interest) => {
                      const active = interests.includes(interest)
                      return (
                        <button
                          key={interest}
                          type="button"
                          onClick={() => toggleInterest(interest)}
                          className={`inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] transition-colors ${
                            active
                              ? 'border-[var(--ds-accent)] bg-[var(--ds-accent-soft)] text-[var(--ds-accent)] font-medium'
                              : 'border-[var(--ds-line)] bg-[var(--ds-panel)] text-[var(--ds-text-2)] hover:text-[var(--ds-text)]'
                          }`}
                        >
                          {active && <Check className="h-3 w-3" aria-hidden="true" />}
                          {interest}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="mt-3.5 flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void saveChoice('accept_all')}
              className="ds-btn-primary inline-flex h-8 cursor-pointer items-center gap-1.5 px-3.5 text-xs font-medium disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              {busy ? 'Saving…' : 'Accept All & Personalize'}
            </button>

            {customizeOpen ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void saveChoice('custom')}
                className="ds-btn-secondary inline-flex h-8 cursor-pointer items-center gap-1.5 px-3 text-xs font-medium disabled:opacity-50"
              >
                Save Selected
              </button>
            ) : null}

            <button
              type="button"
              disabled={busy}
              onClick={() => setCustomizeOpen((prev) => !prev)}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-2)] px-3 text-xs font-medium text-[var(--ds-text-2)] transition-colors hover:text-[var(--ds-text)]"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Customize</span>
              {customizeOpen ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => void saveChoice('essential_only')}
              className="ml-auto cursor-pointer px-2 py-1 text-[11px] font-medium text-[var(--ds-text-3)] transition-colors hover:text-[var(--ds-text)] disabled:opacity-50"
            >
              Essential Only
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
