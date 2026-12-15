'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Archive, ArchiveRestore, Check, ChevronRight, MessageSquare, Pencil, Pin, RefreshCw, Trash2, X } from 'lucide-react'

type Conversation = { id: string; title: string; pinned: boolean; archived: boolean }

export default function ConversationLibrary({
  activeId,
  busy,
  onDelete,
  open,
}: {
  activeId: string
  busy: boolean
  onDelete: (id: string) => void
  open?: boolean
}) {
  const [archived, setArchived] = useState(false)
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState('')
  const [confirmingDelete, setConfirmingDelete] = useState('')
  const [editing, setEditing] = useState('')
  const [title, setTitle] = useState('')
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const loadGeneration = useRef(0)

  const load = useCallback(async (archivedView = archived, cursor?: string) => {
    const generation = ++loadGeneration.current
    try {
      const query = new URLSearchParams({ archived: String(archivedView), ...(cursor ? { cursor } : {}) })
      const response = await fetch(`/api/conversations?${query}`, { cache: 'no-store' })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Saved chats could not be loaded.')
      if (generation === loadGeneration.current) {
        setConversations((current) => cursor
          ? [...current, ...result.conversations.filter((row: Conversation) => !current.some((existing) => existing.id === row.id))]
          : result.conversations)
        setNextCursor(result.nextCursor ?? null)
        setNotice('')
      }
    } catch (error) {
      if (generation === loadGeneration.current) setNotice(error instanceof Error ? error.message : 'Saved chats could not be loaded.')
    } finally {
      if (generation === loadGeneration.current) setLoading(false)
    }
  }, [archived])

  useEffect(() => () => { loadGeneration.current += 1 }, [])

  useEffect(() => {
    if (!open) return
    queueMicrotask(() => {
      setLoading(true)
      void load()
    })
  }, [open, load])

  async function update(id: string, changes: Partial<Pick<Conversation, 'title' | 'pinned' | 'archived'>>) {
    const previous = conversations
    const nextTitle = typeof changes.title === 'string' ? changes.title.trim() : undefined
    const appliedChanges = nextTitle !== undefined ? { ...changes, title: nextTitle } : changes

    // Optimistic UI: update screen immediately before server responds
    setEditing('')
    setNotice('')
    setConversations((current) => {
      const updated = current.map((conv) => (conv.id === id ? { ...conv, ...appliedChanges } : conv))
      const filtered =
        appliedChanges.archived !== undefined && appliedChanges.archived !== archived
          ? updated.filter((conv) => conv.id !== id)
          : updated
      if (appliedChanges.pinned !== undefined) {
        return [...filtered].sort((a, b) => Number(b.pinned) - Number(a.pinned))
      }
      return filtered
    })

    setSaving(true)
    try {
      const response = await fetch('/api/conversations', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id, ...appliedChanges }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Conversation could not be updated.')
    } catch (error) {
      setConversations(previous)
      setNotice(error instanceof Error ? error.message : 'Conversation could not be updated.')
    } finally {
      setSaving(false)
    }
  }

  async function deleteConversation(id: string) {
    const previous = conversations

    // Optimistic UI: remove immediately before server confirms deletion
    setConfirmingDelete('')
    setEditing('')
    setNotice('')
    setConversations((current) => current.filter((conversation) => conversation.id !== id))
    onDelete(id)

    setSaving(true)
    try {
      const response = await fetch('/api/conversations', {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Conversation could not be deleted.')
    } catch (error) {
      setConversations(previous)
      setNotice(error instanceof Error ? error.message : 'Conversation could not be deleted.')
    } finally {
      setSaving(false)
    }
  }

  if (open === false) return null

  return (
    <section
      data-motion-id="MOTION-000279"
      className="omni-tab-enter border-b border-[var(--ds-line)] bg-[var(--ds-panel)] px-4 py-2.5 sm:px-6"
      aria-label="Saved chats"
    >
      <details
        className="group"
        open={open}
        onToggle={(event) => {
          if (open === undefined && event.currentTarget.open) {
            setLoading(true)
            void load()
          }
        }}
      >
        <summary className={`mx-auto flex max-w-3xl cursor-pointer list-none items-center justify-between py-1 text-xs font-medium text-[var(--ds-text-2)] transition-colors hover:text-[var(--ds-text)] ${open !== undefined ? 'hidden' : ''}`}>
          <span className="inline-flex items-center gap-2">
            <ChevronRight className="h-3.5 w-3.5 transition-transform duration-150 group-open:rotate-90" />
            <MessageSquare className="h-3.5 w-3.5 text-[var(--ds-text-3)]" />
            <span>Saved conversations</span>
          </span>
          <span className="font-mono text-[11px] text-[var(--ds-text-3)]">
            {conversations.length > 0 ? `${conversations.length} loaded` : 'Expand'}
          </span>
        </summary>

        <div data-motion-id="MOTION-000280" className="mx-auto mt-3 max-w-3xl pb-2">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-2)] px-3 py-2">
            <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--omni-text-muted)]">
              <input
                type="checkbox"
                checked={archived}
                disabled={saving}
                className="rounded border-[var(--omni-border-strong)] accent-[var(--omni-accent)]"
                onChange={(event) => {
                  setConversations([])
                  setNextCursor(null)
                  setLoading(true)
                  setNotice('')
                  setEditing('')
                  setConfirmingDelete('')
                  setArchived(event.target.checked)
                  void load(event.target.checked)
                }}
              />
              Show archived chats
            </label>
            <button
              type="button"
              disabled={loading || saving}
              onClick={() => {
                setLoading(true)
                void load()
              }}
              className="inline-flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-[var(--omni-text-muted)] transition-colors hover:bg-[var(--omni-surface)] hover:text-[var(--omni-text)] disabled:opacity-45"
            >
              <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>

          {notice && (
            <p role="alert" className="mt-2.5 rounded-lg border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-xs text-rose-500">
              {notice}
            </p>
          )}

          {loading && conversations.length === 0 ? (
            <p role="status" className="py-5 text-center text-xs text-[var(--omni-text-muted)]">
              Loading saved chats…
            </p>
          ) : (
            <ul className="omni-tinted-card mt-2.5 max-h-72 divide-y divide-[var(--omni-border)] overflow-y-auto">
              {conversations.map((conversation, index) => (
                <li
                  key={conversation.id}
                  style={{ animationDelay: `${Math.min(index, 10) * 30}ms` }}
                  className="omni-card-stagger group/row flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-xs transition-colors hover:bg-[var(--omni-surface-2)]/50"
                >
                  {editing === conversation.id ? (
                    <form
                      className="flex flex-1 flex-wrap items-center gap-1.5"
                      onSubmit={(event) => {
                        event.preventDefault()
                        void update(conversation.id, { title })
                      }}
                    >
                      <input
                        className="omni-recessed-input h-8 min-w-40 flex-1 rounded-lg px-2.5 py-1 text-xs"
                        value={title}
                        onChange={(event) => setTitle(event.target.value)}
                        required
                        maxLength={80}
                        aria-label="Conversation title"
                        disabled={saving}
                        autoFocus
                      />
                      <button type="submit" disabled={saving || !title.trim()} className="omni-gradient-btn h-8 rounded-lg px-2.5 py-1 text-xs">
                        <Check className="h-3.5 w-3.5" />
                        Save
                      </button>
                      <button type="button" disabled={saving} onClick={() => setEditing('')} className="omni-btn-secondary h-8 px-2.5 text-xs">
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </form>
                  ) : (
                    <a
                      href={`/workspace/chat?id=${encodeURIComponent(conversation.id)}`}
                      className="flex min-w-0 flex-1 items-center gap-2 truncate font-medium text-[var(--omni-text)] transition-colors hover:text-[var(--omni-accent)]"
                      title={conversation.title}
                    >
                      {conversation.pinned && <Pin className="h-3 w-3 shrink-0 text-[var(--omni-accent)]" />}
                      <span className="truncate">{conversation.title}</span>
                    </a>
                  )}
                  <div className="flex flex-wrap items-center gap-1 opacity-75 transition-[opacity,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/row:translate-x-0 group-hover/row:opacity-100 group-focus-within/row:opacity-100 sm:translate-x-1 sm:opacity-60">
                    <button
                      type="button"
                      className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[11px] font-medium text-[var(--omni-text-muted)] transition-colors hover:bg-[var(--omni-surface-2)] hover:text-[var(--omni-text)] disabled:opacity-40"
                      disabled={saving}
                      onClick={() => {
                        setConfirmingDelete('')
                        setEditing(conversation.id)
                        setTitle(conversation.title)
                      }}
                      aria-label={`Rename ${conversation.title}`}
                    >
                      <Pencil className="h-3 w-3" />
                      <span className="hidden sm:inline">Rename</span>
                    </button>
                    <button
                      type="button"
                      className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[11px] font-medium text-[var(--omni-text-muted)] transition-colors hover:bg-[var(--omni-surface-2)] hover:text-[var(--omni-text)] disabled:opacity-40"
                      disabled={saving}
                      onClick={() => void update(conversation.id, { pinned: !conversation.pinned })}
                      aria-label={`${conversation.pinned ? 'Unpin' : 'Pin'} ${conversation.title}`}
                    >
                      <Pin className="h-3 w-3" />
                      <span className="hidden sm:inline">{conversation.pinned ? 'Unpin' : 'Pin'}</span>
                    </button>
                    <button
                      type="button"
                      className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[11px] font-medium text-[var(--omni-text-muted)] transition-colors hover:bg-[var(--omni-surface-2)] hover:text-[var(--omni-text)] disabled:opacity-40"
                      disabled={saving}
                      onClick={() => void update(conversation.id, { archived: !conversation.archived })}
                      aria-label={`${conversation.archived ? 'Restore' : 'Archive'} ${conversation.title}`}
                    >
                      {conversation.archived ? <ArchiveRestore className="h-3 w-3" /> : <Archive className="h-3 w-3" />}
                      <span className="hidden sm:inline">{conversation.archived ? 'Restore' : 'Archive'}</span>
                    </button>
                    <button
                      type="button"
                      className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[11px] font-medium text-rose-500 transition-colors hover:bg-rose-500/10 disabled:opacity-40"
                      disabled={saving || (busy && activeId === conversation.id)}
                      onClick={() => {
                        setEditing('')
                        setConfirmingDelete(conversation.id)
                      }}
                      aria-label={`Delete ${conversation.title}`}
                    >
                      <Trash2 className="h-3 w-3" />
                      <span className="hidden sm:inline">Delete</span>
                    </button>
                  </div>
                  {confirmingDelete === conversation.id && (
                    <div className="mt-1 flex w-full flex-wrap items-center gap-2 rounded-xl border border-rose-500/25 bg-rose-500/5 p-2.5 text-xs">
                      <p className="min-w-0 flex-1 break-words text-[var(--omni-text)]">
                        Delete “{conversation.title}” from your chat history?
                      </p>
                      <button
                        type="button"
                        className="rounded-lg bg-rose-500 px-2.5 py-1 text-xs font-medium text-white transition-colors hover:bg-rose-600 disabled:opacity-45"
                        disabled={saving || (busy && activeId === conversation.id)}
                        onClick={() => void deleteConversation(conversation.id)}
                      >
                        Confirm delete
                      </button>
                      <button
                        type="button"
                        className="omni-btn-secondary h-7 px-2.5 text-xs"
                        disabled={saving}
                        onClick={() => setConfirmingDelete('')}
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </li>
              ))}
              {!conversations.length && (
                <li className="py-6 text-center text-xs text-[var(--omni-text-muted)]">
                  {archived ? 'No archived chats.' : 'No saved chats yet.'}
                </li>
              )}
            </ul>
          )}

          {nextCursor && (
            <button
              type="button"
              className="omni-btn-secondary mt-3 h-8 px-3 text-xs"
              disabled={loading || saving}
              onClick={() => {
                setLoading(true)
                void load(archived, nextCursor)
              }}
            >
              {loading ? 'Loading…' : 'Load more chats'}
            </button>
          )}
          <p className="mt-2 text-[11px] text-[var(--omni-text-subtle)]">
            Archiving keeps your messages and removes the chat from recent history.
          </p>
        </div>
      </details>
    </section>
  )
}
