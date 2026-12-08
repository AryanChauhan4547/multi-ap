'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { FolderPlus, Loader2, X } from 'lucide-react'
import { InlineAutoEnhance } from '@/components/prompt-intelligence/InlineAutoEnhance'
import { useMotion } from '@/providers/MotionProvider'

export const PROJECT_COLORS = [
  { value: 'blue', label: 'Blue', dot: 'bg-blue-500' },
  { value: 'emerald', label: 'Emerald', dot: 'bg-emerald-500' },
  { value: 'amber', label: 'Amber', dot: 'bg-amber-500' },
  { value: 'violet', label: 'Violet', dot: 'bg-violet-500' },
  { value: 'rose', label: 'Rose', dot: 'bg-rose-500' },
  { value: 'cyan', label: 'Cyan', dot: 'bg-cyan-500' },
] as const

export function projectColorDot(color?: string | null) {
  return PROJECT_COLORS.find((c) => c.value === color)?.dot ?? 'bg-blue-500'
}

export function CreateProjectForm({
  onCreated,
  onCancel,
}: {
  onCreated?: (project: {
    id: string
    name: string
    description: string | null
    instructions: string | null
    color: string | null
    updatedAt: string
    _count: { conversations: number }
  }) => void
  onCancel?: () => void
}) {
  const router = useRouter()
  const { effectiveQuality } = useMotion()
  const isStaticMotion = effectiveQuality === 'static'
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [instructions, setInstructions] = useState('')
  const [color, setColor] = useState<string>('blue')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!name.trim() || busy) return
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim() || undefined,
          instructions: instructions.trim() || undefined,
          color,
        }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not create project.')
      setName('')
      setDescription('')
      setInstructions('')
      setColor('blue')
      if (onCreated && result.project) {
        onCreated({
          ...result.project,
          updatedAt: result.project.updatedAt ?? new Date().toISOString(),
          _count: result.project._count ?? { conversations: 0 },
        })
      }
      router.refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Request failed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form data-motion-id="MOTION-000247" onSubmit={handleSubmit} className="omni-card omni-animate-in-fast overflow-hidden">
      <div className="flex items-center justify-between border-b border-[var(--omni-border)] px-5 py-3.5">
        <div className="flex items-center gap-2">
          <FolderPlus className="h-4 w-4 text-[var(--omni-accent)]" />
          <h3 className="text-sm font-semibold tracking-tight text-[var(--omni-text)]">New project</h3>
        </div>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close new project form"
            className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--omni-text-muted)] hover:bg-[var(--omni-surface-2)] hover:text-[var(--omni-text)]"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="space-y-4 p-5">
        <div
          style={isStaticMotion ? undefined : { animationDelay: '0ms' }}
          className={`grid gap-4 sm:grid-cols-2 ${isStaticMotion ? '' : 'omni-card-stagger'}`}
        >
          <label className="block text-xs font-medium text-[var(--omni-text-muted)]">
            Project name
            <input
              aria-label="Project name"
              name="name"
              required
              maxLength={60}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Q4 Product Launch"
              className="omni-input mt-1.5"
              disabled={busy}
            />
          </label>
          <label className="block text-xs font-medium text-[var(--omni-text-muted)]">
            Description (optional)
            <input
              name="description"
              maxLength={240}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short summary of goals or scope"
              className="omni-input mt-1.5"
              disabled={busy}
            />
          </label>
        </div>

        <div
          style={isStaticMotion ? undefined : { animationDelay: '45ms' }}
          className={isStaticMotion ? undefined : 'omni-card-stagger'}
        >
          <span className="block text-xs font-medium text-[var(--omni-text-muted)]">Color tag</span>
          <div className="mt-2 flex flex-wrap gap-2">
            {PROJECT_COLORS.map((c) => (
              <button
                key={c.value}
                type="button"
                onClick={() => setColor(c.value)}
                aria-label={`Color ${c.label}`}
                aria-pressed={color === c.value}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  color === c.value
                    ? 'border-[var(--omni-accent)] bg-[var(--omni-accent-soft)] text-[var(--omni-text)]'
                    : 'border-[var(--omni-border)] bg-[var(--omni-surface-2)]/60 text-[var(--omni-text-muted)] hover:border-[var(--omni-border-strong)]'
                }`}
              >
                <span className={`h-2.5 w-2.5 rounded-full ${c.dot}`} />
                {c.label}
              </button>
            ))}
          </div>
        </div>

        <div
          style={isStaticMotion ? undefined : { animationDelay: '90ms' }}
          className={`space-y-2 ${isStaticMotion ? '' : 'omni-card-stagger'}`}
        >
          <label className="block text-xs font-medium text-[var(--omni-text-muted)]">
            System instructions (optional)
            <textarea
              name="instructions"
              maxLength={2000}
              rows={3}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Custom context, tone, or constraints applied to all chats in this project…"
              className="omni-input mt-1.5 resize-y leading-5"
              disabled={busy}
            />
          </label>
          <InlineAutoEnhance
            value={instructions}
            onApply={(next) => setInstructions(next.slice(0, 2000))}
            workspace="projects"
            maxLength={2000}
            context={
              name.trim()
                ? {
                    domainNotes: `Project: ${name.trim()}${description.trim() ? ` — ${description.trim()}` : ''}`,
                  }
                : undefined
            }
            disabled={busy}
            compact
          />
        </div>

        {error && (
          <p role="status" className="rounded-xl border border-rose-500/25 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-500">
            {error}
          </p>
        )}

        <div
          style={isStaticMotion ? undefined : { animationDelay: '135ms' }}
          className={`flex items-center justify-end gap-2 border-t border-[var(--omni-border)] pt-4 ${
            isStaticMotion ? '' : 'omni-card-stagger'
          }`}
        >
          {onCancel && (
            <button type="button" onClick={onCancel} disabled={busy} className="omni-btn-secondary h-9 px-3.5 text-xs">
              Cancel
            </button>
          )}
          <button
            type="submit"
            disabled={busy || !name.trim()}
            className={`omni-btn-primary inline-flex h-9 items-center justify-center gap-1.5 px-4 text-xs ${
              isStaticMotion
                ? ''
                : 'transition-[transform,box-shadow,background-color,padding] duration-200 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-0.5 hover:shadow-md active:translate-y-0 active:scale-[0.96] disabled:hover:translate-y-0'
            } ${busy ? 'px-5' : ''}`}
          >
            {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
            <span>{busy ? 'Creating…' : 'Create project'}</span>
          </button>
        </div>
      </div>
    </form>
  )
}
