'use client'

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { useTheme } from '@/hooks/use-theme'
import { useMotion } from '@/providers/MotionProvider'
import { CinematicSectionTransition } from '@/components/motion/CinematicSectionTransition'
import { useGsapChoreography } from '@/components/motion/useGsapChoreography'
import { ContextualPopoverMorph } from '@/components/motion/controls/ContextualPopoverMorph'
import { SpatialNotificationStack, type SpatialNotificationItem } from '@/components/motion/app-interactions/SpatialNotificationStack'
import { SuccessCheckmarkDraw } from '@/components/motion/app-interactions/SuccessCheckmarkDraw'
import {
  ArrowLeft,
  CreditCard,
  Database,
  KeyRound,
  Moon,
  Plug,
  Settings2,
  ShieldCheck,
  Sun,
  UserCog,
} from 'lucide-react'

type SettingsTab = 'general' | 'privacy' | 'connections' | 'security' | 'account'

export function SettingsShell({
  generalSection,
  privacySection,
  connectionsSection,
  securitySection,
  billingSection,
  dangerSection,
  initialTab = 'general',
}: {
  generalSection: ReactNode
  privacySection?: ReactNode
  connectionsSection: ReactNode
  securitySection: ReactNode
  billingSection: ReactNode
  dangerSection: ReactNode
  initialTab?: SettingsTab
}) {
  const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab)
  const [tabDirection, setTabDirection] = useState<1 | -1>(1)
  const { theme, toggleTheme } = useTheme()
  const { effectiveQuality, capabilities, preference, setPreference, isPaused } = useMotion()
  const isStaticMotion = effectiveQuality === 'static'
  const isDark = theme === 'dark'
  const [motionHelpOpen, setMotionHelpOpen] = useState(false)
  const panelWrapRef = useRef<HTMLDivElement>(null)
  const navRef = useRef<HTMLElement>(null)
  const tabButtonRefs = useRef<Record<SettingsTab, HTMLButtonElement | null>>({
    general: null,
    privacy: null,
    connections: null,
    security: null,
    account: null,
  })
  const [railPill, setRailPill] = useState<{ left: number; top: number; width: number; height: number; ready: boolean }>({
    left: 0,
    top: 0,
    width: 0,
    height: 0,
    ready: false,
  })
  useGsapChoreography(panelWrapRef, 'gsap-context-panel-reveal')

  const tabOrder: readonly SettingsTab[] = ['general', 'privacy', 'connections', 'security', 'account']

  const handleSelectTab = (next: SettingsTab) => {
    if (next === activeTab) return
    const prevIdx = tabOrder.indexOf(activeTab)
    const nextIdx = tabOrder.indexOf(next)
    setTabDirection(nextIdx >= prevIdx ? 1 : -1)
    setActiveTab(next)
  }

  const syncRailPill = useCallback(() => {
    const btn = tabButtonRefs.current[activeTab]
    if (!btn) return
    setRailPill({
      left: btn.offsetLeft,
      top: btn.offsetTop,
      width: btn.offsetWidth,
      height: btn.offsetHeight,
      ready: true,
    })
  }, [activeTab])

  useEffect(() => {
    const raf = requestAnimationFrame(syncRailPill)
    const nav = navRef.current
    if (!nav || typeof ResizeObserver === 'undefined') {
      return () => cancelAnimationFrame(raf)
    }
    let roRaf = 0
    const ro = new ResizeObserver(() => {
      if (roRaf) cancelAnimationFrame(roRaf)
      roRaf = requestAnimationFrame(syncRailPill)
    })
    ro.observe(nav)
    return () => {
      cancelAnimationFrame(raf)
      if (roRaf) cancelAnimationFrame(roRaf)
      ro.disconnect()
    }
  }, [syncRailPill])
  const [notifications, setNotifications] = useState<SpatialNotificationItem[]>([
    {
      id: 'settings-sync',
      title: 'Workspace preferences active',
      detail: 'Theme and privacy controls sync automatically.',
      tone: 'success',
    },
  ])

  const pushThemeNotification = (modeLabel: string) => {
    setNotifications((prev) => [
      { id: `theme-${Date.now()}`, title: `${modeLabel} theme applied`, detail: 'Saved for future sessions.' },
      ...prev.filter((item) => !item.id.startsWith('theme-')),
    ])
  }

  const navItems: Array<{
    id: SettingsTab
    label: string
    description: string
    icon: typeof Settings2
  }> = [
    {
      id: 'general',
      label: 'General & Appearance',
      description: 'Profile, memory & theme',
      icon: Settings2,
    },
    {
      id: 'privacy',
      label: 'Privacy & Data',
      description: 'Collected data, profile & ads',
      icon: Database,
    },
    {
      id: 'connections',
      label: 'Connections & API',
      description: 'External providers & keys',
      icon: Plug,
    },
    {
      id: 'security',
      label: 'Security & Sessions',
      description: 'Passkeys & authentication',
      icon: KeyRound,
    },
    {
      id: 'account',
      label: 'Account',
      description: 'Billing, plan & deletion',
      icon: UserCog,
    },
  ]

  return (
    <div className="min-h-screen bg-[var(--ds-bg)] text-[var(--ds-text)]">
      {/* Sticky Header */}
      <header
        data-motion-id="MOTION-000408"
        data-motion-tier="S"
        className="sticky top-0 z-20 flex h-13 items-center justify-between gap-3 border-b border-[var(--ds-line)] bg-[var(--ds-bg)] px-4 sm:px-6"
      >
        <div className="flex items-center gap-3">
          <Link
            href="/workspace"
            className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-[var(--omni-text-muted)] transition-colors hover:bg-[var(--omni-surface-2)] hover:text-[var(--omni-text)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Overview</span>
          </Link>
          <span className="h-4 w-px bg-[var(--omni-border-strong)]" aria-hidden="true" />
          <h1 className="text-sm font-semibold tracking-tight text-[var(--omni-text)]">
            Account Settings
          </h1>
        </div>

        <Link href="/workspace/premium" className="omni-btn-secondary h-8 px-3 text-xs">
          <CreditCard className="h-3.5 w-3.5" />
          <span>Plans &amp; billing</span>
        </Link>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
        <div className="grid items-start gap-6 lg:grid-cols-[248px_minmax(0,1fr)] lg:gap-8">
          {/* Categorized Navigation */}
          <nav
            ref={navRef}
            aria-label="Settings categories"
            role="tablist"
            data-motion-id="MOTION-000407"
            data-motion-tier="S+"
            className="omni-ambient-panel relative flex flex-row gap-1.5 overflow-x-auto p-2 lg:sticky lg:top-20 lg:flex-col lg:p-2.5"
          >
            <div className="omni-top-hairline" aria-hidden="true" />
            {railPill.ready && (
              <span
                aria-hidden="true"
                style={{
                  transform: `translate3d(${railPill.left}px, ${railPill.top}px, 0)`,
                  width: `${railPill.width}px`,
                  height: `${railPill.height}px`,
                  transition: isStaticMotion
                    ? 'none'
                    : 'transform 280ms cubic-bezier(0.34, 1.38, 0.64, 1), width 240ms cubic-bezier(0.22, 1, 0.36, 1), height 240ms cubic-bezier(0.22, 1, 0.36, 1)',
                }}
                className="pointer-events-none absolute left-0 top-0 z-0 rounded-xl border border-[var(--omni-section-accent)]/30 bg-[var(--omni-section-accent-soft)] shadow-[var(--omni-shadow-xs)]"
              />
            )}
            {navItems.map((item) => {
              const Icon = item.icon
              const active = activeTab === item.id
              return (
                <button
                  key={item.id}
                  ref={(el) => {
                    tabButtonRefs.current[item.id] = el
                  }}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => handleSelectTab(item.id)}
                  className={`group relative z-10 flex shrink-0 cursor-pointer items-center gap-3 rounded-xl border border-transparent px-3 py-2.5 text-left transition-colors ${
                    active
                      ? 'text-[var(--omni-section-accent)]'
                      : 'text-[var(--omni-text-muted)] hover:bg-[var(--omni-surface-2)]/65 hover:text-[var(--omni-text)]'
                  }`}
                >
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                      active
                        ? 'border-[var(--omni-section-accent)]/30 bg-[var(--omni-surface)] text-[var(--omni-section-accent)]'
                        : 'border-[var(--omni-border)] bg-[var(--omni-surface)] text-[var(--omni-text-subtle)] group-hover:text-[var(--omni-text)]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                  <div className="min-w-0">
                    <span className="block truncate text-xs font-semibold">{item.label}</span>
                    <span className="hidden truncate text-[10px] text-[var(--omni-text-subtle)] lg:block">
                      {item.description}
                    </span>
                  </div>
                </button>
              )
            })}
          </nav>

          {/* Categorized Sub-View Content with Directional Closing -> Opening Precision Drawer Choreography */}
          <div
            ref={panelWrapRef}
            data-motion-id="MOTION-000197"
            className="min-w-0"
            role="tabpanel"
          >
            <CinematicSectionTransition
              activeKey={activeTab}
              direction={tabDirection}
              variant="precision-drawer"
              renderContent={(renderedTab) => (
                <div className="space-y-6">
                  {renderedTab === 'general' && (
              <div className="space-y-6">
                <div
                  style={isStaticMotion ? undefined : { animationDelay: '0ms' }}
                  className={`[&>section]:mt-0 ${isStaticMotion ? '' : 'omni-card-stagger'}`}
                >
                  {generalSection}
                </div>

                <section
                  style={isStaticMotion ? undefined : { animationDelay: '45ms' }}
                  className={`omni-tinted-card overflow-hidden ${isStaticMotion ? '' : 'omni-card-stagger'}`}
                >
                  <div className="border-b border-[var(--omni-border)] px-5 py-4 sm:px-6">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="text-base font-semibold tracking-tight text-[var(--omni-text)]">
                          Appearance
                        </h2>
                        <p className="mt-0.5 text-xs text-[var(--omni-text-muted)]">
                          Choose how OMNI AI looks across your workspaces.
                        </p>
                      </div>
                      <div
                        key={`sync-${theme}-${notifications[0]?.id ?? 'base'}`}
                        data-motion-id="MOTION-000198"
                        style={
                          isStaticMotion
                            ? undefined
                            : { animation: 'omniChipPop 240ms cubic-bezier(0.34, 1.56, 0.64, 1) both' }
                        }
                      >
                        <SuccessCheckmarkDraw visible label={isDark ? 'Dark synced' : 'Light synced'} />
                      </div>
                    </div>
                  </div>
                  <div className="grid gap-3 p-5 sm:grid-cols-2 sm:p-6">
                    <button
                      type="button"
                      aria-label="Light theme"
                      onClick={() => {
                        if (isDark) {
                          toggleTheme()
                          pushThemeNotification('Light')
                        }
                      }}
                      aria-pressed={!isDark}
                      className={`flex items-center gap-3 rounded-xl border p-4 text-left transition-all ${
                        !isDark
                          ? 'border-[var(--omni-section-accent)] bg-[var(--omni-section-accent-soft)]'
                          : 'border-[var(--omni-border)] bg-[var(--omni-surface-2)]/50 hover:border-[var(--omni-border-strong)]'
                      }`}
                    >
                      <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--omni-surface)] text-[var(--omni-text)] shadow-[var(--omni-shadow-xs)]">
                        <Sun className="h-4 w-4" />
                      </span>
                      <div>
                        <p className="text-xs font-semibold text-[var(--omni-text)]">Light theme</p>
                        <p className="mt-0.5 text-[11px] text-[var(--omni-text-muted)]">
                          Crisp neutral surfaces
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      aria-label="Dark theme"
                      onClick={() => {
                        if (!isDark) {
                          toggleTheme()
                          pushThemeNotification('Dark')
                        }
                      }}
                      aria-pressed={isDark}
                      className={`flex items-center gap-3 rounded-xl border p-4 text-left transition-all ${
                        isDark
                          ? 'border-[var(--omni-section-accent)] bg-[var(--omni-section-accent-soft)]'
                          : 'border-[var(--omni-border)] bg-[var(--omni-surface-2)]/50 hover:border-[var(--omni-border-strong)]'
                      }`}
                    >
                      <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#141416] text-zinc-100 ring-1 ring-white/10">
                        <Moon className="h-4 w-4" />
                      </span>
                      <div>
                        <p className="text-xs font-semibold text-[var(--omni-text)]">Dark theme</p>
                        <p className="mt-0.5 text-[11px] text-[var(--omni-text-muted)]">
                          Deep obsidian studio
                        </p>
                      </div>
                    </button>
                  </div>
                </section>

                <section
                  style={isStaticMotion ? undefined : { animationDelay: '90ms' }}
                  className={`omni-tinted-card overflow-visible ${isStaticMotion ? '' : 'omni-card-stagger'}`}
                >
                  <div className="border-b border-[var(--omni-border)] px-5 py-4 sm:px-6">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-base font-semibold tracking-tight text-[var(--omni-text)]">
                        Motion &amp; Visual Effects
                      </h2>
                      <div className="relative flex items-center gap-2">
                        <span className="rounded-md bg-[var(--omni-surface-2)] px-2 py-0.5 font-mono text-[11px] text-[var(--omni-text-muted)]">
                          Active: {effectiveQuality}
                        </span>
                        <button
                          type="button"
                          onClick={() => setMotionHelpOpen((prev) => !prev)}
                          aria-expanded={motionHelpOpen}
                          className="rounded-md border border-[var(--omni-border)] px-2 py-0.5 text-[11px] font-medium text-[var(--omni-text-muted)] hover:text-[var(--omni-text)]"
                        >
                          Details
                        </button>
                        <ContextualPopoverMorph
                          open={motionHelpOpen}
                          origin="top"
                          className="absolute right-0 top-8 z-30 w-64 rounded-xl border border-[var(--omni-border-strong)] bg-[var(--omni-surface)] p-3 text-xs shadow-lg"
                        >
                          <p className="font-medium text-[var(--omni-text)]">Adaptive GPU Choreography</p>
                          <p className="mt-1 text-[11px] leading-4 text-[var(--omni-text-muted)]">
                            Offscreen simulations suspend automatically. Auto mode respects OS reduced-motion; Full motion can be enabled for this site below.
                          </p>
                        </ContextualPopoverMorph>
                      </div>
                    </div>
                    <p className="mt-0.5 text-xs text-[var(--omni-text-muted)]">
                      Motion adapts to device constraints and respects OS{' '}
                      <code className="font-mono text-[11px]">prefers-reduced-motion</code> and device constraints.
                    </p>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--omni-border)] bg-[var(--omni-surface-2)]/60 px-3 py-2">
                      <span className="text-xs text-[var(--omni-text-muted)]">
                        {effectiveQuality === 'full' && !isPaused
                          ? capabilities.prefersReducedMotion
                            ? 'All animations are enabled at full quality (60 FPS) while OS Reduce Motion remains active.'
                            : 'All animations are enabled at full quality (60 FPS).'
                          : isPaused
                            ? 'Animations are currently paused. Click Enable all animations to resume.'
                            : capabilities.prefersReducedMotion
                              ? 'OS Reduce Motion is active. Auto mode keeps animations paused unless you enable all animations for this site.'
                              : 'Adaptive motion mode is active based on system preferences.'}
                      </span>
                      <button
                        type="button"
                        aria-pressed={preference === 'full' && !isPaused}
                        onClick={() => setPreference(preference === 'full' && !isPaused ? 'auto' : 'full')}
                        className="rounded-md border border-[var(--omni-border-strong)] px-3 py-1.5 text-xs font-medium text-[var(--omni-text)] hover:bg-[var(--omni-surface-3)]"
                      >
                        {preference === 'full' && !isPaused ? 'Use system motion setting' : 'Enable all animations'}
                      </button>
                    </div>
                  </div>
                  <div className="p-4 sm:px-6">
                    <SpatialNotificationStack
                      items={notifications}
                      onDismiss={(id) => setNotifications((prev) => prev.filter((item) => item.id !== id))}
                    />
                  </div>
                </section>
              </div>
            )}

            {renderedTab === 'privacy' && (
              <div className="space-y-6 [&>section]:mt-0">{privacySection}</div>
            )}

            {renderedTab === 'connections' && (
              <div className="space-y-6 [&>section]:mt-0">{connectionsSection}</div>
            )}

            {renderedTab === 'security' && (
              <div className="space-y-6">
                <div className="omni-tinted-card flex items-center gap-2.5 px-4 py-3 text-xs text-[var(--omni-text-muted)]">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-500" />
                  <span>
                    Passkeys and WebAuthn credentials are scoped to your account and verified server-side.
                  </span>
                </div>
                <div className="[&>section]:mt-0">{securitySection}</div>
              </div>
            )}

            {renderedTab === 'account' && (
              <div className="space-y-6">
                {billingSection}
                {dangerSection}
              </div>
            )}
                </div>
              )}
            />
          </div>
        </div>
      </main>
    </div>
  )
}
