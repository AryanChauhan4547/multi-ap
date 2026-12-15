'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import { useTheme } from '@/hooks/use-theme'
import { OmniBrand } from '@/components/omni-logo'
import { AppSidebar, type WorkspaceViewer } from '@/components/app-sidebar'
import { UniversalCommandPalette, openCommandPalette } from '@/components/UniversalCommandPalette'
import { WorkspaceChoreographyOrchestrator } from '@/components/motion/WorkspaceChoreographyOrchestrator'
import { MorphingMenuIcon } from '@/components/motion/controls/MorphingMenuIcon'
import { BreadcrumbSlideTransition } from '@/components/motion/controls/BreadcrumbSlideTransition'
import { UserTelemetryConsentGate } from '@/components/UserTelemetryConsentGate'
import { WorkspacePushBanner } from '@/components/WorkspacePushBanner'
import { Moon, Search, Sun } from 'lucide-react'

const SIDEBAR_STORAGE_KEY = 'omni:sidebar-collapsed'

function resolveSectionKey(pathname: string): string {
  if (pathname === '/workspace') return 'overview'
  if (pathname.startsWith('/workspace/chat')) return 'chat'
  if (pathname.startsWith('/workspace/compare')) return 'compare'
  if (
    pathname.startsWith('/workspace/ai-studio') ||
    pathname.startsWith('/workspace/prompt-studio') ||
    pathname.startsWith('/workspace/workflows')
  ) {
    return 'ai-studio'
  }
  if (pathname.startsWith('/workspace/research')) return 'research'
  if (pathname.startsWith('/workspace/online-search')) return 'online-search'
  if (pathname.startsWith('/workspace/media') || pathname.startsWith('/workspace/image')) return 'media'
  if (pathname.startsWith('/workspace/projects')) return 'projects'
  if (pathname.startsWith('/workspace/knowledge')) return 'knowledge'
  if (pathname.startsWith('/workspace/data-lab')) return 'data-lab'
  if (pathname.startsWith('/workspace/agents')) return 'agents'
  if (pathname.startsWith('/workspace/history')) return 'history'
  if (pathname.startsWith('/workspace/usage')) return 'usage'
  if (pathname.startsWith('/workspace/premium')) return 'premium'
  if (pathname.startsWith('/workspace/settings')) return 'settings'
  if (pathname.startsWith('/admin')) return 'admin'
  return 'overview'
}

export function StudioNavigation({
  children,
  viewer = null,
}: {
  children: ReactNode
  viewer?: WorkspaceViewer | null
}) {
  const pathname = usePathname()
  const { theme, toggleTheme } = useTheme()
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [prevPathname, setPrevPathname] = useState(pathname)
  const isDark = theme === 'dark'

  if (pathname !== prevPathname) {
    setPrevPathname(pathname)
    if (mobileOpen) setMobileOpen(false)
  }

  useEffect(() => {
    let active = true
    try {
      const saved = window.localStorage.getItem(SIDEBAR_STORAGE_KEY)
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
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next))
      } catch {
        // ignore storage unavailability
      }
      return next
    })
  }

  const isAdminOrOwner = Boolean(
    viewer?.canAccessAdmin ?? (viewer && (viewer.isOwner || viewer.role === 'ADMIN' || viewer.role === 'SUPER_ADMIN')),
  )

  const activeSection = resolveSectionKey(pathname)
  const isProtectedMediaRoute =
    pathname.startsWith('/workspace/video/search') || pathname.startsWith('/workspace/media')

  return (
    <div data-section={activeSection} className="omni-shell flex min-h-dvh flex-col md:flex-row">
      {/* Context-specific, non-blocking per-workspace transition orchestrator (MOTION-0101..0114) */}
      <WorkspaceChoreographyOrchestrator sectionKey={activeSection} pathname={pathname} />

      {/* Single global Cmd/Ctrl+K palette instance for all /workspace and /workspace/* routes */}
      <UniversalCommandPalette isAdminOrOwner={isAdminOrOwner} showTrigger={false} />

      {/* Mobile top bar (< md): clean neutral chrome with subtle Liquid Glass */}
      <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between border-b border-[var(--ds-line)] bg-[var(--ds-sidebar)]/88 px-3 backdrop-blur-md md:hidden">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open workspace navigation"
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-md text-[var(--ds-text-2)] transition-colors duration-150 hover:bg-[var(--ds-hover)] hover:text-[var(--ds-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ds-line-strong)]"
          >
            <MorphingMenuIcon open={mobileOpen} size={16} />
          </button>
          <button
            type="button"
            onClick={openCommandPalette}
            aria-label="Open Command Palette"
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-md text-[var(--ds-text-2)] transition-colors duration-150 hover:bg-[var(--ds-hover)] hover:text-[var(--ds-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ds-line-strong)]"
          >
            <Search className="h-4 w-4" strokeWidth={1.75} />
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-md text-[var(--ds-text-2)] transition-colors duration-150 hover:bg-[var(--ds-hover)] hover:text-[var(--ds-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ds-line-strong)]"
          >
            {isDark ? <Sun className="h-4 w-4" strokeWidth={1.75} /> : <Moon className="h-4 w-4" strokeWidth={1.75} />}
          </button>
        </div>
        <OmniBrand href="/workspace" />
      </header>

      <AppSidebar
        viewer={viewer}
        collapsed={collapsed}
        onToggle={handleToggleCollapsed}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      {/* Content */}
      <main
        className={`min-w-0 flex-1 ${
          isProtectedMediaRoute ? 'omni-workspace-canvas' : 'bg-[var(--ds-bg)] text-[var(--ds-text)]'
        }`}
      >
        {!isProtectedMediaRoute && <WorkspacePushBanner enabled={Boolean(viewer)} />}
        {!isProtectedMediaRoute && activeSection !== 'overview' && (
          <div className="border-b border-[var(--ds-line-subtle)] bg-[var(--ds-bg)]/80 px-4 py-2 sm:px-6">
            <BreadcrumbSlideTransition
              segments={[
                { label: 'Overview', href: '/workspace' },
                {
                  label: activeSection
                    .replace(/-/g, ' ')
                    .replace(/\b\w/g, (c) => c.toUpperCase())
                    .replace(/\bAi\b/g, 'AI'),
                },
              ]}
            />
          </div>
        )}
        {isProtectedMediaRoute ? (
          children
        ) : (
          <div key={activeSection} data-motion-id="MOTION-0147" className="omni-section-settle">
            {children}
          </div>
        )}
      </main>
      <UserTelemetryConsentGate enabled={Boolean(viewer)} />
    </div>
  )
}
