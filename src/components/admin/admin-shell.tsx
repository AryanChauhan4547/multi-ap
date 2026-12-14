'use client'

import React, { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
  Activity,
  ArrowLeft,
  Bell,
  ChevronLeft,
  ChevronRight,
  Coins,
  Cpu,
  CreditCard,
  Database,
  FileSearch,
  Flag,
  HeartPulse,
  Image as ImageIcon,
  Layers,
  LayoutDashboard,
  LifeBuoy,
  Menu,
  Moon,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  Sparkles,
  Sun,
  TrendingUp,
  UserCog,
  Users,
  X,
} from 'lucide-react'
import type { AdminPermission } from '@/lib/admin-permissions'
import { useTheme } from '@/hooks/use-theme'
import { SidebarAccordionMotion } from '@/components/motion/controls/SidebarAccordionMotion'
import { useMotion } from '@/providers/MotionProvider'
import { usePresenceState } from '@/lib/motion/presence'

const ADMIN_SIDEBAR_STORAGE_KEY = 'omni:admin-sidebar-collapsed'

type AdminSectionName =
  | 'Overview'
  | 'Users & Access'
  | 'Billing & Plans'
  | 'Platform & AI'
  | 'Security & Configuration'

type AdminNavItem = {
  label: string
  href: string
  section: AdminSectionName
  accentClass: string
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>
  permission?: AdminPermission
  anyPermissions?: AdminPermission[]
  ownerOnly?: boolean
  keywords?: string
}

const NAV_ITEMS: AdminNavItem[] = [
  // Overview
  {
    label: 'Overview',
    href: '/admin',
    section: 'Overview',
    accentClass: 'ds-accent-admin-overview',
    icon: LayoutDashboard,
    keywords: 'dashboard kpi metrics home',
  },
  {
    label: 'Analytics',
    href: '/admin/analytics',
    section: 'Overview',
    accentClass: 'ds-accent-admin-usage',
    icon: TrendingUp,
    permission: 'analytics.read',
    keywords: 'charts trends models tokens',
  },
  {
    label: 'Usage',
    href: '/admin/usage',
    section: 'Overview',
    accentClass: 'ds-accent-admin-usage',
    icon: Coins,
    permission: 'analytics.read',
    keywords: 'quota reservations credits tokens adjustments',
  },
  {
    label: 'System Health',
    href: '/admin/health',
    section: 'Overview',
    accentClass: 'ds-accent-admin-overview',
    icon: HeartPulse,
    permission: 'analytics.read',
    keywords: 'database diagnostics uptime',
  },

  // Users & Access
  {
    label: 'Users',
    href: '/admin/users',
    section: 'Users & Access',
    accentClass: 'ds-accent-admin-users',
    icon: Users,
    permission: 'users.read',
    keywords: 'accounts roles suspend verify',
  },
  {
    label: 'User Data & Ads',
    href: '/admin/user-data',
    section: 'Users & Access',
    accentClass: 'ds-accent-admin-users',
    icon: Database,
    permission: 'users.read',
    keywords: 'telemetry tracking personal data ads push consent profile devices',
  },
  {
    label: 'Guests',
    href: '/admin/guests',
    section: 'Users & Access',
    accentClass: 'ds-accent-admin-users',
    icon: Activity,
    permission: 'guests.read',
    keywords: 'anonymous limits sessions',
  },
  {
    label: 'RBAC & Permissions',
    href: '/admin/rbac',
    section: 'Users & Access',
    accentClass: 'ds-accent-admin-users',
    icon: Shield,
    ownerOnly: true,
    keywords: 'permissions delegated admin roles security',
  },
  {
    label: 'Support',
    href: '/admin/support',
    section: 'Users & Access',
    accentClass: 'ds-accent-admin-users',
    icon: LifeBuoy,
    permission: 'support.read',
    keywords: 'tickets help messages desk',
  },

  // Billing & Plans
  {
    label: 'Plans',
    href: '/admin/plans',
    section: 'Billing & Plans',
    accentClass: 'ds-accent-admin-billing',
    icon: Sparkles,
    permission: 'plans.read',
    keywords: 'pricing tiers discounts promo coupons',
  },
  {
    label: 'Subscriptions',
    href: '/admin/subscriptions',
    section: 'Billing & Plans',
    accentClass: 'ds-accent-admin-billing',
    icon: UserCog,
    permission: 'billing.read',
    keywords: 'trials active canceled',
  },
  {
    label: 'Billing',
    href: '/admin/billing',
    section: 'Billing & Plans',
    accentClass: 'ds-accent-admin-billing',
    icon: CreditCard,
    permission: 'billing.read',
    keywords: 'stripe razorpay webhooks revenue gateways',
  },

  // Platform & AI
  {
    label: 'Models',
    href: '/admin/models',
    section: 'Platform & AI',
    accentClass: 'ds-accent-admin-ai',
    icon: Layers,
    permission: 'providers.read',
    keywords: 'llm models pricing verification catalog',
  },
  {
    label: 'Providers',
    href: '/admin/providers',
    section: 'Platform & AI',
    accentClass: 'ds-accent-admin-ai',
    icon: Cpu,
    permission: 'providers.read',
    keywords: 'openai anthropic gemini ollama credentials',
  },
  {
    label: 'Image Sources',
    href: '/admin/image-sources',
    section: 'Platform & AI',
    accentClass: 'ds-accent-admin-ai',
    icon: ImageIcon,
    anyPermissions: ['providers.read', 'analytics.read'],
    keywords: 'image engine monitoring search gallery sources',
  },
  {
    label: 'Feature Flags',
    href: '/admin/feature-flags',
    section: 'Platform & AI',
    accentClass: 'ds-accent-admin-ai',
    icon: Flag,
    permission: 'feature_flags.write',
    keywords: 'rollout toggles',
  },
  {
    label: 'Notifications',
    href: '/admin/notifications',
    section: 'Platform & AI',
    accentClass: 'ds-accent-admin-ai',
    icon: Bell,
    permission: 'notifications.write',
    keywords: 'announcements alerts broadcast',
  },

  {
    label: 'Hybrid AI & Workers',
    href: '/admin/workers',
    section: 'Platform & AI',
    accentClass: 'ds-accent-admin-ai',
    icon: Cpu,
    permission: 'analytics.read',
    keywords: 'workers queue gpu ollama',
  },

  // Security & Configuration
  {
    label: 'Audit Logs',
    href: '/admin/audit',
    section: 'Security & Configuration',
    accentClass: 'ds-accent-admin-security',
    icon: FileSearch,
    permission: 'audit.read',
    keywords: 'security compliance trail logs',
  },
  {
    label: 'Settings',
    href: '/admin/settings',
    section: 'Security & Configuration',
    accentClass: 'ds-accent-admin-security',
    icon: Settings,
    ownerOnly: true,
    keywords: 'platform config maintenance',
  },
]

export type AdminShellViewer = {
  id: string
  name: string | null
  email: string | null
  role: 'USER' | 'ADMIN' | 'SUPER_ADMIN'
  isOwner: boolean
  permissions: AdminPermission[]
}

export function AdminShell({
  viewer,
  children,
}: {
  viewer: AdminShellViewer
  children: React.ReactNode
}) {
  const pathname = usePathname()
  const router = useRouter()
  const { theme, toggleTheme } = useTheme()
  const { effectiveQuality } = useMotion()
  const isStaticMotion = effectiveQuality === 'static'
  const [collapsed, setCollapsed] = useState(false)
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({})
  const [mobileOpen, setMobileOpen] = useState(false)
  const mobileDrawer = usePresenceState(mobileOpen, 220)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [paletteQuery, setPaletteQuery] = useState('')
  const searchInputRef = useRef<HTMLInputElement>(null)
  const closeDrawerRef = useRef<HTMLButtonElement>(null)
  const desktopNavRef = useRef<HTMLElement>(null)
  const desktopRailRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    let active = true
    try {
      const saved = window.localStorage.getItem(ADMIN_SIDEBAR_STORAGE_KEY)
      if (saved === 'true') {
        void Promise.resolve().then(() => {
          if (active) setCollapsed(true)
        })
      }
    } catch {
      // ignore storage unavailability
    }
    return () => {
      active = false
    }
  }, [])

  function handleToggleCollapsed() {
    setCollapsed((prev) => {
      const next = !prev
      try {
        window.localStorage.setItem(ADMIN_SIDEBAR_STORAGE_KEY, String(next))
      } catch {
        // ignore storage unavailability
      }
      return next
    })
  }

  const permissionSet = useMemo(() => new Set(viewer.permissions), [viewer.permissions])

  const visibleItems = useMemo(() => {
    return NAV_ITEMS.filter((item) => {
      if (item.ownerOnly && !viewer.isOwner) return false
      if (item.permission && !viewer.isOwner && !permissionSet.has(item.permission)) return false
      if (
        item.anyPermissions &&
        !viewer.isOwner &&
        !item.anyPermissions.some((p) => permissionSet.has(p))
      ) {
        return false
      }
      return true
    })
  }, [viewer.isOwner, permissionSet])

  const groupedNav = useMemo(() => {
    const sections = new Map<AdminSectionName, AdminNavItem[]>()
    for (const item of visibleItems) {
      const existing = sections.get(item.section) ?? []
      existing.push(item)
      sections.set(item.section, existing)
    }
    return [...sections.entries()]
  }, [visibleItems])

  const currentItem = useMemo(() => {
    if (pathname === '/admin') return visibleItems.find((i) => i.href === '/admin')
    return visibleItems.find((i) => i.href !== '/admin' && pathname.startsWith(i.href))
  }, [pathname, visibleItems])

  const filteredPalette = useMemo(() => {
    const q = paletteQuery.trim().toLowerCase()
    if (!q) return visibleItems
    return visibleItems.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.section.toLowerCase().includes(q) ||
        (item.keywords?.toLowerCase().includes(q) ?? false),
    )
  }, [paletteQuery, visibleItems])

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setPaletteOpen((prev) => {
          if (prev) setPaletteQuery('')
          return !prev
        })
      } else if (event.key === 'Escape') {
        setPaletteOpen(false)
        setPaletteQuery('')
        setMobileOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  useEffect(() => {
    if (paletteOpen) {
      setTimeout(() => searchInputRef.current?.focus(), 20)
    }
  }, [paletteOpen])

  useEffect(() => {
    if (mobileOpen) {
      closeDrawerRef.current?.focus()
    }
  }, [mobileOpen])

  useEffect(() => {
    const updateRail = () => {
      const nav = desktopNavRef.current
      const rail = desktopRailRef.current
      if (!nav || !rail) return
      const activeEl = nav.querySelector<HTMLElement>('[data-active="true"]')
      if (!activeEl) {
        rail.style.opacity = '0'
        return
      }
      const navRect = nav.getBoundingClientRect()
      const itemRect = activeEl.getBoundingClientRect()
      const top = itemRect.top - navRect.top + nav.scrollTop + 4
      const height = Math.max(16, itemRect.height - 8)
      rail.style.transform = `translate3d(0, ${top}px, 0)`
      rail.style.height = `${height}px`
      rail.style.opacity = '1'
    }
    const raf = window.requestAnimationFrame(updateRail)
    window.addEventListener('resize', updateRail, { passive: true })
    return () => {
      window.cancelAnimationFrame(raf)
      window.removeEventListener('resize', updateRail)
    }
  }, [pathname, collapsed, collapsedSections])

  const isDark = theme === 'dark'

  const renderSidebarBody = (mode: 'desktop' | 'tablet-rail' | 'mobile') => {
    const isMobile = mode === 'mobile'
    const compact = mode === 'tablet-rail' || (mode === 'desktop' && collapsed)

    return (
      <div className="flex h-full min-h-0 flex-col bg-[var(--ds-sidebar)] text-[var(--ds-text)]">
        {/* Header */}
        <div
          className={`flex h-14 shrink-0 items-center border-b border-[var(--ds-line)] px-3 ${
            compact ? 'justify-center' : 'justify-between'
          }`}
        >
          {!compact ? (
            <Link href="/admin" className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[var(--ds-line-strong)] bg-[var(--ds-panel-2)] text-[var(--ds-text)]">
                <ShieldCheck className="h-4 w-4" strokeWidth={1.75} />
              </span>
              <div className="min-w-0">
                <span className="block truncate text-[13px] font-semibold tracking-tight text-[var(--ds-text)]">
                  OmniAI Admin
                </span>
                <span className="block truncate text-[11px] text-[var(--ds-text-3)]">
                  {viewer.isOwner ? 'Owner access' : 'Delegated access'}
                </span>
              </div>
            </Link>
          ) : (
            <Link
              href="/admin"
              aria-label="OmniAI Admin Overview"
              title="OmniAI Admin"
              className="flex h-8 w-8 items-center justify-center rounded-md border border-[var(--ds-line-strong)] bg-[var(--ds-panel-2)] text-[var(--ds-text)]"
            >
              <ShieldCheck className="h-4 w-4" strokeWidth={1.75} />
            </Link>
          )}

          {mode === 'desktop' && !compact && (
            <button
              type="button"
              onClick={handleToggleCollapsed}
              aria-label="Collapse admin sidebar"
              title="Collapse admin sidebar"
              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-[var(--ds-text-3)] transition-colors duration-150 hover:bg-[var(--ds-hover)] hover:text-[var(--ds-text)]"
            >
              <ChevronLeft className="h-4 w-4" strokeWidth={1.75} />
            </button>
          )}

          {isMobile && (
            <button
              ref={closeDrawerRef}
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation"
              className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-md text-[var(--ds-text-2)] transition-colors duration-150 hover:bg-[var(--ds-hover)] hover:text-[var(--ds-text)]"
            >
              <X className="h-4 w-4" strokeWidth={1.75} />
            </button>
          )}
        </div>

        {/* Quick Jump Trigger */}
        <div className={`shrink-0 space-y-1.5 border-b border-[var(--ds-line)] ${compact ? 'px-2 py-2.5' : 'px-3 py-2.5'}`}>
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false)
              setPaletteOpen(true)
            }}
            aria-label="Quick jump"
            title={compact ? 'Quick jump (⌘K)' : undefined}
            className={`flex w-full cursor-pointer items-center rounded-md border border-[var(--ds-line)] bg-[var(--ds-panel-2)] text-xs text-[var(--ds-text-2)] transition-colors duration-150 hover:border-[var(--ds-line-strong)] hover:text-[var(--ds-text)] ${
              compact ? 'h-9 justify-center px-0' : 'h-8 justify-between gap-2 px-2.5'
            } ${isMobile ? 'min-h-[44px]' : ''}`}
          >
            <span className="inline-flex items-center gap-2 truncate">
              <Search className="h-3.5 w-3.5 shrink-0 text-[var(--ds-text-3)]" strokeWidth={1.75} />
              {!compact && <span className="truncate">Quick jump…</span>}
            </span>
            {!compact && (
              <kbd className="omni-kbd shrink-0 rounded border border-[var(--ds-line-strong)] bg-[var(--ds-panel)] px-1.5 py-0.5 text-[10px] text-[var(--ds-text-3)]">
                ⌘K
              </kbd>
            )}
          </button>

          {mode === 'desktop' && compact && (
            <button
              type="button"
              onClick={handleToggleCollapsed}
              aria-label="Expand admin sidebar"
              title="Expand admin sidebar"
              className="flex h-8 w-full cursor-pointer items-center justify-center rounded-md text-[var(--ds-text-3)] transition-colors duration-150 hover:bg-[var(--ds-hover)] hover:text-[var(--ds-text)]"
            >
              <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
            </button>
          )}
        </div>

        {/* Independently Scrollable Navigation Groups */}
        <nav
          ref={mode === 'desktop' ? desktopNavRef : undefined}
          data-motion-id={mode === 'desktop' ? 'MOTION-000200' : undefined}
          aria-label="Admin navigation"
          className={`omni-scrollbar-subtle relative min-h-0 flex-1 overflow-y-auto ${
            compact ? 'space-y-2.5 px-2 py-2.5' : 'space-y-4 px-2.5 py-3'
          }`}
        >
          {mode === 'desktop' && (
            <span
              ref={desktopRailRef}
              aria-hidden="true"
              style={{ opacity: 0, height: 0 }}
              className={`pointer-events-none absolute left-0.5 top-0 z-10 w-[3px] rounded-full bg-[var(--ds-accent)] ${
                isStaticMotion
                  ? ''
                  : 'transition-[transform,height,opacity] duration-300 ease-[cubic-bezier(0.34,1.4,0.64,1)]'
              }`}
            />
          )}
          {groupedNav.map(([section, items], groupIdx) => (
            <div key={section}>
              {groupIdx > 0 && compact && (
                <div aria-hidden="true" className="mx-1.5 mb-2.5 h-px bg-[var(--ds-line)]" />
              )}
              {compact ? (
                <div className="space-y-0.5">
                  {items.map((item) => {
                    const Icon = item.icon
                    const active =
                      item.href === '/admin'
                        ? pathname === '/admin'
                        : pathname === item.href || pathname.startsWith(`${item.href}/`)
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setMobileOpen(false)}
                        data-active={active ? 'true' : undefined}
                        title={item.label}
                        aria-label={item.label}
                        aria-current={active ? 'page' : undefined}
                        className={`ds-nav-item ${item.accentClass} h-9 cursor-pointer justify-center px-0 text-[13px]`}
                      >
                        <Icon className="ds-nav-icon h-4 w-4 shrink-0" strokeWidth={1.75} />
                      </Link>
                    )
                  })}
                </div>
              ) : (
                <SidebarAccordionMotion
                  title={section}
                  open={!collapsedSections[section]}
                  onToggle={() =>
                    setCollapsedSections((prev) => ({
                      ...prev,
                      [section]: !prev[section],
                    }))
                  }
                  className="space-y-0.5"
                >
                  {items.map((item) => {
                    const Icon = item.icon
                    const active =
                      item.href === '/admin'
                        ? pathname === '/admin'
                        : pathname === item.href || pathname.startsWith(`${item.href}/`)
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setMobileOpen(false)}
                        data-active={active ? 'true' : undefined}
                        aria-current={active ? 'page' : undefined}
                        className={`ds-nav-item ${item.accentClass} cursor-pointer text-[13px] ${
                          isMobile
                            ? 'min-h-[44px] gap-2.5 px-2.5 py-2'
                            : 'h-8 gap-2.5 px-2.5'
                        }`}
                      >
                        <Icon className="ds-nav-icon h-4 w-4 shrink-0" strokeWidth={1.75} />
                        <span className="truncate">{item.label}</span>
                      </Link>
                    )
                  })}
                </SidebarAccordionMotion>
              )}
            </div>
          ))}
        </nav>

        {/* Refined Footer */}
        <div
          data-motion-id="MOTION-000450"
          data-motion-tier="S"
          className={`shrink-0 border-t border-[var(--ds-line)] ${compact ? 'space-y-1.5 p-2' : 'space-y-1.5 p-2.5'}`}
        >
          <Link
            href="/workspace"
            title="Back to Workspace"
            className={`flex items-center rounded-md border border-[var(--ds-line-strong)] bg-[var(--ds-panel-2)] text-xs font-medium text-[var(--ds-text)] transition-colors duration-150 hover:bg-[var(--ds-hover)] ${
              compact ? 'h-8 justify-center px-0' : isMobile ? 'min-h-[44px] gap-2 px-2.5' : 'h-8 gap-2 px-2.5'
            }`}
          >
            <ArrowLeft className="h-3.5 w-3.5 shrink-0 text-[var(--ds-text-2)]" strokeWidth={1.75} />
            {!compact && <span>Back to Workspace</span>}
          </Link>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            title={compact ? (isDark ? 'Light mode' : 'Dark mode') : undefined}
            className={`flex w-full cursor-pointer items-center rounded-md text-xs font-medium text-[var(--ds-text-2)] transition-colors duration-150 hover:bg-[var(--ds-hover)] hover:text-[var(--ds-text)] ${
              compact ? 'h-8 justify-center px-0' : isMobile ? 'min-h-[44px] gap-2.5 px-2.5' : 'h-8 gap-2.5 px-2'
            }`}
          >
            {isDark ? (
              <Sun className="h-4 w-4 shrink-0 text-[var(--ds-text-3)]" strokeWidth={1.75} />
            ) : (
              <Moon className="h-4 w-4 shrink-0 text-[var(--ds-text-3)]" strokeWidth={1.75} />
            )}
            {!compact && <span>{isDark ? 'Light mode' : 'Dark mode'}</span>}
          </button>

          {!compact && (
            <div className="flex items-center gap-2.5 px-2 py-1">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[var(--ds-line-strong)] bg-[var(--ds-panel-2)] text-[11px] font-semibold text-[var(--ds-text)]">
                {(viewer.name || viewer.email || 'A').slice(0, 1).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium text-[var(--ds-text)]">
                  {viewer.name || viewer.email}
                </p>
                <p className="truncate text-[11px] text-[var(--ds-text-3)]">
                  {viewer.isOwner ? 'Owner · Full access' : `${viewer.permissions.length} permissions`}
                </p>
              </div>
            </div>
          )}
          {!compact && (
            <p className="truncate px-2 pt-0.5 text-[10px] font-medium tracking-wide text-[var(--ds-text-3)]">
              Developed by Aryan Chauhan
            </p>
          )}
        </div>
      </div>
    )
  }

  return (
    <div
      data-section="admin"
      className="flex min-h-dvh flex-col bg-[var(--ds-bg)] text-[var(--ds-text)] md:flex-row"
    >
      {/* Mobile drawer (< md) */}
      {mobileDrawer.rendered && (
        <div
          data-motion-id="MOTION-000199"
          className="fixed inset-0 z-50 md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Admin navigation"
        >
          <div
            className={`fixed inset-0 bg-black/50 ${
              isStaticMotion ? '' : 'transition-opacity duration-200 ease-out'
            } ${mobileDrawer.phase === 'entered' ? 'opacity-100' : 'opacity-0'}`}
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside
            className={`fixed inset-y-0 left-0 z-50 flex h-dvh w-72 max-w-[85vw] flex-col border-r border-[var(--ds-line)] bg-[var(--ds-panel)] shadow-xl ${
              isStaticMotion ? '' : 'transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]'
            } ${mobileDrawer.phase === 'entered' ? 'translate-x-0' : '-translate-x-full'}`}
          >
            {renderSidebarBody('mobile')}
          </aside>
        </div>
      )}

      {/* Desktop & tablet adaptive sticky sidebar (single DOM tree, no duplicate links) */}
      <aside
        id="admin-sidebar"
        className={`hidden md:sticky md:top-0 md:flex md:h-dvh md:shrink-0 md:flex-col md:border-r md:border-[var(--ds-line)] md:bg-[var(--ds-panel)] transition-[width] duration-200 ease-out ${
          collapsed ? 'md:w-[64px]' : 'md:w-[256px]'
        }`}
      >
        {renderSidebarBody('desktop')}
      </aside>

      {/* Main content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Compact Top Bar */}
        <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between border-b border-[var(--ds-line)] bg-[var(--ds-panel)] px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open admin navigation"
              className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-md border border-[var(--ds-line-strong)] bg-[var(--ds-panel)] text-[var(--ds-text)] hover:bg-[var(--ds-hover)] md:hidden"
            >
              <Menu className="h-4 w-4" strokeWidth={1.75} />
            </button>

            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-xs text-[var(--ds-text-3)]">
              <Link href="/admin" className="hidden transition-colors hover:text-[var(--ds-text)] sm:inline">
                Admin
              </Link>
              {currentItem && currentItem.href !== '/admin' ? (
                <>
                  <span className="hidden sm:inline">/</span>
                  <span className="hidden text-[var(--ds-text-2)] sm:inline">{currentItem.section}</span>
                  <span className="hidden sm:inline">/</span>
                  <span className="truncate font-medium text-[var(--ds-text)]">{currentItem.label}</span>
                </>
              ) : (
                <>
                  <span className="hidden sm:inline">/</span>
                  <span className="truncate font-medium text-[var(--ds-text)]">Overview</span>
                </>
              )}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="flex h-8 cursor-pointer items-center gap-2 rounded-md border border-[var(--ds-line-strong)] bg-[var(--ds-panel-2)] px-2.5 text-xs text-[var(--ds-text-2)] transition-colors duration-150 hover:text-[var(--ds-text)]"
            >
              <Search className="h-3.5 w-3.5 text-[var(--ds-text-3)]" strokeWidth={1.75} />
              <span className="hidden sm:inline">Quick jump</span>
              <kbd className="omni-kbd hidden rounded border border-[var(--ds-line)] bg-[var(--ds-panel)] px-1 text-[10px] text-[var(--ds-text-3)] sm:inline">
                ⌘K
              </kbd>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-[var(--ds-line)] bg-[var(--ds-panel)] text-[var(--ds-text-2)] transition-colors duration-150 hover:bg-[var(--ds-hover)] hover:text-[var(--ds-text)]"
            >
              {isDark ? <Sun className="h-4 w-4" strokeWidth={1.75} /> : <Moon className="h-4 w-4" strokeWidth={1.75} />}
            </button>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 sm:py-7 lg:px-8">
          <div className="mx-auto max-w-[1360px] space-y-6">{children}</div>
        </main>
      </div>

      {/* Quick Jump Command Palette */}
      {paletteOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 p-4 pt-20"
          role="dialog"
          aria-modal="true"
          aria-label="Admin quick jump"
          onClick={() => setPaletteOpen(false)}
        >
          <div
            className="w-full max-w-lg overflow-hidden rounded-lg border border-[var(--ds-line-strong)] bg-[var(--ds-panel)] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 border-b border-[var(--ds-line)] px-4 py-3">
              <Search className="h-4 w-4 text-[var(--ds-text-3)]" strokeWidth={1.75} />
              <input
                ref={searchInputRef}
                value={paletteQuery}
                onChange={(e) => setPaletteQuery(e.target.value)}
                placeholder="Jump to admin section (users, models, billing, audit)…"
                className="w-full bg-transparent text-sm text-[var(--ds-text)] placeholder:text-[var(--ds-text-3)] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setPaletteOpen(false)}
                className="omni-kbd cursor-pointer rounded border border-[var(--ds-line-strong)] bg-[var(--ds-panel-2)] px-1.5 py-0.5 text-[10px] text-[var(--ds-text-2)]"
              >
                ESC
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto p-1.5">
              {filteredPalette.length === 0 ? (
                <p className="py-6 text-center text-xs text-[var(--ds-text-3)]">
                  No matching admin sections.
                </p>
              ) : (
                filteredPalette.map((item) => {
                  const Icon = item.icon
                  return (
                    <button
                      key={item.href}
                      type="button"
                      onClick={() => {
                        setPaletteOpen(false)
                        router.push(item.href)
                      }}
                      className={`ds-nav-item ${item.accentClass} flex w-full cursor-pointer items-center justify-between px-3 py-2 text-left text-[13px]`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className="ds-nav-icon h-4 w-4" strokeWidth={1.75} />
                        <span className="font-medium text-[var(--ds-text)]">{item.label}</span>
                      </span>
                      <span className="text-xs text-[var(--ds-text-3)]">{item.section}</span>
                    </button>
                  )
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
