'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { signOut } from 'next-auth/react'
import { useTheme } from '@/hooks/use-theme'
import { OmniBrand, OmniLogoMark } from '@/components/omni-logo'
import { openCommandPalette } from '@/components/UniversalCommandPalette'
import { SidebarAccordionMotion } from '@/components/motion/controls/SidebarAccordionMotion'
import { usePresenceState } from '@/lib/motion/presence'
import {
  Activity,
  Archive,
  BarChart3,
  Bot,
  ChevronLeft,
  ChevronRight,
  Crown,
  Database,
  Film,
  FolderKanban,
  LayoutGrid,
  LogIn,
  LogOut,
  MessageSquare,
  Moon,
  Plus,
  Scale,
  Search,
  Settings,
  Shield,
  Sparkles,
  Sun,
  X,
} from 'lucide-react'
import { useMotion } from '@/providers/MotionProvider'

export type WorkspaceViewer = {
  name: string | null
  email: string | null
  role: 'USER' | 'ADMIN' | 'SUPER_ADMIN'
  isOwner: boolean
  canAccessAdmin?: boolean
}

type NavSection = 'Workspace' | 'Projects & Intelligence' | 'Activity' | 'Account' | 'Administration'

type SidebarNavItem = {
  label: string
  href: string
  icon: typeof LayoutGrid
  section: NavSection
  accentClass: string
  adminOnly?: boolean
}

// Temporarily hide standalone AI Studio nav during Chat Prompt Engineering consolidation evaluation.
// All /workspace/ai-studio code, workflows, orchestration, and user data remain preserved.
const SHOW_STANDALONE_AI_STUDIO_NAV = true

const SIDEBAR_ITEMS: readonly SidebarNavItem[] = [
  { label: 'Overview', href: '/workspace', icon: LayoutGrid, section: 'Workspace', accentClass: 'ds-accent-overview' },
  { label: 'Chat', href: '/workspace/chat', icon: MessageSquare, section: 'Workspace', accentClass: 'ds-accent-chat' },
  { label: 'Compare Models', href: '/workspace/compare', icon: Scale, section: 'Workspace', accentClass: 'ds-accent-compare' },
  { label: 'AI Studio', href: '/workspace/ai-studio', icon: Sparkles, section: 'Workspace', accentClass: 'ds-accent-workflows' },
  { label: 'Deep Research', href: '/workspace/research', icon: Search, section: 'Workspace', accentClass: 'ds-accent-research' },
  { label: 'Media Studio', href: '/workspace/media', icon: Film, section: 'Workspace', accentClass: 'ds-accent-media' },
  { label: 'Projects', href: '/workspace/projects', icon: FolderKanban, section: 'Projects & Intelligence', accentClass: 'ds-accent-projects' },
  { label: 'Knowledge Base', href: '/workspace/knowledge', icon: Database, section: 'Projects & Intelligence', accentClass: 'ds-accent-knowledge' },
  { label: 'Data Lab', href: '/workspace/data-lab', icon: BarChart3, section: 'Projects & Intelligence', accentClass: 'ds-accent-data-lab' },
  { label: 'Agents', href: '/workspace/agents', icon: Bot, section: 'Projects & Intelligence', accentClass: 'ds-accent-agents' },
  { label: 'History', href: '/workspace/history', icon: Archive, section: 'Activity', accentClass: 'ds-accent-history' },
  { label: 'Usage', href: '/workspace/usage', icon: Activity, section: 'Activity', accentClass: 'ds-accent-usage' },
  { label: 'Plans & Models', href: '/workspace/premium', icon: Crown, section: 'Account', accentClass: 'ds-accent-premium' },
  { label: 'Settings', href: '/workspace/settings', icon: Settings, section: 'Account', accentClass: 'ds-accent-settings' },
  { label: 'Admin Panel', href: '/admin', icon: Shield, section: 'Administration', accentClass: 'ds-accent-admin', adminOnly: true },
]

const SECTION_ORDER: readonly NavSection[] = ['Workspace', 'Projects & Intelligence', 'Activity', 'Account', 'Administration']

type SidebarProps = {
  collapsed: boolean
  onToggle: () => void
  mobileOpen?: boolean
  onCloseMobile?: () => void
  viewer?: WorkspaceViewer | null
}

export function AppSidebar({
  viewer = null,
  collapsed,
  onToggle,
  mobileOpen = false,
  onCloseMobile,
}: SidebarProps) {
  const pathname = usePathname()
  const { theme, toggleTheme } = useTheme()
  const { effectiveQuality } = useMotion()
  const motionStopped = effectiveQuality === 'static'
  const isDark = theme === 'dark'
  const closeBtnRef = useRef<HTMLButtonElement>(null)
  const navRef = useRef<HTMLElement>(null)
  const [railRect, setRailRect] = useState<{ top: number; height: number; visible: boolean }>({
    top: 0,
    height: 32,
    visible: false,
  })
  const mobilePresence = usePresenceState(mobileOpen, 240)
  const [openSections, setOpenSections] = useState<Record<NavSection, boolean>>({
    Workspace: true,
    'Projects & Intelligence': true,
    Activity: true,
    Account: true,
    Administration: true,
  })
  const toggleSection = (sec: NavSection) =>
    setOpenSections((prev) => ({ ...prev, [sec]: !prev[sec] }))

  const showAdmin = Boolean(
    viewer?.canAccessAdmin ?? (viewer && (viewer.isOwner || viewer.role === 'ADMIN' || viewer.role === 'SUPER_ADMIN')),
  )

  useEffect(() => {
    if (!mobileOpen) return
    closeBtnRef.current?.focus()
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseMobile?.()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [mobileOpen, onCloseMobile])

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      const nav = navRef.current
      if (!nav) return
      const activeEl = nav.querySelector<HTMLElement>('[data-active="true"]')
      if (!activeEl) {
        setRailRect((prev) => (prev.visible ? { ...prev, visible: false } : prev))
        return
      }
      const navBox = nav.getBoundingClientRect()
      const elBox = activeEl.getBoundingClientRect()
      const top = elBox.top - navBox.top + nav.scrollTop
      setRailRect({ top, height: Math.max(24, elBox.height), visible: true })
    })
    return () => window.cancelAnimationFrame(raf)
  }, [pathname, collapsed, openSections])

  const visibleItems = SIDEBAR_ITEMS.filter((item) => {
    if (!SHOW_STANDALONE_AI_STUDIO_NAV && item.href === '/workspace/ai-studio') return false
    if (item.adminOnly && !showAdmin) return false
    return true
  })

  const renderSidebarBody = (mode: 'desktop' | 'tablet-rail' | 'mobile') => {
    const isMobileDrawer = mode === 'mobile'
    const compact = mode === 'tablet-rail' || (mode === 'desktop' && collapsed)
    const closeIfMobile = isMobileDrawer ? onCloseMobile : undefined

    const glassActive = effectiveQuality !== 'static'
    return (
      <div
        data-effect="liquid-glass"
        data-quality={effectiveQuality}
        className={`flex h-full min-h-0 flex-col text-[var(--ds-text)] ${
          glassActive ? 'bg-[var(--ds-sidebar)]/88 backdrop-blur-md' : 'bg-[var(--ds-sidebar)]'
        }`}
      >
        {/* Header */}
        <div
          className={`flex h-14 shrink-0 items-center border-b border-[var(--ds-line)] px-3 ${
            compact ? 'justify-center' : 'justify-between'
          }`}
        >
          {!compact ? (
            <OmniBrand href="/workspace" />
          ) : (
            <Link
              href="/workspace"
              aria-label="OmniAI Studio Overview"
              title="OmniAI Studio Overview"
              className="flex h-9 w-9 items-center justify-center rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ds-line-strong)]"
            >
              <OmniLogoMark size="md" />
            </Link>
          )}

          {mode === 'desktop' && !compact && (
            <button
              type="button"
              onClick={onToggle}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-[var(--ds-text-3)] transition-colors duration-150 hover:bg-[var(--ds-hover)] hover:text-[var(--ds-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ds-line-strong)]"
            >
              <ChevronLeft className="h-4 w-4" strokeWidth={1.75} />
            </button>
          )}

          {isMobileDrawer && (
            <button
              ref={closeBtnRef}
              type="button"
              onClick={onCloseMobile}
              aria-label="Close workspace navigation"
              className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-md text-[var(--ds-text-2)] transition-colors duration-150 hover:bg-[var(--ds-hover)] hover:text-[var(--ds-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ds-line-strong)]"
            >
              <X className="h-4 w-4" strokeWidth={1.75} />
            </button>
          )}
        </div>

        {/* Primary Actions */}
        <div className={`shrink-0 space-y-1.5 border-b border-[var(--ds-line)] ${compact ? 'px-2 py-2.5' : 'px-3 py-2.5'}`}>
          <Link
            href="/workspace/chat"
            onClick={closeIfMobile}
            aria-label={compact ? 'New conversation' : undefined}
            title={compact ? 'New conversation' : undefined}
            className={`ds-btn-primary inline-flex w-full cursor-pointer items-center justify-center gap-2 font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ds-line-strong)] ${
              compact ? 'h-9 px-0' : 'h-9 px-3 text-[13px]'
            } ${isMobileDrawer ? 'min-h-[44px]' : ''}`}
          >
            <Plus className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden="true" />
            {!compact && <span>New conversation</span>}
          </Link>

          <button
            type="button"
            data-motion-id="MOTION-000444"
            data-motion-tier="S"
            onClick={() => {
              closeIfMobile?.()
              openCommandPalette()
            }}
            aria-label="Open Command Palette"
            title={compact ? 'Search / Command Palette (⌘K)' : undefined}
            className={`flex w-full cursor-pointer items-center rounded-md border border-[var(--ds-line)] bg-[var(--ds-panel-2)] text-xs text-[var(--ds-text-2)] transition-colors duration-150 hover:border-[var(--ds-line-strong)] hover:text-[var(--ds-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ds-line-strong)] ${
              compact ? 'h-9 justify-center px-0' : 'h-8 justify-between gap-2 px-2.5'
            } ${isMobileDrawer ? 'min-h-[44px]' : ''}`}
          >
            <span className="inline-flex items-center gap-2 truncate">
              <Search className="h-3.5 w-3.5 shrink-0 text-[var(--ds-text-3)]" strokeWidth={1.75} aria-hidden="true" />
              {!compact && <span className="truncate">Search…</span>}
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
              onClick={onToggle}
              aria-label="Expand sidebar"
              title="Expand sidebar"
              className="flex h-8 w-full cursor-pointer items-center justify-center rounded-md text-[var(--ds-text-3)] transition-colors duration-150 hover:bg-[var(--ds-hover)] hover:text-[var(--ds-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ds-line-strong)]"
            >
              <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
            </button>
          )}
        </div>

        {/* Independently Scrollable Navigation */}
        <nav
          ref={mode === 'desktop' ? navRef : undefined}
          aria-label="Workspace navigation"
          className={`omni-scrollbar-subtle relative min-h-0 flex-1 overflow-y-auto ${compact ? 'space-y-1.5 px-2 py-2' : 'space-y-3.5 px-2.5 py-2.5'}`}
        >
          {/* MOTION-0123: Elastic active route rail gliding across sidebar links */}
          {mode === 'desktop' && railRect.visible && (
            <div
              aria-hidden="true"
              data-motion-id="MOTION-0123"
              style={{
                transform: `translate3d(0, ${railRect.top}px, 0)`,
                height: `${railRect.height}px`,
                transition:
                  effectiveQuality === 'static'
                    ? 'none'
                    : 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1), height 200ms ease',
              }}
              className="pointer-events-none absolute left-1 top-0 z-10 w-[2.5px] rounded-full bg-[var(--ds-accent)] shadow-[0_0_8px_var(--ds-accent)]"
            />
          )}
          {SECTION_ORDER.map((section, groupIndex) => {
            const items = visibleItems.filter((item) => item.section === section)
            if (items.length === 0) return null
            return (
              <div key={section}>
                {groupIndex > 0 && compact && (
                  <div aria-hidden="true" className="mx-1.5 mb-1.5 h-px bg-[var(--ds-line)]" />
                )}
                {!compact ? (
                  <SidebarAccordionMotion
                    title={section}
                    open={openSections[section] ?? true}
                    onToggle={() => toggleSection(section)}
                  >
                    <div className="space-y-0.5 pt-0.5">
                      {items.map((item) => {
                        const Icon = item.icon
                        const active =
                          item.href === '/workspace'
                            ? pathname === '/workspace'
                            : pathname === item.href || pathname.startsWith(`${item.href}/`)
                        return (
                          <Link
                            key={item.href}
                            href={item.href}
                            onClick={closeIfMobile}
                            data-active={active ? 'true' : undefined}
                            aria-current={active ? 'page' : undefined}
                            className={`ds-nav-item ${item.accentClass} cursor-pointer text-[13px] ${
                              isMobileDrawer ? 'min-h-[44px] gap-2.5 px-2.5 py-2' : 'h-8 gap-2.5 px-2.5'
                            }`}
                          >
                            <Icon className="ds-nav-icon h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                            <span className="truncate">{item.label}</span>
                          </Link>
                        )
                      })}
                    </div>
                  </SidebarAccordionMotion>
                ) : (
                  <div className="space-y-0.5">
                    {items.map((item) => {
                      const Icon = item.icon
                      const active =
                        item.href === '/workspace'
                          ? pathname === '/workspace'
                          : pathname === item.href || pathname.startsWith(`${item.href}/`)
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          onClick={closeIfMobile}
                          data-active={active ? 'true' : undefined}
                          aria-current={active ? 'page' : undefined}
                          aria-label={item.label}
                          title={item.label}
                          className={`ds-nav-item ${item.accentClass} h-8 cursor-pointer justify-center px-0 text-[13px]`}
                        >
                          <Icon className="ds-nav-icon h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                        </Link>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })}
        </nav>

        {/* Refined Account Footer */}
        <div className={`shrink-0 border-t border-[var(--ds-line)] ${compact ? 'space-y-1 p-2' : 'space-y-1 p-2.5'}`}>
          <div className={`flex items-center ${compact ? 'flex-col gap-1' : 'gap-1'}`}>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              title={compact ? (isDark ? 'Light mode' : 'Dark mode') : undefined}
              className={`flex flex-1 cursor-pointer items-center rounded-md text-xs font-medium text-[var(--ds-text-2)] transition-colors duration-150 hover:bg-[var(--ds-hover)] hover:text-[var(--ds-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ds-line-strong)] ${
                compact ? 'h-8 w-full justify-center px-0' : isMobileDrawer ? 'min-h-[44px] gap-2.5 px-2.5' : 'h-8 gap-2.5 px-2'
              }`}
            >
              <span
                key={theme}
                data-motion-id="MOTION-0138"
                className="inline-flex shrink-0 items-center justify-center"
                style={{
                  animation:
                    effectiveQuality === 'static'
                      ? 'none'
                      : 'omniCelestialSwap 280ms cubic-bezier(0.34, 1.56, 0.64, 1) both',
                }}
              >
                {isDark ? (
                  <Sun className="h-4 w-4 shrink-0 text-[var(--ds-text-3)]" strokeWidth={1.75} aria-hidden="true" />
                ) : (
                  <Moon className="h-4 w-4 shrink-0 text-[var(--ds-text-3)]" strokeWidth={1.75} aria-hidden="true" />
                )}
              </span>
              {!compact && <span>{isDark ? 'Light mode' : 'Dark mode'}</span>}
            </button>
          </div>

          {viewer ? (
            <div
              className={`flex items-center rounded-md ${
                compact ? 'flex-col justify-center gap-1.5 py-1' : 'gap-2.5 px-2 py-1.5'
              }`}
            >
              <div
                title={compact ? viewer.name || viewer.email || 'Account' : undefined}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[var(--ds-line-strong)] bg-[var(--ds-panel-2)] text-[11px] font-semibold text-[var(--ds-text)]"
              >
                {(viewer.name || viewer.email || 'U').slice(0, 1).toUpperCase()}
              </div>
              {!compact && (
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium text-[var(--ds-text)]">
                    {viewer.name || viewer.email || 'Account'}
                  </p>
                  <p className="truncate text-[11px] text-[var(--ds-text-3)]">
                    {viewer.isOwner ? 'Owner' : viewer.role === 'ADMIN' ? 'Admin' : 'Member'}
                  </p>
                </div>
              )}
              <button
                type="button"
                aria-label="Sign out"
                title="Sign out"
                onClick={() => signOut({ callbackUrl: '/auth/signin' })}
                className={`inline-flex shrink-0 cursor-pointer items-center justify-center rounded-md text-[var(--ds-text-3)] transition-colors duration-150 hover:bg-[var(--ds-hover)] hover:text-[var(--ds-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ds-line-strong)] ${
                  isMobileDrawer ? 'h-10 w-10' : 'h-7 w-7'
                }`}
              >
                <LogOut className="h-3.5 w-3.5" strokeWidth={1.75} />
              </button>
            </div>
          ) : (
            <Link
              href="/auth/signin"
              onClick={closeIfMobile}
              title={compact ? 'Sign in' : undefined}
              className={`flex items-center rounded-md text-xs font-medium text-[var(--ds-text-2)] transition-colors duration-150 hover:bg-[var(--ds-hover)] hover:text-[var(--ds-text)] ${
                compact ? 'h-8 justify-center px-0' : 'h-8 gap-2 px-2'
              }`}
            >
              <LogIn className="h-4 w-4 shrink-0 text-[var(--ds-text-3)]" strokeWidth={1.75} aria-hidden="true" />
              {!compact && <span>Sign in</span>}
            </Link>
          )}
          {!compact && (
            <p className="truncate px-2 pt-1 text-[10px] font-medium tracking-wide text-[var(--ds-text-3)]">
              Developed by Aryan Chauhan
            </p>
          )}
        </div>
      </div>
    )
  }

  return (
    <>
      {/* Mobile slide-over drawer (< md) with true open/close presence choreography (MOTION-0122) */}
      {mobilePresence.rendered && (
        <div
          data-motion-id="MOTION-0122"
          data-state={mobilePresence.phase}
          className="fixed inset-0 z-50 md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Workspace navigation"
        >
          <div
            className={`fixed inset-0 bg-black/50 backdrop-blur-[2px] transition-opacity duration-200 ${
              mobilePresence.phase === 'entered' ? 'opacity-100' : 'opacity-0'
            }`}
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside
            style={{
              transform: mobilePresence.phase === 'entered' ? 'translate3d(0, 0, 0)' : 'translate3d(-100%, 0, 0)',
              transition:
                effectiveQuality === 'static'
                  ? 'none'
                  : 'transform 240ms cubic-bezier(0.16, 1, 0.3, 1)',
            }}
            className="fixed inset-y-0 left-0 z-50 flex h-dvh w-72 max-w-[85vw] flex-col border-r border-[var(--ds-line)] bg-[var(--ds-panel)] shadow-xl"
          >
            {renderSidebarBody('mobile')}
          </aside>
        </div>
      )}

      {/* Desktop & tablet adaptive sticky sidebar with collapse inertia (MOTION-0124) */}
      <aside
        id="workspace-sidebar"
        data-motion-id="MOTION-0124"
        className={`hidden md:sticky md:top-0 md:flex md:h-dvh md:shrink-0 md:flex-col md:border-r md:border-[var(--ds-line)] md:bg-[var(--ds-panel)] transition-[width] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          collapsed ? 'md:w-[64px]' : 'md:w-[256px]'
        }`}
      >
        {renderSidebarBody('desktop')}
      </aside>
    </>
  )
}
