'use client'

import { PencilSquareIcon, TrashIcon } from '@heroicons/react/24/outline'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'

export function RecentConversationRow({ conversation, compact = false }: {
  conversation: { id: string; title: string; updatedAt: Date }
  compact?: boolean
}) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const [error, setError] = useState('')
  const { id, title, updatedAt } = conversation

  async function change(method: 'PATCH' | 'DELETE') {
    if (busy) return
    const nextTitle = method === 'PATCH' ? draft.trim() : undefined
    if (method === 'PATCH') {
      if (nextTitle === title) {
        setEditing(false)
        return
      }
      if (!nextTitle || nextTitle.length > 80) {
        setError('Enter a title from 1 to 80 characters.')
        return
      }
    } else if (!window.confirm(`Delete “${title}” from your chat history?`)) return

    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/conversations', {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, title: nextTitle }),
      })
      if (!response.ok) {
        const result = await response.json().catch(() => null)
        throw new Error(result?.error ?? 'Could not update this conversation.')
      }
      setEditing(false)
      router.refresh()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not update this conversation.')
    } finally {
      setBusy(false)
    }
  }

  const actionClass = 'grid size-8 shrink-0 place-items-center rounded-md text-text-secondary hover:bg-primary/10 hover:text-foreground disabled:opacity-50'
  return (
    <div className={compact ? 'rounded-lg hover:bg-background' : 'py-1'}>
      <div className="flex min-w-0 items-center gap-1">
        <Link href={`/workspace/chat?id=${encodeURIComponent(id)}`} title={title}
          className={`min-w-0 flex-1 truncate py-2 hover:text-primary ${compact ? 'px-3 text-xs text-text-secondary' : 'text-sm'}`}>
          {title}
        </Link>
        {!compact && <time className="hidden shrink-0 px-2 text-xs text-text-secondary sm:block">{new Date(updatedAt).toLocaleDateString()}</time>}
        <button type="button" className={actionClass} disabled={busy} aria-label={`Rename ${title}`} title="Rename" onClick={() => { setDraft(title); setError(''); setEditing(true) }}>
          <PencilSquareIcon className="size-4" aria-hidden="true" />
        </button>
        <button type="button" className={`${actionClass} hover:text-red-400`} disabled={busy} aria-label={`Delete ${title}`} title="Delete" onClick={() => void change('DELETE')}>
          <TrashIcon className="size-4" aria-hidden="true" />
        </button>
      </div>
      {editing && (
        <form className="flex flex-wrap items-center gap-2 py-2" onSubmit={(event) => { event.preventDefault(); void change('PATCH') }}>
          <input aria-label="Conversation title" autoFocus value={draft} maxLength={80} required
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => { if (event.key === 'Escape') { setEditing(false); setError('') } }}
            className="min-w-32 flex-1 rounded-md border border-border bg-background px-3 py-2 text-sm" />
          <button type="submit" disabled={busy} className="rounded-md bg-primary px-3 py-2 text-sm text-white disabled:opacity-50">Save</button>
          <button type="button" disabled={busy} onClick={() => { setEditing(false); setError('') }} className="px-2 py-2 text-sm text-text-secondary">Cancel</button>
        </form>
      )}
      {error && <p role="alert" className="px-2 pb-2 text-xs text-red-400">{error}</p>}
    </div>
  )
}
