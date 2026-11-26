'use client'

import Link from 'next/link'
import { useRouter, usePathname } from 'next/navigation'
import { signOut } from 'next-auth/react'
import {
  HomeIcon,
  FilmIcon,
  PlusIcon,
  ScaleIcon,
  CodeBracketSquareIcon,
  FolderIcon,
  CircleStackIcon,
  SparklesIcon,
  ArchiveBoxIcon,
  XMarkIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ArrowRightOnRectangleIcon,
  MagnifyingGlassIcon,
  Cog6ToothIcon,
  CpuChipIcon,
} from '@heroicons/react/24/outline'
import { Button } from './ui/button'

const navigation = [
  { label: 'Overview', href: '/workspace', icon: HomeIcon, section: 'Workspace' },
  { label: 'Compare models', href: '/workspace/compare', icon: ScaleIcon, section: 'Workspace' },
  { label: 'Media Studio', href: '/workspace/media', icon: FilmIcon, section: 'Workspace' },
  { label: 'Deep Research', href: '/workspace/research', icon: MagnifyingGlassIcon, section: 'Workspace' },
  { label: 'Coding workspace', href: '/workspace/coding', icon: CodeBracketSquareIcon, section: 'Workspace' },
  { label: 'Projects', href: '/workspace/projects', icon: FolderIcon, section: 'Organize', description: 'Group chats by project' },
  { label: 'Knowledge base', href: '/workspace/knowledge', icon: CircleStackIcon, section: 'Organize', description: 'Manage reference material' },
  { label: 'Agents', href: '/workspace/agents', icon: SparklesIcon, section: 'Organize', description: 'Open reusable assistants' },
  { label: 'Usage', href: '/workspace/usage', icon:   CpuChipIcon, section: 'Workspace' },
  { label: 'History', href: '/workspace#recent-conversations', icon: ArchiveBoxIcon, section: 'Organize', description: 'Manage recent conversations' },
]

type SidebarProps = {
  collapsed: boolean
  onToggle: () => void
  viewer: {
    name: string | null
    email: string | null
    role: 'USER' | 'ADMIN' | 'SUPER_ADMIN'
    isOwner: boolean
    canCompare: boolean
  }
}

export function AppSidebar({ viewer, collapsed, onToggle }: SidebarProps) {
  const router = useRouter()
  const pathname = usePathname()

  const visibleNavigation = navigation.filter(
    (item) => item.label !== 'Compare models' || viewer.canCompare
  )

  const grouped = visibleNavigation.reduce<Record<string, typeof navigation>>((groups, item) => {
    groups[item.section] = [...(groups[item.section] ?? []), item]
    return groups
  }, {})

  const sidebarClasses = `
    fixed inset-y-0 left-0 z-40 flex flex-col border-r border-border bg-sidebar transition-all duration-300
    invisible -translate-x-full peer-checked:visible peer-checked:translate-x-0 lg:visible lg:translate-x-0
    ${collapsed ? 'w-[72px]' : 'w-[264px]'}
  `

  return (
    <>
      {/* Mobile Overlay */}
      <label htmlFor="workspace-menu" aria-label="Close workspace navigation" className="fixed inset-0 z-30 hidden cursor-pointer bg-slate-950/30 peer-checked:max-lg:block" />
      <aside id="workspace-sidebar" className={sidebarClasses}>
        {/* Header */}
        <div className={`flex h-[72px] items-center px-5 border-b border-border ${collapsed ? 'justify-center' : 'justify-between'}`}>
          {!collapsed && (
            <Link href="/" className="flex items-center gap-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-white">
                <SparklesIcon className="h-4 w-4" />
              </span>
              <span className="text-sm font-semibold">OmniAI <span className="text-text-secondary">Studio</span></span>
            </Link>
          )}
          {collapsed && (
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-white">
              <SparklesIcon className="h-4 w-4" />
            </span>
          )}
          <Button
            variant="ghost"
            size="icon"
            className="hidden lg:flex"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            onClick={onToggle}
          >
            {collapsed ? <ChevronRightIcon className="h-4 w-4" /> : <ChevronLeftIcon className="h-4 w-4" />}
          </Button>
          <label htmlFor="workspace-menu" aria-label="Close workspace navigation" className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg lg:hidden">
            <XMarkIcon className="h-4 w-4" />
          </label>
        </div>

        {/* New Chat Button */}
        <div className="p-4">
          <Link href="/workspace/chat" className="block">
            <Button className="w-full" size={collapsed ? 'icon' : 'default'}>
              <PlusIcon className={`${collapsed ? '' : 'mr-2'} h-4 w-4`} />
              {!collapsed && "New chat"}
            </Button>
          </Link>
        </div>

        {/* Navigation */}
        <nav aria-label="Workspace navigation" className="flex-1 space-y-5 overflow-y-auto px-3 pb-4 pt-2">
          {Object.entries(grouped).map(([section, items]) => (
            <div key={section} className="border-b border-border pb-4">
              {!collapsed && (
                <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-wider text-text-secondary">
                  {section}
                </p>
              )}
              <div className="space-y-0.5">
                {items.map((item) => {
                  const Icon = item.icon
                  const active = pathname === item.href || (item.href !== '/workspace' && pathname.startsWith(`${item.href}/`))
                  return (
                    <Link
                      key={item.label}
                      href={item.href}
                      aria-current={active ? 'page' : undefined}
                      className={`
                        flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors
                        hover:bg-background
                        ${active ? 'bg-primary/10 text-primary font-medium' : 'text-text-secondary hover:text-foreground'}
                        ${collapsed ? 'justify-center px-0' : ''}
                      `}
                      title={collapsed ? item.label : undefined}
                    >
                      <Icon className="h-5 w-5 shrink-0" />
                      {!collapsed && (
                        <span className="min-w-0">
                          <span className="block">{item.label}</span>
                          {item.description && <span className="block text-xs font-normal text-text-secondary">{item.description}</span>}
                        </span>
                      )}
                    </Link>
                  )
                })}
              </div>
            </div>
          ))}

        </nav>

        {/* Footer / Profile */}
        <div className="border-t border-border p-3 space-y-2">
          {viewer.isOwner && !collapsed && (
            <Link href="/admin" className="block">
              <Button variant="outline" className="w-full text-xs h-8">
                Admin Panel
              </Button>
            </Link>
          )}

          <div className={`flex items-center gap-3 rounded-lg p-2 ${collapsed ? 'justify-center' : ''}`}>
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
              {(viewer.name || viewer.email || 'U').slice(0, 1).toUpperCase()}
            </div>
            {!collapsed && (
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium">{viewer.name || viewer.email || 'Account'}</p>
                <p className="truncate text-[10px] text-text-secondary">{viewer.isOwner ? 'Owner' : viewer.role}</p>
              </div>
            )}
            {!collapsed && (
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                aria-label="Sign out"
                onClick={() => signOut({ callbackUrl: '/auth/signin' })}
              >
                <ArrowRightOnRectangleIcon className="h-4 w-4 text-text-secondary" />
              </Button>
            )}
          </div>
        </div>
      </aside>
    </>
  )
}
