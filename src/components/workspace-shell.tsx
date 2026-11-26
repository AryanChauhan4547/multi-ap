'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import {
  Bars3Icon,
  BellIcon,
  ChatBubbleLeftRightIcon,
  Cog6ToothIcon,
  FolderIcon,
  MagnifyingGlassIcon,
  QuestionMarkCircleIcon,
  XMarkIcon,
  ScaleIcon,
} from '@heroicons/react/24/outline'
import { MonthlyUsageCard } from './monthly-usage-card'
import { RecentConversationRow } from '@/components/recent-conversation-row'
import { AppSidebar } from '@/components/app-sidebar'
import { Button } from '@/components/ui/button'

type WorkspaceViewer = {
  name: string | null
  email: string | null
  role: 'USER' | 'ADMIN' | 'SUPER_ADMIN'
  isOwner: boolean
  canCompare: boolean
}

type RecentConversation = {
  id: string
  title: string
  updatedAt: Date
}

export default function WorkspaceShell({
  viewer,
  conversations
}: {
  viewer: WorkspaceViewer
  conversations: RecentConversation[]
}) {
  const [collapsed, setCollapsed] = useState(false)
  const [panel, setPanel] = useState<'search' | 'activity' | 'help'>('search')
  const [query, setQuery] = useState('')
  const [matches, setMatches] = useState<RecentConversation[]>([])
  const [searchStatus, setSearchStatus] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)

  function openPanel(next: typeof panel) {
    setPanel(next)
    if (!dialog.current?.open) dialog.current?.showModal()
  }

  useEffect(() => {
    function handleShortcut(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        openPanel('search')
      }
    }
    window.addEventListener('keydown', handleShortcut)
    return () => window.removeEventListener('keydown', handleShortcut)
  }, [])

  useEffect(() => {
    const term = query.trim()
    if (!term || panel !== 'search') return
    const controller = new AbortController()
    const timeout = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/conversations?q=${encodeURIComponent(term)}`, { signal: controller.signal, cache: 'no-store' })
        if (!response.ok) throw new Error()
        const result = await response.json()
        setMatches(result.conversations)
        setSearchStatus(result.conversations.length ? '' : 'No conversations match your search.')
      } catch {
        if (!controller.signal.aborted) setSearchStatus('Search is unavailable. Try again.')
      }
    }, 200)
    return () => { window.clearTimeout(timeout); controller.abort() }
  }, [query, panel])

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      <input id="workspace-menu" type="checkbox" aria-label="Workspace navigation" aria-controls="workspace-sidebar" className="peer sr-only lg:hidden" />
      <AppSidebar
        viewer={viewer}
        collapsed={collapsed}
        onToggle={() => setCollapsed((value) => !value)}
      />

      {/* Main Content Area */}
      <div className={`flex min-w-0 flex-1 flex-col peer-focus-visible:[&_.menu-trigger]:ring-2 transition-all duration-300 ${collapsed ? "lg:pl-[72px]" : "lg:pl-[264px]"}`}>
        {/* Top Navbar */}
        <header className="flex h-[72px] items-center justify-between border-b border-border bg-sidebar px-5 sm:px-8">
          <div className="flex items-center gap-3">
            <label htmlFor="workspace-menu" aria-label="Open workspace navigation" className="menu-trigger inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg hover:bg-background lg:hidden">
              <Bars3Icon className="h-5 w-5" />
            </label>
            <div>
              <p className="text-xs text-text-secondary">Workspace</p>
              <h1 className="text-sm font-semibold">Overview</h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button variant="ghost" aria-label="Search conversations" onClick={() => openPanel('search')} className="flex items-center gap-2 text-text-secondary h-9">
              <MagnifyingGlassIcon className="h-4 w-4" />
              <span className="text-xs">Search</span>
              <kbd className="hidden sm:block rounded border border-border px-1.5 py-0.5 text-[10px]">⌘ K</kbd>
            </Button>
            <Button aria-label="Notifications" onClick={() => openPanel('activity')} variant="ghost" size="icon" className="text-text-secondary">
              <BellIcon className="h-4 w-4" />
            </Button>
            <Link href="/workspace/settings">
              <Button variant="ghost" size="icon" className="text-text-secondary">
                <Cog6ToothIcon className="h-4 w-4" />
              </Button>
            </Link>
          </div>
        </header>

        {/* Overview Dashboard */}
        <main className="flex-1 overflow-y-auto">
          <div className="mx-auto max-w-6xl px-5 py-8 sm:px-8 sm:py-10">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <p className="text-sm text-text-secondary">
                  {viewer.name ? `Welcome, ${viewer.name}` : 'Welcome to your workspace'}
                </p>
                <h2 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">
                  Workspace overview
                </h2>
              </div>
              <Button variant="outline" className="w-fit" onClick={() => openPanel('help')}>
                <QuestionMarkCircleIcon className="mr-2 h-4 w-4" /> Help center
              </Button>
            </div>

            {/* Quick Actions Grid */}
            <div className="mt-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <Link
                href="/workspace/chat"
                className="group rounded-xl border border-primary/20 bg-primary/5 p-5 text-left transition-all hover:-translate-y-0.5 hover:shadow-sm"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-white">
                  <ChatBubbleLeftRightIcon className="h-5 w-5" />
                </div>
                <h3 className="mt-5 font-semibold">Start a conversation</h3>
                <p className="mt-2 text-sm leading-6 text-text-secondary">
                  Ask a question and choose the model that fits.
                </p>
                <span className="mt-5 inline-flex text-xs font-semibold text-primary items-center gap-1">
                  New chat <span className="transition-transform group-hover:translate-x-1">→</span>
                </span>
              </Link>

              <Link
                href="/workspace/compare"
                className="group rounded-xl border border-border bg-sidebar p-5 text-left transition-all hover:-translate-y-0.5 hover:shadow-sm"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/10 text-amber-500">
                  <ScaleIcon className="h-5 w-5" />
                </div>
                <h3 className="mt-5 font-semibold">Compare models</h3>
                <p className="mt-2 text-sm leading-6 text-text-secondary">
                  See multiple responses side by side.
                </p>
                <span className="mt-5 inline-flex text-xs font-semibold text-foreground items-center gap-1">
                  Open comparison <span className="transition-transform group-hover:translate-x-1">→</span>
                </span>
              </Link>

              <Link
                href="/workspace/projects"
                className="group rounded-xl border border-border bg-sidebar p-5 text-left transition-all hover:-translate-y-0.5 hover:shadow-sm"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-500">
                  <FolderIcon className="h-5 w-5" />
                </div>
                <h3 className="mt-5 font-semibold">Create a project</h3>
                <p className="mt-2 text-sm leading-6 text-text-secondary">
                  Keep context, files, and instructions together.
                </p>
                <span className="mt-5 inline-flex text-xs font-semibold text-foreground items-center gap-1">
                  View projects <span className="transition-transform group-hover:translate-x-1">→</span>
                </span>
              </Link>
            </div>

            {/* Recents and Usage */}
            <div className="mt-8 grid gap-4 lg:grid-cols-[1.4fr_0.8fr]">
              <section id="recent-conversations" className="rounded-2xl border border-border bg-sidebar p-5">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-semibold">Recent conversations</h3>
                    <p className="mt-1 text-xs text-text-secondary">Pick up where you left off.</p>
                  </div>
                  <Link href="/workspace/chat" className="text-xs font-medium text-primary">
                    New chat
                  </Link>
                </div>
                <div className="mt-5 divide-y divide-border">
                  {conversations.length ? (
                    conversations.map((c) => <RecentConversationRow key={c.id} conversation={c} />)
                  ) : (
                    <p className="py-4 text-sm text-text-secondary">No conversations saved yet.</p>
                  )}
                </div>
              </section>

              <MonthlyUsageCard />
            </div>
          </div>
        </main>
      </div>

      <dialog ref={dialog} aria-labelledby="workspace-panel-title"
        className="m-auto w-[min(92vw,32rem)] rounded-2xl border border-border bg-sidebar p-5 text-foreground shadow-2xl backdrop:bg-black/60">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 id="workspace-panel-title" className="font-semibold">{panel === 'search' ? 'Search conversations' : panel === 'activity' ? 'Notifications' : 'Workspace help'}</h2>
          <button type="button" aria-label="Close" className="rounded-lg p-2 hover:bg-background" onClick={() => dialog.current?.close()}>
            <XMarkIcon className="size-5" />
          </button>
        </div>
        {panel === 'search' && (
          <input autoFocus aria-label="Conversation title search" placeholder="Find a chat by title" maxLength={160} value={query}
            onChange={(event) => { setQuery(event.target.value); setMatches([]); setSearchStatus('Searching…') }}
            className="mb-3 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" />
        )}
        {panel === 'search' && query.trim() && searchStatus && <p role="status" className="py-2 text-sm text-text-secondary">{searchStatus}</p>}
        {panel === 'search' && (
          <ul className="max-h-80 divide-y divide-border overflow-y-auto">
            {(query.trim() ? matches : conversations).map((chat) => (
              <li key={chat.id}>
                <Link href={`/workspace/chat?id=${encodeURIComponent(chat.id)}`} onClick={() => dialog.current?.close()} className="block rounded-md px-2 py-3 text-sm hover:bg-background">
                  {chat.title}
                </Link>
              </li>
            ))}
          </ul>
        )}
        {panel === 'help' && (
          <p className="text-sm text-text-secondary">Use Search to find a conversation by title. Open Recent conversations to rename or delete a chat. Visit Usage to see recorded provider requests.</p>
        )}
        {panel === 'activity' && <p className="text-sm text-text-secondary">No notifications.</p>}
      </dialog>
    </div>
  )
}
