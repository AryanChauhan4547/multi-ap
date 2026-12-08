'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { AnimatedNumber } from '@/components/motion/app-interactions/AnimatedNumber'
import { ProceduralMotionSurface } from '@/components/motion/ProceduralMotionSurface'
import { useGsapChoreography } from '@/components/motion/useGsapChoreography'
import { useMotion } from '@/providers/MotionProvider'
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  ArrowUpRight,
  Check,
  Clock,
  LayoutList,
  MessageSquare,
  Pencil,
  Pin,
  Plus,
  RefreshCw,
  Search,
  Table2,
  Trash2,
  X,
} from 'lucide-react'

export type HistoryConversation = {
  id: string
  title: string
  pinned: boolean
  archived: boolean
  updatedAt: string
}

function groupByDate(items: HistoryConversation[]) {
  const now = new Date()
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const startOfYesterday = startOfToday - 86_400_000
  const startOfWeek = startOfToday - 7 * 86_400_000

  const groups: Array<{ label: string; items: HistoryConversation[] }> = [
    { label: 'Pinned', items: [] },
    { label: 'Today', items: [] },
    { label: 'Yesterday', items: [] },
    { label: 'Previous 7 days', items: [] },
    { label: 'Older', items: [] },
  ]

  for (const item of items) {
    if (item.pinned && !item.archived) {
      groups[0].items.push(item)
      continue
    }
    const ts = new Date(item.updatedAt).getTime()
    if (ts >= startOfToday) groups[1].items.push(item)
    else if (ts >= startOfYesterday) groups[2].items.push(item)
    else if (ts >= startOfWeek) groups[3].items.push(item)
    else groups[4].items.push(item)
  }

  return groups.filter((g) => g.items.length > 0)
}

function ConversationStatusBadge({ chat }: { chat: HistoryConversation }) {
  if (chat.archived) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/25 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-400">
        <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
        Archived
      </span>
    )
  }
  if (chat.pinned) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-[var(--omni-section-accent)]/30 bg-[var(--omni-section-accent-soft)] px-2 py-0.5 text-[10px] font-medium text-[var(--omni-section-accent)]">
        <Pin className="h-2.5 w-2.5" />
        Pinned
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-400">
      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
      Active
    </span>
  )
}

export function HistoryWorkspace({ initialConversations }: { initialConversations: HistoryConversation[] }) {
  const { effectiveQuality } = useMotion()
  const isStaticMotion = effectiveQuality === 'static'
  const ribbonRef = useRef<HTMLElement>(null)
  useGsapChoreography(ribbonRef, 'gsap-context-panel-reveal')
  const [conversations, setConversations] = useState<HistoryConversation[]>(initialConversations)
  const [filter, setFilter] = useState<'all' | 'pinned' | 'archived'>('all')
  const [viewMode, setViewMode] = useState<'timeline' | 'table'>('timeline')
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draftTitle, setDraftTitle] = useState('')
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [notice, setNotice] = useState('')

  const load = useCallback(async (archivedView: boolean, searchTerm: string, cursor?: string) => {
    setLoading(true)
    setNotice('')
    try {
      const params = new URLSearchParams({
        archived: String(archivedView),
        ...(searchTerm.trim() ? { q: searchTerm.trim() } : {}),
        ...(cursor ? { cursor } : {}),
      })
      const r = await fetch(`/api/conversations?${params}`, { cache: 'no-store' })
      const j = await r.json()
      if (!r.ok) throw new Error(j.error || 'Could not load conversations.')
      const rows = (j.conversations ?? []) as HistoryConversation[]
      setConversations((cur) =>
        cursor ? [...cur, ...rows.filter((row) => !cur.some((c) => c.id === row.id))] : rows,
      )
      setNextCursor(j.nextCursor ?? null)
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Could not load conversations.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const archived = filter === 'archived'
    const timeout = window.setTimeout(() => {
      void load(archived, query)
    }, query ? 200 : 0)
    return () => window.clearTimeout(timeout)
  }, [filter, query, load])

  async function updateConversation(
    id: string,
    changes: Partial<Pick<HistoryConversation, 'title' | 'pinned' | 'archived'>>,
  ) {
    setSaving(true)
    setNotice('')
    try {
      const r = await fetch('/api/conversations', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id, ...changes }),
      })
      const j = await r.json()
      if (!r.ok) throw new Error(j.error || 'Could not update conversation.')
      setEditingId(null)
      await load(filter === 'archived', query)
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Could not update conversation.')
    } finally {
      setSaving(false)
    }
  }

  async function deleteConversation(id: string) {
    setSaving(true)
    setNotice('')
    try {
      const r = await fetch('/api/conversations', {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id }),
      })
      const j = await r.json()
      if (!r.ok) throw new Error(j.error || 'Could not delete conversation.')
      setConfirmDeleteId(null)
      setConversations((cur) => cur.filter((c) => c.id !== id))
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Could not delete conversation.')
    } finally {
      setSaving(false)
    }
  }

  const visible = useMemo(() => {
    if (filter === 'pinned') return conversations.filter((c) => c.pinned && !c.archived)
    return conversations
  }, [conversations, filter])

  const groups = useMemo(() => groupByDate(visible), [visible])

  const pinnedCount = useMemo(
    () => conversations.filter((c) => c.pinned && !c.archived).length,
    [conversations],
  )

  return (
    <div className="min-h-screen bg-[var(--ds-bg)] text-[var(--ds-text)]">
      {/* Sticky Header */}
      <header className="sticky top-0 z-20 flex h-13 items-center justify-between gap-3 border-b border-[var(--ds-line)] bg-[var(--ds-bg)] px-4 sm:px-6">
        <div className="flex items-center gap-3">
          <Link
            href="/workspace"
            className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-[var(--omni-text-muted)] transition-colors hover:bg-[var(--omni-surface-2)] hover:text-[var(--omni-text)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Overview</span>
          </Link>
          <span className="h-4 w-px bg-[var(--omni-border-strong)]" aria-hidden="true" />
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-[var(--omni-section-accent)]" />
            <h1 className="text-sm font-semibold tracking-tight text-[var(--omni-text)]">
              Activity &amp; History
            </h1>
          </div>
        </div>

        <Link href="/workspace/chat" className="omni-gradient-btn h-8 rounded-xl px-3 text-xs">
          <Plus className="h-3.5 w-3.5" />
          <span>New chat</span>
        </Link>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        {/* Batch 7 S+ Procedural Crystal Lattice Timeline Ribbon */}
        <section
          ref={ribbonRef}
          className="relative overflow-hidden rounded-2xl border border-[var(--omni-border)] bg-[var(--omni-surface)]"
          data-motion-id="MOTION-000401"
          data-motion-tier="S+"
        >
          <ProceduralMotionSurface
            recipe="crystal-lattice-sdf"
            className="h-24 w-full"
            intensity={0.78}
          >
            <div
              className="flex h-full items-center justify-between gap-4 px-5 py-3"
              data-motion-id="MOTION-000402"
              data-motion-tier="S"
            >
              <div className="rounded-xl border border-[var(--omni-border)]/80 bg-[var(--omni-surface)]/80 px-3.5 py-2 backdrop-blur-md">
                <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--omni-text-subtle)]">
                  Chronicle Vault · Crystal SDF
                </p>
                <p className="mt-0.5 text-sm font-semibold tracking-tight text-[var(--omni-text)]">
                  Instant full-history search, pinning, and archive choreography
                </p>
              </div>
              <div className="hidden items-center gap-2 sm:flex">
                <span className="rounded-full border border-[var(--omni-border)] bg-[var(--omni-surface)]/85 px-2.5 py-1 font-mono text-[10px] font-medium text-[var(--omni-text)] backdrop-blur-md">
                  {visible.length} threads
                </span>
              </div>
            </div>
          </ProceduralMotionSurface>
        </section>

        {/* Compact Summary Strip */}
        <section className="omni-tinted-card grid divide-y divide-[var(--omni-border)] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <div className="px-5 py-3.5">
            <p className="text-[11px] font-medium text-[var(--omni-text-subtle)]">Loaded Threads</p>
            <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[var(--omni-text)]">
              {visible.length}
            </p>
          </div>
          <div className="px-5 py-3.5">
            <p className="text-[11px] font-medium text-[var(--omni-text-subtle)]">Pinned</p>
            <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[var(--omni-section-accent)]">
              {pinnedCount}
            </p>
          </div>
          <div className="px-5 py-3.5">
            <p className="text-[11px] font-medium text-[var(--omni-text-subtle)]">Active Filter</p>
            <p className="mt-1 text-sm font-semibold capitalize text-[var(--omni-text)]">
              {filter === 'all' ? 'All active' : filter}
            </p>
          </div>
        </section>

        {/* Filter Tabs, View Toggle & Search */}
        <div className="omni-ambient-panel flex flex-wrap items-center justify-between gap-3 p-3 sm:p-4">
          <div className="omni-top-hairline" aria-hidden="true" />
          <div className="flex flex-wrap items-center gap-2">
            <div
              className="flex items-center gap-1 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface)] p-1"
              role="tablist"
              aria-label="History filters"
            >
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'pinned', label: 'Pinned' },
                  { id: 'archived', label: 'Archived' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={filter === tab.id}
                  onClick={() => {
                    setFilter(tab.id)
                    setEditingId(null)
                    setConfirmDeleteId(null)
                  }}
                  className={`rounded-lg px-3 py-1 text-xs font-medium transition-colors ${
                    filter === tab.id
                      ? 'bg-[var(--omni-section-accent-soft)] text-[var(--omni-section-accent)]'
                      : 'text-[var(--omni-text-muted)] hover:text-[var(--omni-text)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div
              className="inline-flex items-center gap-1 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface)] p-1"
              role="group"
              aria-label="View mode"
            >
              <span className="px-2 text-[11px] text-[var(--omni-text-subtle)]">
                <AnimatedNumber value={visible.length} /> shown
              </span>
              <button
                type="button"
                aria-pressed={viewMode === 'timeline'}
                onClick={() => setViewMode('timeline')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                  viewMode === 'timeline'
                    ? 'bg-[var(--omni-surface-2)] text-[var(--omni-text)]'
                    : 'text-[var(--omni-text-muted)] hover:text-[var(--omni-text)]'
                }`}
              >
                <LayoutList className="h-3.5 w-3.5" />
                <span>Timeline</span>
              </button>
              <button
                type="button"
                aria-pressed={viewMode === 'table'}
                onClick={() => setViewMode('table')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                  viewMode === 'table'
                    ? 'bg-[var(--omni-surface-2)] text-[var(--omni-text)]'
                    : 'text-[var(--omni-text-muted)] hover:text-[var(--omni-text)]'
                }`}
              >
                <Table2 className="h-3.5 w-3.5" />
                <span>Table</span>
              </button>
            </div>
          </div>

          <div className="flex flex-1 items-center gap-2 sm:max-w-xs">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--omni-text-subtle)]" />
              <input
                type="search"
                aria-label="Search conversations"
                placeholder="Search by title…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="omni-recessed-input h-8 w-full rounded-xl pl-8 pr-3 text-xs"
              />
            </div>
            <button
              type="button"
              onClick={() => void load(filter === 'archived', query)}
              disabled={loading}
              aria-label="Refresh history"
              className="omni-btn-secondary h-8 w-8 shrink-0 p-0"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {notice && (
          <p
            role="alert"
            className="rounded-xl border border-rose-500/25 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-600 dark:text-rose-400"
          >
            {notice}
          </p>
        )}

        {loading && visible.length === 0 ? (
          <div className="space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="omni-skeleton h-14 rounded-xl" />
            ))}
          </div>
        ) : groups.length === 0 ? (
          <div className="omni-tinted-card border-dashed p-12 text-center">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--omni-surface-2)] text-[var(--omni-text-subtle)]">
              <MessageSquare className="h-5 w-5" />
            </div>
            <h2 className="mt-4 text-base font-semibold text-[var(--omni-text)]">
              {filter === 'archived'
                ? 'No archived conversations'
                : filter === 'pinned'
                  ? 'No pinned conversations'
                  : 'No conversations found'}
            </h2>
            <p className="mx-auto mt-1.5 max-w-sm text-xs leading-5 text-[var(--omni-text-muted)]">
              {query.trim()
                ? 'Try clearing or changing your search query.'
                : 'Start a new chat to build your conversation history.'}
            </p>
            {!query.trim() && (
              <Link href="/workspace/chat" className="omni-gradient-btn mt-5 h-9 px-4 text-xs">
                Start a conversation
              </Link>
            )}
          </div>
        ) : viewMode === 'table' ? (
          <div className="omni-tinted-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="min-w-full text-xs">
                <thead>
                  <tr className="border-b border-[var(--omni-border)] bg-[var(--omni-surface-2)]/50 text-left text-[11px] font-semibold uppercase tracking-wider text-[var(--omni-text-subtle)]">
                    <th className="px-4 py-3">Conversation</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Updated</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody data-motion-id="MOTION-000191" className="divide-y divide-[var(--omni-border)]">
                  {visible.map((chat, idx) => (
                    <tr
                      key={`${filter}-${chat.id}`}
                      style={isStaticMotion ? undefined : { animationDelay: `${Math.min(idx, 10) * 28}ms` }}
                      className={`group transition-colors hover:bg-[var(--omni-section-accent-soft)]/40 ${
                        isStaticMotion ? '' : 'omni-card-stagger'
                      }`}
                    >
                      <td className="px-4 py-3">
                        {editingId === chat.id ? (
                          <form
                            className="flex flex-wrap items-center gap-2"
                            onSubmit={(e) => {
                              e.preventDefault()
                              if (draftTitle.trim()) void updateConversation(chat.id, { title: draftTitle.trim() })
                            }}
                          >
                            <input
                              autoFocus
                              required
                              maxLength={80}
                              value={draftTitle}
                              onChange={(e) => setDraftTitle(e.target.value)}
                              aria-label="Conversation title"
                              className="omni-recessed-input h-8 min-w-40 flex-1 rounded-xl px-3 py-1 text-xs"
                              disabled={saving}
                            />
                            <button
                              type="submit"
                              disabled={saving || !draftTitle.trim()}
                              className="omni-btn-primary h-8 px-3 text-xs"
                            >
                              <Check className="h-3.5 w-3.5" />
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="omni-btn-secondary h-8 px-2.5 text-xs"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </form>
                        ) : (
                          <Link
                            href={`/workspace/chat?id=${encodeURIComponent(chat.id)}`}
                            className="font-medium text-[var(--omni-text)] transition-colors hover:text-[var(--omni-section-accent)]"
                          >
                            <span className="line-clamp-1 text-[13px]">{chat.title}</span>
                          </Link>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <ConversationStatusBadge chat={chat} />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] tabular-nums text-[var(--omni-text-subtle)]">
                        {new Date(chat.updatedAt).toLocaleDateString()}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <div
                          data-motion-id="MOTION-000192"
                          className={`flex items-center justify-end gap-1 ${
                            isStaticMotion
                              ? ''
                              : 'transition-[opacity,transform] duration-150 ease-out sm:translate-x-1 sm:opacity-65 group-hover:translate-x-0 group-hover:opacity-100 focus-within:translate-x-0 focus-within:opacity-100'
                          }`}
                        >
                          <Link
                            href={`/workspace/chat?id=${encodeURIComponent(chat.id)}`}
                            className="inline-flex h-7 items-center gap-1 rounded-lg border border-[var(--omni-border)] bg-[var(--omni-surface)] px-2 text-[11px] font-medium text-[var(--omni-text)] transition-colors hover:border-[var(--omni-section-accent)]/40 hover:text-[var(--omni-section-accent)]"
                          >
                            Resume
                            <ArrowUpRight className="h-3 w-3" />
                          </Link>
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => {
                              setConfirmDeleteId(null)
                              setEditingId(chat.id)
                              setDraftTitle(chat.title)
                            }}
                            aria-label={`Rename ${chat.title}`}
                            title="Rename"
                            className="rounded-lg p-1.5 text-[var(--omni-text-subtle)] transition-colors hover:bg-[var(--omni-surface-2)] hover:text-[var(--omni-text)]"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => void updateConversation(chat.id, { pinned: !chat.pinned })}
                            aria-label={`${chat.pinned ? 'Unpin' : 'Pin'} ${chat.title}`}
                            title={chat.pinned ? 'Unpin' : 'Pin'}
                            className={`rounded-lg p-1.5 transition-colors hover:bg-[var(--omni-surface-2)] ${
                              chat.pinned
                                ? 'text-[var(--omni-section-accent)]'
                                : 'text-[var(--omni-text-subtle)] hover:text-[var(--omni-text)]'
                            }`}
                          >
                            <Pin className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => void updateConversation(chat.id, { archived: !chat.archived })}
                            aria-label={`${chat.archived ? 'Restore' : 'Archive'} ${chat.title}`}
                            title={chat.archived ? 'Restore' : 'Archive'}
                            className="rounded-lg p-1.5 text-[var(--omni-text-subtle)] transition-colors hover:bg-[var(--omni-surface-2)] hover:text-[var(--omni-text)]"
                          >
                            {chat.archived ? (
                              <ArchiveRestore className="h-3.5 w-3.5" />
                            ) : (
                              <Archive className="h-3.5 w-3.5" />
                            )}
                          </button>
                          {confirmDeleteId === chat.id ? (
                            <div
                        data-motion-id="MOTION-000192"
                        className={`flex items-center gap-1 ${
                          isStaticMotion
                            ? ''
                            : 'transition-[opacity,transform] duration-150 ease-out sm:translate-x-1 sm:opacity-65 group-hover:translate-x-0 group-hover:opacity-100 focus-within:translate-x-0 focus-within:opacity-100'
                        }`}
                      >
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => void deleteConversation(chat.id)}
                                className="rounded-lg bg-rose-500 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-rose-600"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => setConfirmDeleteId(null)}
                                className="omni-btn-secondary h-7 px-2 text-[11px]"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => {
                                setEditingId(null)
                                setConfirmDeleteId(chat.id)
                              }}
                              aria-label={`Delete ${chat.title}`}
                              title="Delete"
                              className="rounded-lg p-1.5 text-[var(--omni-text-subtle)] transition-colors hover:bg-rose-500/10 hover:text-rose-500"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div key={`${filter}-${query.trim() ? 'q' : 'all'}`} data-motion-id="MOTION-000191" className="space-y-6">
            {groups.map((group) => (
              <section key={group.label} className="space-y-2">
                <div className="flex items-center justify-between px-1">
                  <h2 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--omni-text-subtle)]">
                    {group.label}
                  </h2>
                  <span className="font-mono text-[10px] text-[var(--omni-text-subtle)]">
                    {group.items.length}
                  </span>
                </div>
                <ul className="omni-tinted-card divide-y divide-[var(--omni-border)] overflow-hidden">
                  {group.items.map((chat, idx) => (
                    <li
                      key={chat.id}
                      style={isStaticMotion ? undefined : { animationDelay: `${Math.min(idx, 10) * 28}ms` }}
                      className={`group flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs transition-colors hover:bg-[var(--omni-section-accent-soft)]/40 ${
                        isStaticMotion ? '' : 'omni-card-stagger'
                      }`}
                    >
                      {editingId === chat.id ? (
                        <form
                          className="flex flex-1 flex-wrap items-center gap-2"
                          onSubmit={(e) => {
                            e.preventDefault()
                            if (draftTitle.trim()) void updateConversation(chat.id, { title: draftTitle.trim() })
                          }}
                        >
                          <input
                            autoFocus
                            required
                            maxLength={80}
                            value={draftTitle}
                            onChange={(e) => setDraftTitle(e.target.value)}
                            aria-label="Conversation title"
                            className="omni-recessed-input h-8 min-w-40 flex-1 rounded-xl px-3 py-1 text-xs"
                            disabled={saving}
                          />
                          <button
                            type="submit"
                            disabled={saving || !draftTitle.trim()}
                            className="omni-btn-primary h-8 px-3 text-xs"
                          >
                            <Check className="h-3.5 w-3.5" />
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="omni-btn-secondary h-8 px-2.5 text-xs"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </form>
                      ) : (
                        <div className="flex min-w-0 flex-1 items-center gap-2.5">
                          <Link
                            href={`/workspace/chat?id=${encodeURIComponent(chat.id)}`}
                            className="flex min-w-0 flex-1 items-center gap-2.5 font-medium text-[var(--omni-text)] transition-colors hover:text-[var(--omni-section-accent)]"
                          >
                            {chat.pinned && (
                              <Pin className="h-3.5 w-3.5 shrink-0 text-[var(--omni-section-accent)]" />
                            )}
                            <span className="truncate text-[13px]">{chat.title}</span>
                          </Link>
                          <span className="hidden sm:inline-flex">
                            <ConversationStatusBadge chat={chat} />
                          </span>
                        </div>
                      )}

                      <div
                        data-motion-id="MOTION-000192"
                        className={`flex items-center gap-1 ${
                          isStaticMotion
                            ? ''
                            : 'transition-[opacity,transform] duration-150 ease-out sm:translate-x-1 sm:opacity-65 group-hover:translate-x-0 group-hover:opacity-100 focus-within:translate-x-0 focus-within:opacity-100'
                        }`}
                      >
                        <time className="hidden pr-2 font-mono text-[11px] tabular-nums text-[var(--omni-text-subtle)] md:inline">
                          {new Date(chat.updatedAt).toLocaleDateString()}
                        </time>
                        <Link
                          href={`/workspace/chat?id=${encodeURIComponent(chat.id)}`}
                          className="inline-flex h-7 items-center gap-1 rounded-lg border border-[var(--omni-border)] bg-[var(--omni-surface)] px-2 text-[11px] font-medium text-[var(--omni-text)] transition-colors hover:border-[var(--omni-section-accent)]/40 hover:text-[var(--omni-section-accent)]"
                        >
                          <span className="hidden sm:inline">Resume</span>
                          <ArrowUpRight className="h-3 w-3" />
                        </Link>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => {
                            setConfirmDeleteId(null)
                            setEditingId(chat.id)
                            setDraftTitle(chat.title)
                          }}
                          aria-label={`Rename ${chat.title}`}
                          title="Rename"
                          className="rounded-lg p-1.5 text-[var(--omni-text-subtle)] transition-colors hover:bg-[var(--omni-surface)] hover:text-[var(--omni-text)]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void updateConversation(chat.id, { pinned: !chat.pinned })}
                          aria-label={`${chat.pinned ? 'Unpin' : 'Pin'} ${chat.title}`}
                          title={chat.pinned ? 'Unpin' : 'Pin'}
                          className={`rounded-lg p-1.5 transition-colors hover:bg-[var(--omni-surface)] ${
                            chat.pinned
                              ? 'text-[var(--omni-section-accent)]'
                              : 'text-[var(--omni-text-subtle)] hover:text-[var(--omni-text)]'
                          }`}
                        >
                          <Pin className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void updateConversation(chat.id, { archived: !chat.archived })}
                          aria-label={`${chat.archived ? 'Restore' : 'Archive'} ${chat.title}`}
                          title={chat.archived ? 'Restore' : 'Archive'}
                          className="rounded-lg p-1.5 text-[var(--omni-text-subtle)] transition-colors hover:bg-[var(--omni-surface)] hover:text-[var(--omni-text)]"
                        >
                          {chat.archived ? (
                            <ArchiveRestore className="h-3.5 w-3.5" />
                          ) : (
                            <Archive className="h-3.5 w-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => {
                            setEditingId(null)
                            setConfirmDeleteId(chat.id)
                          }}
                          aria-label={`Delete ${chat.title}`}
                          title="Delete"
                          className="rounded-lg p-1.5 text-[var(--omni-text-subtle)] transition-colors hover:bg-rose-500/10 hover:text-rose-500"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      {confirmDeleteId === chat.id && (
                        <div className="mt-2 flex w-full flex-wrap items-center gap-2 rounded-xl border border-rose-500/25 bg-rose-500/5 p-2.5 text-xs">
                          <p className="min-w-0 flex-1 text-[var(--omni-text)]">
                            Delete “{chat.title}” permanently?
                          </p>
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => void deleteConversation(chat.id)}
                            className="rounded-lg bg-rose-500 px-3 py-1 text-xs font-medium text-white hover:bg-rose-600"
                          >
                            Confirm delete
                          </button>
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => setConfirmDeleteId(null)}
                            className="omni-btn-secondary h-7 px-2.5 text-xs"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            ))}

            {nextCursor && (
              <div className="flex justify-center">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void load(filter === 'archived', query, nextCursor)}
                  className="omni-btn-secondary h-9 px-4 text-xs"
                >
                  {loading ? 'Loading…' : 'Load more conversations'}
                </button>
              </div>
            )}
          </div>
        )}

        {viewMode === 'table' && nextCursor && (
          <div className="flex justify-center">
            <button
              type="button"
              disabled={loading}
              onClick={() => void load(filter === 'archived', query, nextCursor)}
              className="omni-btn-secondary h-9 px-4 text-xs"
            >
              {loading ? 'Loading…' : 'Load more conversations'}
            </button>
          </div>
        )}
      </main>
    </div>
  )
}
