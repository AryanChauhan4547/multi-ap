'use client'

import { useState, useMemo } from 'react'
import Link from 'next/link'
import { useRouter, usePathname } from 'next/navigation'
import { signOut } from 'next-auth/react'
import {
  HomeIcon,
  PhotoIcon,
  FilmIcon,
  PlusIcon,
  ScaleIcon,
  BoltIcon,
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
import { Input } from './ui/input'

const navigation = [
  { label: 'Overview', href: '/workspace', icon: HomeIcon, section: 'Workspace' },
  { label: 'New chat', href: '/workspace/chat', icon: PlusIcon, section: 'Workspace' },
  { label: 'Compare models', href: '/workspace/compare', icon: ScaleIcon, section: 'Workspace' },
  { label: 'Auto Mode', href: '/workspace/chat?mode=auto', icon: BoltIcon, section: 'Workspace' },
  { label: 'Media Studio', href: '/workspace/media', icon: FilmIcon, section: 'Workspace' },
  { label: 'Video Studio', href: '/workspace/video', icon: FilmIcon, section: 'Workspace' },
  { label: 'Video Search', href: '/workspace/video/search', icon: MagnifyingGlassIcon, section: 'Workspace' },
  { label: 'Image Studio', href: '/workspace/image', icon: PhotoIcon, section: 'Workspace' },
  { label: 'Deep Research', href: '/workspace/research', icon: MagnifyingGlassIcon, section: 'Workspace' },
  { label: 'Coding workspace', href: '/workspace/coding', icon: CodeBracketSquareIcon, section: 'Workspace' },
  { label: 'Projects', href: '/workspace/projects', icon: FolderIcon, section: 'Organize' },
  { label: 'Knowledge base', href: '/workspace/knowledge', icon: CircleStackIcon, section: 'Organize' },
  { label: 'Agents', href: '/workspace/agents', icon: SparklesIcon, section: 'Organize' },
  { label: 'Usage', href: '/workspace/usage', icon: CpuChipIcon, section: 'Workspace' },
  { label: 'History', href: '/workspace/chat', icon: ArchiveBoxIcon, section: 'Organize' },
]

type SidebarProps = {
  viewer: {
    name: string | null
    email: string | null
    role: 'USER' | 'ADMIN' | 'SUPER_ADMIN'
    isOwner: boolean
    canCompare: boolean
  }
  conversations: {
    id: string
    title: string
    updatedAt: Date
  }[]
}

export function AppSidebar({ viewer, conversations }: SidebarProps) {
  const [collapsed, setCollapsed] = useState(false)
  const [search, setSearch] = useState('')
  const router = useRouter()
  const pathname = usePathname()

  const filteredConversations = useMemo(() => {
    if (!search.trim()) return conversations.slice(0, 8)
    return conversations.filter(c => c.title.toLowerCase().includes(search.toLowerCase())).slice(0, 10)
  }, [conversations, search])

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
            onClick={() => setCollapsed(!collapsed)}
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

        {/* Search (if not collapsed) */}
        {!collapsed && (
          <div className="px-4 pb-4">
            <div className="relative">
              <MagnifyingGlassIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-text-secondary" />
              <Input
                className="pl-9 h-9 text-xs"
                placeholder="Search conversations..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>
        )}

        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto px-3 space-y-6">
          {Object.entries(grouped).map(([section, items]) => (
            <div key={section}>
              {!collapsed && (
                <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-wider text-text-secondary">
                  {section}
                </p>
              )}
              <div className="space-y-0.5">
                {items.map((item) => {
                  const Icon = item.icon
                  const active = pathname === item.href
                  return (
                    <Link
                      key={item.label}
                      href={item.href}
                      className={`
                        flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors
                        hover:bg-background
                        ${active ? 'bg-primary/10 text-primary font-medium' : 'text-text-secondary hover:text-foreground'}
                        ${collapsed ? 'justify-center px-0' : ''}
                      `}
                      title={collapsed ? item.label : undefined}
                    >
                      <Icon className="h-5 w-5 shrink-0" />
                      {!collapsed && <span>{item.label}</span>}
                    </Link>
                  )
                })}
              </div>
            </div>
          ))}

          {/* Recent Conversations */}
          <div>
            {!collapsed && (
              <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-wider text-text-secondary">
                Recent
              </p>
            )}
            <div className="space-y-0.5">
              {filteredConversations.map((c) => (
                <Link
                  key={c.id}
                  href={`/workspace/chat?id=${c.id}`}
                  className={`
                    block truncate rounded-lg px-3 py-2 text-xs text-text-secondary hover:bg-background hover:text-foreground
                    ${collapsed ? 'text-center' : ''}
                  `}
                  title={c.title}
                >
                  {collapsed ? <ArchiveBoxIcon className="h-4 w-4 mx-auto" /> : c.title}
                </Link>
              ))}
              {!filteredConversations.length && !collapsed && (
                <p className="px-3 py-2 text-xs text-text-secondary italic">No matches</p>
              )}
            </div>
          </div>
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
