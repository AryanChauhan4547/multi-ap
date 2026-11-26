'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

type Conversation = { id: string; title: string; pinned: boolean; archived: boolean }

export default function ConversationLibrary({ activeId, busy, onDelete }: { activeId: string; busy: boolean; onDelete: (id: string) => void }) {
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

  async function update(id: string, changes: Partial<Pick<Conversation, 'title' | 'pinned' | 'archived'>>) {
    setSaving(true)
    setNotice('')
    try {
      const response = await fetch('/api/conversations', {
        method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id, ...changes }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Conversation could not be updated.')
      setEditing('')
      setLoading(true)
      await load()
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Conversation could not be updated.')
    } finally {
      setSaving(false)
    }
  }

  async function deleteConversation(id: string) {
    setSaving(true)
    setNotice('')
    try {
      const response = await fetch('/api/conversations', {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Conversation could not be deleted.')
      setConfirmingDelete('')
      setEditing('')
      setConversations((current) => current.filter((conversation) => conversation.id !== id))
      onDelete(id)
      await load()
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Conversation could not be deleted.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="border-b border-[var(--border)] bg-[var(--sidebar)] px-4 py-3 sm:px-7" aria-label="Saved chats">
      <details onToggle={(event) => { if (event.currentTarget.open) { setLoading(true); void load() } }}>
        <summary className="cursor-pointer text-sm font-medium">Saved chats</summary>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={archived} disabled={saving} onChange={(event) => { setConversations([]); setNextCursor(null); setLoading(true); setNotice(''); setEditing(''); setConfirmingDelete(''); setArchived(event.target.checked); void load(event.target.checked) }} /> Show archived chats</label>
          <Button variant="ghost" size="sm" disabled={loading || saving} onClick={() => { setLoading(true); void load() }}>Refresh</Button>
        </div>
        {notice && <p role="alert" className="mt-3 text-sm text-[var(--error)]">{notice}</p>}
        {loading && conversations.length === 0 ? <p role="status" className="py-4 text-sm">Loading saved chats…</p> : (
          <ul className="mt-2 max-h-72 overflow-y-auto divide-y divide-[var(--border)]">
            {conversations.map((conversation) => (
              <li key={conversation.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                {editing === conversation.id ? (
                  <form className="flex flex-1 flex-wrap gap-2" onSubmit={(event) => { event.preventDefault(); void update(conversation.id, { title }) }}>
                    <Input className="min-w-40 flex-1 h-9" value={title} onChange={(event) => setTitle(event.target.value)} required maxLength={80} aria-label="Conversation title" disabled={saving} autoFocus />
                    <Button variant="outline" size="sm" disabled={saving || !title.trim()}>Save</Button>
                    <Button type="button" variant="ghost" size="sm" disabled={saving} onClick={() => setEditing('')}>Cancel</Button>
                  </form>
                ) : (
                  <a href={`/workspace/chat?id=${encodeURIComponent(conversation.id)}`} className="min-w-0 flex-1 truncate text-primary hover:underline" title={conversation.title}>{conversation.pinned ? '★ ' : ''}{conversation.title}</a>
                )}
                <div className="flex flex-wrap gap-1">
                  <Button type="button" variant="ghost" size="sm" className="h-7 text-xs" disabled={saving} onClick={() => { setConfirmingDelete(''); setEditing(conversation.id); setTitle(conversation.title) }} aria-label={`Rename ${conversation.title}`}>Rename</Button>
                  <Button type="button" variant="ghost" size="sm" className="h-7 text-xs" disabled={saving} onClick={() => void update(conversation.id, { pinned: !conversation.pinned })} aria-label={`${conversation.pinned ? 'Unpin' : 'Pin'} ${conversation.title}`}>{conversation.pinned ? 'Unpin' : 'Pin'}</Button>
                  <Button type="button" variant="ghost" size="sm" className="h-7 text-xs" disabled={saving} onClick={() => void update(conversation.id, { archived: !conversation.archived })} aria-label={`${conversation.archived ? 'Restore' : 'Archive'} ${conversation.title}`}>{conversation.archived ? 'Restore' : 'Archive'}</Button>
                  <Button type="button" variant="ghost" size="sm" className="h-7 text-xs text-[var(--error)]" disabled={saving || (busy && activeId === conversation.id)} onClick={() => { setEditing(''); setConfirmingDelete(conversation.id) }} aria-label={`Delete ${conversation.title}`}>Delete</Button>
                </div>
                {confirmingDelete === conversation.id && (
                  <div className="flex w-full flex-wrap items-center gap-2 rounded-lg border border-[var(--border)] p-2">
                    <p className="min-w-0 flex-1 break-words">Delete “{conversation.title}” from your chat history?</p>
                    <Button type="button" variant="outline" size="sm" className="text-[var(--error)]" disabled={saving || (busy && activeId === conversation.id)} onClick={() => void deleteConversation(conversation.id)}>Confirm delete</Button>
                    <Button type="button" variant="ghost" size="sm" disabled={saving} onClick={() => setConfirmingDelete('')}>Cancel</Button>
                  </div>
                )}
              </li>
            ))}
            {!conversations.length && <li className="py-4 text-sm text-[var(--text-secondary)]">{archived ? 'No archived chats.' : 'No saved chats yet.'}</li>}
          </ul>
        )}
        {nextCursor && <Button type="button" variant="outline" size="sm" className="mt-3" disabled={loading || saving} onClick={() => { setLoading(true); void load(archived, nextCursor) }}>{loading ? 'Loading…' : 'Load more chats'}</Button>}
        <p className="mt-2 text-xs text-[var(--text-secondary)]">Archiving keeps your messages and removes the chat from recent history.</p>
      </details>
    </section>
  )
}
