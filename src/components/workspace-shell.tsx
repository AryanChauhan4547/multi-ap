'use client'

import { useState } from 'react'
import Link from 'next/link'
import {
  AdjustmentsHorizontalIcon,
  Bars3Icon,
  BellIcon,
  ChatBubbleLeftRightIcon,
  Cog6ToothIcon,
  FolderIcon,
  MagnifyingGlassIcon,
  QuestionMarkCircleIcon,
  ScaleIcon,
} from '@heroicons/react/24/outline'
import { AppSidebar } from '@/components/app-sidebar'
import { Button } from '@/components/ui/button'

type WorkspaceViewer = {
  name: string | null
  email: string | null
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
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false)
  const [active, setSection] = useState('Overview')

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Decoupled, modular AppSidebar */}
      <AppSidebar
        viewer={viewer}
        conversations={conversations}
        mobileOpen={mobileSidebarOpen}
        onMobileClose={() => setMobileSidebarOpen(false)}
      />

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col lg:pl-[264px] transition-all duration-300">
        {active !== 'Overview' && (
          <section className="border-b border-border bg-sidebar p-6" aria-live="polite">
            <h2 className="text-xl font-semibold">{active}</h2>
            <p className="mt-2 text-sm text-text-secondary">
              {active === 'Projects'
                ? 'Project creation and persistent project files are not implemented yet.'
                : active === 'Knowledge base'
                ? 'Document uploads, indexing, and retrieval are not implemented yet.'
                : active === 'Agents'
                ? 'Agent creation and execution are not implemented yet.'
                : 'The dedicated coding editor and execution environment are not implemented yet.'}
            </p>
            <div className="mt-4 flex gap-3">
              <Link href="/workspace/chat">
                <Button>Open chat</Button>
              </Link>
              <Button variant="outline" onClick={() => setSection('Overview')}>
                Back to overview
              </Button>
            </div>
          </section>
        )}

        {/* Top Navbar */}
        <header className="flex h-[72px] items-center justify-between border-b border-border bg-sidebar px-5 sm:px-8">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden"
              onClick={() => setMobileSidebarOpen(true)}
            >
              <Bars3Icon className="h-5 w-5" />
            </Button>
            <div>
              <p className="text-xs text-text-secondary">Workspace</p>
              <h1 className="text-sm font-semibold">{active}</h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button variant="ghost" className="hidden sm:flex items-center gap-2 text-text-secondary h-9">
              <MagnifyingGlassIcon className="h-4 w-4" />
              <span className="text-xs">Search</span>
              <kbd className="rounded border border-border px-1.5 py-0.5 text-[10px]">⌘ K</kbd>
            </Button>
            <Button variant="ghost" size="icon" className="text-text-secondary">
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
                  What are you working on?
                </h2>
              </div>
              <Button variant="outline" className="w-fit">
                <QuestionMarkCircleIcon className="mr-2 h-4 w-4" /> Help center
              </Button>
            </div>

            {/* Quick Actions Grid */}
            <div className="mt-8 grid gap-4 md:grid-cols-3">
              <Link
                href="/workspace/chat"
                className="group rounded-2xl border border-primary/20 bg-primary/5 p-5 text-left transition-all hover:-translate-y-0.5 hover:shadow-sm"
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
                className="group rounded-2xl border border-border bg-sidebar p-5 text-left transition-all hover:-translate-y-0.5 hover:shadow-sm"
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

              <button
                onClick={() => setSection('Projects')}
                className="group rounded-2xl border border-border bg-sidebar p-5 text-left transition-all hover:-translate-y-0.5 hover:shadow-sm"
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
              </button>
            </div>

            {/* Recents and Usage */}
            <div className="mt-8 grid gap-4 lg:grid-cols-[1.4fr_0.8fr]">
              <section className="rounded-2xl border border-border bg-sidebar p-5">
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
                    conversations.map((c) => (
                      <Link
                        key={c.id}
                        href={`/workspace/chat?id=${encodeURIComponent(c.id)}`}
                        className="flex items-center justify-between gap-4 py-3 text-sm hover:text-primary transition-colors"
                      >
                        <span className="truncate">{c.title}</span>
                        <time className="shrink-0 text-xs text-text-secondary">
                          {new Date(c.updatedAt).toLocaleDateString()}
                        </time>
                      </Link>
                    ))
                  ) : (
                    <p className="py-4 text-sm text-text-secondary">No conversations saved yet.</p>
                  )}
                </div>
              </section>

              <section className="rounded-2xl border border-border bg-sidebar p-5">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-semibold">Usage this month</h3>
                    <p className="mt-1 text-xs text-text-secondary">Recorded requests only</p>
                  </div>
                  <AdjustmentsHorizontalIcon className="h-4 w-4 text-text-secondary" />
                </div>
                <div className="mt-6 rounded-xl border border-dashed border-border p-4 text-sm text-text-secondary">
                  No usage records yet. Completed provider requests will be recorded here.
                </div>
              </section>
            </div>
          </div>
        </main>
      </div>
    </div>
  )
}
