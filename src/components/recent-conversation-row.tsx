'use client'

import { ArrowRight, Pencil, Trash2 } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { useMotion } from '@/providers/MotionProvider'

export function RecentConversationRow({ conversation, compact = false }: {
  conversation: { id: string; title: string; updatedAt: Date; modelName?: string | null }
  compact?: boolean
}) {
  const router = useRouter()
  const { effectiveQuality } = useMotion()
  const isStaticMotion = effectiveQuality === 'static'
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const [error, setError] = useState('')
  const { id, title, updatedAt, modelName } = conversation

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

  const actionClass =
    'grid h-7 w-7 shrink-0 cursor-pointer place-items-center rounded-md text-[var(--ds-text-3)] transition-colors duration-150 hover:bg-[var(--ds-hover)] hover:text-[var(--ds-text)] disabled:opacity-50'

  return (
    <div
      data-motion-id="MOTION-000246"
      className={`${compact ? 'rounded-md' : ''} ${
        isStaticMotion
          ? 'transition-colors duration-150 hover:bg-[var(--ds-hover)]'
          : 'transition-[transform,background-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:bg-[var(--ds-hover)] hover:shadow-[0_4px_14px_-6px_rgba(0,0,0,0.22)]'
      }`}
    >
      <div className="group flex min-w-0 items-center gap-2 px-3 sm:px-4">
        <Link
          href={`/workspace/chat?id=${encodeURIComponent(id)}`}
          title={title}
          className={`min-w-0 flex-1 truncate py-2.5 font-medium transition-colors ${
            compact ? 'px-1 text-xs text-[var(--ds-text-2)] hover:text-[var(--ds-text)]' : 'text-[13px] text-[var(--ds-text)]'
          }`}
        >
          {title}
        </Link>
        {!compact && modelName && (
          <span className="hidden max-w-[140px] shrink-0 items-center truncate rounded border border-[var(--ds-line)] bg-[var(--ds-panel-2)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--ds-text-2)] md:inline-flex">
            <span className="truncate">{modelName}</span>
          </span>
        )}
        {!compact && (
          <time className="hidden shrink-0 font-mono text-[11px] tabular-nums text-[var(--ds-text-3)] sm:inline-block">
            {new Date(updatedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
          </time>
        )}
        {!compact && (
          <Link
            href={`/workspace/chat?id=${encodeURIComponent(id)}`}
            className="hidden shrink-0 items-center gap-1 rounded-md border border-[var(--ds-line-strong)] bg-[var(--ds-panel)] px-2 py-0.5 text-[11px] font-medium text-[var(--ds-text)] opacity-0 transition-[opacity,transform,background-color,border-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-[var(--ds-text-3)] hover:bg-[var(--ds-panel-2)] sm:inline-flex sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
          >
            <span>Resume</span>
            <ArrowRight
              className={`h-2.5 w-2.5 ${
                isStaticMotion
                  ? ''
                  : 'transition-transform duration-200 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:translate-x-0.5'
              }`}
              aria-hidden="true"
            />
          </Link>
        )}
        <button
          type="button"
          className={`${actionClass} opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100`}
          disabled={busy}
          aria-label={`Rename ${title}`}
          title="Rename"
          onClick={() => {
            setDraft(title)
            setError('')
            setEditing(true)
          }}
        >
          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          className={`${actionClass} opacity-100 hover:bg-rose-500/10 hover:text-rose-600 dark:hover:bg-rose-500/15 dark:hover:text-rose-400 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100`}
          disabled={busy}
          aria-label={`Delete ${title}`}
          title="Delete"
          onClick={() => void change('DELETE')}
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
      {editing && (
        <form
          className="flex flex-wrap items-center gap-2 py-2"
          onSubmit={(event) => {
            event.preventDefault()
            void change('PATCH')
          }}
        >
          <input
            aria-label="Conversation title"
            autoFocus
            value={draft}
            maxLength={80}
            required
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                setEditing(false)
                setError('')
              }
            }}
            className="omni-input min-w-32 flex-1 py-1.5 text-xs"
          />
          <button type="submit" disabled={busy} className="omni-btn-primary h-8 px-3 text-xs">
            Save
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setEditing(false)
              setError('')
            }}
            className="omni-btn-secondary h-8 px-3 text-xs"
          >
            Cancel
          </button>
        </form>
      )}
      {error && (
        <p role="alert" className="px-2 pb-2 text-xs text-rose-500">
          {error}
        </p>
      )}
    </div>
  )
}
