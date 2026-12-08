'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { Brain, Plus, Trash2, Check, Pencil, Shield } from 'lucide-react'
import type { MemoryCategory, MemoryItem, UserMemoryStore } from '@/lib/ai-memory'

export function MemorySettingsCard() {
  const [store, setStore] = useState<UserMemoryStore>({ enabled: false, consentAt: null, items: [] })
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [newContent, setNewContent] = useState('')
  const [newCategory, setNewCategory] = useState<MemoryCategory>('preference')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editingText, setEditingText] = useState('')
  const [status, setStatus] = useState('')

  useEffect(() => {
    let active = true
    fetch('/api/memory', { cache: 'no-store' })
      .then((r) => r.json())
      .then((data) => {
        if (active && typeof data.enabled === 'boolean') setStore(data)
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [])

  async function toggleEnabled() {
    setBusy(true)
    setStatus('')
    try {
      const res = await fetch('/api/memory', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'toggle', enabled: !store.enabled }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Could not update memory setting.')
      setStore(data)
      setStatus(!store.enabled ? 'AI Memory enabled with your consent.' : 'AI Memory paused.')
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'Failed to update memory.')
    } finally {
      setBusy(false)
    }
  }

  async function addMemory(e: FormEvent) {
    e.preventDefault()
    if (!newContent.trim() || busy) return
    setBusy(true)
    setStatus('')
    try {
      const res = await fetch('/api/memory', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'add', content: newContent.trim(), category: newCategory }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Could not save memory.')
      setStore(data)
      setNewContent('')
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'Failed to add memory.')
    } finally {
      setBusy(false)
    }
  }

  async function saveEdit(item: MemoryItem) {
    if (!editingText.trim() || busy) return
    setBusy(true)
    try {
      const res = await fetch('/api/memory', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: item.id, content: editingText.trim(), category: item.category }),
      })
      const data = await res.json()
      if (res.ok) {
        setStore(data)
        setEditingId(null)
      }
    } finally {
      setBusy(false)
    }
  }

  async function deleteItem(id?: string, clearAll = false) {
    setBusy(true)
    try {
      const res = await fetch('/api/memory', {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(clearAll ? { clearAll: true } : { id }),
      })
      const data = await res.json()
      if (res.ok) setStore(data)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section data-motion-id="MOTION-000304" className="omni-card omni-section-settle space-y-5 p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--omni-border)] pb-4">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--omni-accent-soft)] text-[var(--omni-accent)]">
            <Brain className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-[var(--omni-text)]">Long-Term AI Memory</h2>
            <p className="mt-0.5 text-xs text-[var(--omni-text-muted)]">
              Remember your preferences and project context across chats. Strictly isolated to your account.
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={loading || busy}
          onClick={toggleEnabled}
          className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
            store.enabled
              ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/20'
              : 'border border-[var(--omni-border-strong)] bg-[var(--omni-surface-2)] text-[var(--omni-text)] hover:bg-[var(--omni-surface)]'
          }`}
        >
          {loading ? 'Loading…' : store.enabled ? 'Enabled' : 'Enable Memory'}
        </button>
      </div>

      <div className="flex items-start gap-2 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)]/60 px-3.5 py-2.5 text-[11px] leading-relaxed text-[var(--omni-text-muted)]">
        <Shield className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--omni-accent)]" />
        <span>
          Privacy: Memories are never shared across users or mixed with public web searches. You can edit or clear them anytime.
        </span>
      </div>

      {status && (
        <p className="text-xs text-[var(--omni-accent)]">{status}</p>
      )}

      {store.enabled && (
        <>
          <form onSubmit={addMemory} className="flex flex-wrap gap-2">
            <select
              aria-label="Memory category"
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value as MemoryCategory)}
              className="omni-input h-9 w-32 py-1.5 text-xs"
            >
              <option value="preference">Preference</option>
              <option value="fact">Fact</option>
              <option value="project">Project</option>
            </select>
            <input
              type="text"
              value={newContent}
              onChange={(e) => setNewContent(e.target.value)}
              placeholder="e.g., I prefer TypeScript and concise code examples"
              maxLength={500}
              className="omni-input h-9 min-w-[200px] flex-1 py-1.5 text-xs"
            />
            <button
              type="submit"
              disabled={busy || !newContent.trim()}
              className="omni-btn-primary h-9 px-3.5 text-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              Save
            </button>
          </form>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[var(--omni-text-muted)]">
                Saved memories ({store.items.length})
              </span>
              {store.items.length > 0 && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void deleteItem(undefined, true)}
                  className="text-xs text-rose-400 hover:underline disabled:opacity-50"
                >
                  Clear all
                </button>
              )}
            </div>

            {store.items.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[var(--omni-border)] p-4 text-center text-xs text-[var(--omni-text-muted)]">
                No memories saved yet. Add preferences or facts above.
              </p>
            ) : (
              <ul className="space-y-2">
                {store.items.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)]/40 px-3 py-2.5"
                  >
                    {editingId === item.id ? (
                      <div className="flex flex-1 items-center gap-2">
                        <input
                          type="text"
                          value={editingText}
                          onChange={(e) => setEditingText(e.target.value)}
                          className="flex-1 rounded-lg border border-[var(--omni-accent)] bg-[var(--omni-canvas)] px-2.5 py-1 text-xs text-[var(--omni-text)] outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => void saveEdit(item)}
                          className="rounded-md bg-[var(--omni-accent)] p-1.5 text-white"
                          title="Save"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="min-w-0 flex-1">
                          <span className="mr-2 rounded-md bg-[var(--omni-surface)] px-1.5 py-0.5 text-[10px] font-medium uppercase text-[var(--omni-text-muted)]">
                            {item.category}
                          </span>
                          <span className="text-xs text-[var(--omni-text)]">{item.content}</span>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => { setEditingId(item.id); setEditingText(item.content) }}
                            className="rounded-md p-1 text-[var(--omni-text-muted)] hover:text-[var(--omni-text)]"
                            title="Edit memory"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void deleteItem(item.id)}
                            className="rounded-md p-1 text-[var(--omni-text-muted)] hover:text-rose-400"
                            title="Delete memory"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </section>
  )
}
