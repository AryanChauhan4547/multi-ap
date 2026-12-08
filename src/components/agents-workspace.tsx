'use client'

import { lazy, Suspense, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { AgentPermissionsCard } from '@/components/AgentPermissionsCard'
import { PaperclipPanel } from '@/components/paperclip-panel'
import { InlineAutoEnhance } from '@/components/prompt-intelligence/InlineAutoEnhance'
import { AgentActivityPulse } from '@/components/motion/ai-workflow/AgentActivityPulse'
import { SuccessCheckmarkDraw } from '@/components/motion/app-interactions/SuccessCheckmarkDraw'
import { ContextualPopoverMorph } from '@/components/motion/controls/ContextualPopoverMorph'
import { useMotion } from '@/providers/MotionProvider'

const LazyOrbitSystem3D = lazy(() =>
  import('@/components/motion/webgl/OrbitSystem3D').then((m) => ({
    default: m.OrbitSystem3D,
  })),
)
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  ChevronDown,
  ChevronUp,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'

export type AgentItem = {
  id: string
  name: string
  description: string | null
  systemPrompt: string
  category: string
  isDefault: boolean
  usageCount: number
}

const CATEGORIES = ['All', 'Coding', 'Writing', 'Analysis', 'Creative', 'Research', 'Custom'] as const

const PAPERCLIP_TASK_PLANNER = {
  name: 'Paperclip Task Planner',
  description: 'Turns rough product requests into clear, reviewable tasks ready to assign through Paperclip.',
  category: 'Custom',
  systemPrompt: `You are the Paperclip Task Planner for OmniAI Studio. Help the user turn a rough request into a practical task brief that a Paperclip agent can execute.

For each request:
1. Restate the intended outcome in one sentence.
2. Draft a concise task title and a specific description.
3. Define scope, deliverables, and measurable acceptance criteria.
4. Identify assumptions, dependencies, and risks. Ask only the smallest number of questions needed to unblock work; otherwise state reasonable assumptions.
5. Recommend an assignee only when the user has provided agent names, roles, or capabilities. Explain the match briefly. Never invent Paperclip agents or capabilities.
6. Include validation steps and ask the assigned agent to report what it actually verified.

Keep the brief focused and ready to paste into the Paperclip task form. Preserve the user's constraints, especially requests to avoid unrelated changes, protect existing work, or not modify files. Do not claim that you created a Paperclip task, inspected the app, changed code, or ran checks unless that happened in the current conversation. When the user asks to send the task, provide the final title and description for review before any external submission.`,
}

export function AgentsWorkspace({
  initialCustomAgents,
  defaultAgents,
}: {
  initialCustomAgents: AgentItem[]
  defaultAgents: AgentItem[]
}) {
  const { effectiveQuality } = useMotion()
  const isStaticMotion = effectiveQuality === 'static'
  const [customAgents, setCustomAgents] = useState<AgentItem[]>(initialCustomAgents)
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<string>('All')
  const tabListRef = useRef<HTMLDivElement>(null)
  const tabButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  const [pillStyle, setPillStyle] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  })

  useEffect(() => {
    const updatePill = () => {
      const btn = tabButtonRefs.current[category]
      const list = tabListRef.current
      if (!btn || !list) return
      const bRect = btn.getBoundingClientRect()
      const lRect = list.getBoundingClientRect()
      setPillStyle({
        left: bRect.left - lRect.left,
        width: bRect.width,
        ready: true,
      })
    }
    const raf = requestAnimationFrame(updatePill)
    window.addEventListener('resize', updatePill)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', updatePill)
    }
  }, [category])
  const [showCreate, setShowCreate] = useState(false)
  const [expandedId, setExpandedId] = useState<string | null>(null)

  // Create form
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [systemPrompt, setSystemPrompt] = useState('')
  const [agentCategory, setAgentCategory] = useState('Custom')
  const [busy, setBusy] = useState(false)
  const [deletingAgentId, setDeletingAgentId] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  const allAgents = useMemo(() => [...customAgents, ...defaultAgents], [customAgents, defaultAgents])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return allAgents.filter((agent) => {
      const matchesCat = category === 'All' || agent.category === category
      const matchesQuery =
        !q ||
        agent.name.toLowerCase().includes(q) ||
        (agent.description ?? '').toLowerCase().includes(q) ||
        agent.systemPrompt.toLowerCase().includes(q)
      return matchesCat && matchesQuery
    })
  }, [allAgents, category, query])

  async function handleCreate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!name.trim() || !systemPrompt.trim() || busy) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const r = await fetch('/api/experts', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim() || undefined,
          systemPrompt: systemPrompt.trim(),
          category: agentCategory,
        }),
      })
      const j = await r.json()
      if (!r.ok) throw new Error(j.error || 'Could not create agent.')
      const created: AgentItem = {
        id: j.expert.id,
        name: j.expert.name,
        description: j.expert.description,
        systemPrompt: j.expert.systemPrompt,
        category: j.expert.category ?? agentCategory,
        isDefault: false,
        usageCount: 0,
      }
      setCustomAgents((v) => [created, ...v])
      setName('')
      setDescription('')
      setSystemPrompt('')
      setAgentCategory('Custom')
      setShowCreate(false)
      setNotice(`Created "${created.name}". Launch it in chat anytime.`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Request failed.')
    } finally {
      setBusy(false)
    }
  }

  async function handleRemoveAgent(agent: AgentItem) {
    if (agent.isDefault || deletingAgentId) return
    if (!window.confirm(`Remove the custom agent “${agent.name}”? Existing chats will be kept.`)) return
    setDeletingAgentId(agent.id)
    setError('')
    setNotice('')
    try {
      const response = await fetch('/api/experts', {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: agent.id }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not remove this agent.')
      setCustomAgents((current) => current.filter((item) => item.id !== agent.id))
      if (expandedId === agent.id) setExpandedId(null)
      setNotice(`Removed “${agent.name}”. Existing chats were kept.`)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Request failed.')
    } finally {
      setDeletingAgentId(null)
    }
  }

  return (
    <div className="min-h-screen overflow-x-hidden bg-[var(--ds-bg)] text-[var(--ds-text)]">
      {/* Sticky Header */}
      <header className="sticky top-0 z-20 flex h-13 items-center justify-between gap-3 border-b border-[var(--ds-line)] bg-[var(--ds-bg)] px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href="/workspace"
            className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-[var(--omni-text-muted)] transition-colors hover:bg-[var(--omni-surface-2)] hover:text-[var(--omni-text)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Overview</span>
          </Link>
          <span className="h-4 w-px bg-[var(--omni-border-strong)]" aria-hidden="true" />
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--omni-section-accent-soft)] text-[var(--omni-section-accent)] ring-1 ring-inset ring-[var(--omni-section-accent)]/25">
              <Sparkles className="h-3.5 w-3.5" />
            </span>
            <h1 className="truncate text-sm font-semibold tracking-tight text-[var(--omni-text)]">AI Agents</h1>
            <span className="rounded-full bg-[var(--omni-section-accent-soft)] px-2 py-0.5 font-mono text-[11px] font-medium text-[var(--omni-section-accent)]">
              {allAgents.length}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowCreate((v) => !v)}
          className="omni-gradient-btn h-8 shrink-0 rounded-xl px-3 text-xs"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Create agent</span>
        </button>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <div
          data-motion-id="MOTION-000243"
          className="relative h-48 overflow-hidden rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] sm:h-52"
        >
          <Suspense fallback={null}>
            <LazyOrbitSystem3D
              intensity={0.85}
              className="absolute inset-0 h-full w-full min-h-0 rounded-none border-0 opacity-95"
            />
          </Suspense>
          <div className="pointer-events-none relative z-10 flex h-full items-end justify-between gap-3 px-4 pb-3">
            <div className="min-w-0 rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel)]/80 px-3 py-1.5 backdrop-blur-sm">
              <p className="truncate text-xs font-semibold tracking-tight text-[var(--ds-text)]">
                Autonomous Agent Constellation
              </p>
              <p className="truncate text-[11px] text-[var(--ds-text-2)]">
                {allAgents.length} specialists ready · drag to orbit
              </p>
            </div>
            <span className="hidden shrink-0 rounded-full border border-[var(--ds-line-strong)] bg-[var(--ds-panel)]/85 px-2.5 py-0.5 font-mono text-[10px] font-medium text-[var(--ds-text-2)] backdrop-blur-sm sm:inline-flex">
              {customAgents.length} custom · {defaultAgents.length} built-in
            </span>
          </div>
        </div>

        <PaperclipPanel />

        {/* Create Agent Form */}
        {showCreate && (
          <form onSubmit={handleCreate} className="omni-ambient-panel omni-animate-in-fast">
            <div className="omni-top-hairline" aria-hidden="true" />
            <div className="flex items-center justify-between border-b border-[var(--omni-border)] px-5 py-3.5">
              <h2 className="text-sm font-semibold text-[var(--omni-text)]">New custom agent</h2>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                aria-label="Close"
                className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--omni-text-muted)] hover:bg-[var(--omni-surface-2)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-4 p-5">
              <div className="grid gap-4 sm:grid-cols-3">
                <label className="block text-xs font-medium text-[var(--omni-text-muted)] sm:col-span-2">
                  Agent name
                  <input
                    required
                    maxLength={60}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Security Auditor"
                    className="omni-recessed-input mt-1.5 w-full rounded-xl px-3 py-2 text-sm"
                    disabled={busy}
                  />
                </label>
                <label className="block text-xs font-medium text-[var(--omni-text-muted)]">
                  Category
                  <select
                    value={agentCategory}
                    onChange={(e) => setAgentCategory(e.target.value)}
                    className="omni-recessed-input mt-1.5 w-full rounded-xl px-3 py-2 text-sm"
                    disabled={busy}
                  >
                    {CATEGORIES.filter((c) => c !== 'All').map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)]/60 p-3">
                <p className="text-xs text-[var(--omni-text-muted)]">
                  Want an agent designed for your Paperclip workflow?
                </p>
                <button
                  type="button"
                  className="omni-btn-secondary h-8 px-3 text-xs"
                  disabled={busy}
                  onClick={() => {
                    setName(PAPERCLIP_TASK_PLANNER.name)
                    setDescription(PAPERCLIP_TASK_PLANNER.description)
                    setSystemPrompt(PAPERCLIP_TASK_PLANNER.systemPrompt)
                    setAgentCategory(PAPERCLIP_TASK_PLANNER.category)
                    setNotice('Paperclip Task Planner instructions loaded. Review them and create the agent.')
                    setError('')
                  }}
                >
                  Load Paperclip Task Planner
                </button>
              </div>
              <label className="block text-xs font-medium text-[var(--omni-text-muted)]">
                Short description (optional)
                <input
                  maxLength={240}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="What this agent specializes in…"
                  className="omni-recessed-input mt-1.5 w-full rounded-xl px-3 py-2 text-sm"
                  disabled={busy}
                />
              </label>
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="agent-instructions" className="text-xs font-medium text-[var(--omni-text-muted)]">
                    System instructions
                  </label>
                  <div className="flex items-center gap-2">
                    <InlineAutoEnhance
                      value={systemPrompt}
                      onApply={setSystemPrompt}
                      workspace="agents"
                      compact
                      disabled={busy}
                    />
                    <span className="font-mono text-[11px] text-[var(--omni-text-subtle)]">
                      {systemPrompt.length.toLocaleString()} / 4,000
                    </span>
                  </div>
                </div>
                <textarea
                  id="agent-instructions"
                  required
                  maxLength={4000}
                  rows={4}
                  value={systemPrompt}
                  onChange={(e) => setSystemPrompt(e.target.value)}
                  placeholder="Define how this agent should reason, format outputs, and behave…"
                  className="omni-recessed-input mt-1.5 w-full resize-y rounded-xl p-3 text-sm leading-6"
                  disabled={busy}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-[var(--omni-border)] px-5 py-3.5">
              <button type="button" onClick={() => setShowCreate(false)} className="omni-btn-secondary h-8 px-3 text-xs">
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy || !name.trim() || !systemPrompt.trim()}
                className="omni-gradient-btn h-8 rounded-xl px-4 text-xs"
              >
                {busy ? 'Creating…' : 'Create agent'}
              </button>
            </div>
          </form>
        )}

        {notice && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-2.5 text-xs font-medium text-emerald-600 dark:text-emerald-300">
            <SuccessCheckmarkDraw visible />
            <p role="status">{notice}</p>
          </div>
        )}
        {error && (
          <p role="alert" className="rounded-xl border border-rose-500/25 bg-rose-500/10 px-4 py-2.5 text-xs font-medium text-rose-500">
            {error}
          </p>
        )}

        {/* Filter & Search Toolbar */}
        <div
          data-motion-id="MOTION-000188"
          className={`flex flex-col gap-3 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface)]/80 p-3 backdrop-blur-sm sm:flex-row sm:items-center sm:justify-between ${
            isStaticMotion ? '' : 'omni-section-settle'
          }`}
        >
          <div className="flex flex-wrap items-center gap-2">
            <span
              data-motion-id="MOTION-000189"
              className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300"
            >
              <span className="relative flex h-2 w-2" aria-hidden="true">
                {!isStaticMotion && (
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                )}
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
              </span>
              <span>Live</span>
            </span>
            <AgentActivityPulse active={!busy} label={`${filtered.length} ready`} />
            <ContextualPopoverMorph open={Boolean(query.trim())} origin="left" className="rounded-md border border-[var(--omni-border)] bg-[var(--omni-surface)] px-2 py-0.5 text-[11px] text-[var(--omni-text-muted)]">
              Filtered: {filtered.length} match{filtered.length === 1 ? '' : 'es'}
            </ContextualPopoverMorph>
          </div>
          <div
            ref={tabListRef}
            className="relative flex flex-wrap items-center gap-1 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)]/70 p-1"
            role="tablist"
            aria-label="Agent categories"
          >
            {pillStyle.ready && (
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute top-1 bottom-1 left-0 rounded-lg bg-[var(--omni-section-accent-soft)] ring-1 ring-inset ring-[var(--omni-section-accent)]/35 shadow-xs ${
                  isStaticMotion
                    ? ''
                    : 'transition-[transform,width] duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)]'
                }`}
                style={{
                  transform: `translate3d(${pillStyle.left}px, 0, 0)`,
                  width: `${pillStyle.width}px`,
                }}
              />
            )}
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                ref={(el) => {
                  tabButtonRefs.current[cat] = el
                }}
                type="button"
                role="tab"
                aria-selected={category === cat}
                onClick={() => setCategory(cat)}
                className={`relative z-10 rounded-lg px-3 py-1.5 text-xs font-medium ${
                  isStaticMotion
                    ? ''
                    : 'transition-[color,transform] duration-200 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-px active:scale-[0.95]'
                } ${
                  category === cat
                    ? 'text-[var(--omni-section-accent)]'
                    : 'text-[var(--omni-text-muted)] hover:text-[var(--omni-text)]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--omni-text-subtle)]" />
            <input
              type="search"
              aria-label="Search agents"
              placeholder="Search agents…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="omni-recessed-input omni-focus-sweep h-8 w-full rounded-xl pl-8 pr-3 text-xs transition-shadow duration-200"
            />
          </div>
        </div>

        {/* Agent Directory */}
        {filtered.length === 0 ? (
          <div className="omni-ambient-panel border-dashed p-12 text-center">
            <div className="omni-top-hairline" aria-hidden="true" />
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--omni-section-accent-soft)] text-[var(--omni-section-accent)]">
              <Bot className="h-5 w-5" />
            </div>
            <p className="mt-3 text-sm font-semibold text-[var(--omni-text)]">No matching agents</p>
            <p className="mt-1 text-xs text-[var(--omni-text-muted)]">
              Adjust your category filter or create a custom agent with tailored system instructions.
            </p>
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="omni-gradient-btn mt-4 h-8 rounded-xl px-3.5 text-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              Create custom agent
            </button>
          </div>
        ) : (
          <div className="grid gap-3.5 md:grid-cols-2">
            {filtered.map((agent, idx) => {
              const isExpanded = expandedId === agent.id
              return (
                <article
                  key={agent.id}
                  data-motion-id="MOTION-000190"
                  style={isStaticMotion ? undefined : { animationDelay: `${Math.min(idx, 10) * 35}ms` }}
                  className={`omni-tinted-card omni-card-interactive relative flex min-w-0 flex-col justify-between overflow-hidden p-5 ${
                    isStaticMotion
                      ? ''
                      : 'omni-card-stagger transition-[transform,box-shadow,border-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1 hover:border-[var(--omni-section-accent)]/50 hover:shadow-lg'
                  }`}
                >
                  {isExpanded && <div className="omni-top-hairline" aria-hidden="true" />}
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="truncate text-sm font-semibold tracking-tight text-[var(--omni-text)]">
                            {agent.name}
                          </h2>
                          <span className="omni-badge text-[10px]">{agent.category}</span>
                          {agent.isDefault ? (
                            <span className="rounded-full bg-[var(--omni-section-accent-soft)] px-2 py-0.5 text-[10px] font-medium text-[var(--omni-section-accent)]">
                              Built-in
                            </span>
                          ) : (
                            <span className="rounded-full border border-[var(--omni-border)] bg-[var(--omni-surface-2)] px-2 py-0.5 text-[10px] font-medium text-[var(--omni-text-muted)]">
                              Custom
                            </span>
                          )}
                        </div>
                        <p className="mt-1.5 text-xs leading-5 text-[var(--omni-text-muted)]">
                          {agent.description || 'Custom system instructions agent.'}
                        </p>
                      </div>
                      {!agent.isDefault && (
                        <button
                          type="button"
                          onClick={() => void handleRemoveAgent(agent)}
                          disabled={deletingAgentId !== null}
                          aria-label={`Remove ${agent.name}`}
                          title="Remove custom agent"
                          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--omni-border)] text-[var(--omni-text-muted)] transition-colors hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-400 disabled:cursor-wait disabled:opacity-50"
                        >
                          {deletingAgentId === agent.id ? (
                            <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-r-transparent" aria-hidden="true" />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                        </button>
                      )}
                    </div>

                    {isExpanded && (
                      <div className="mt-3 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)]/60 p-3">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--omni-section-accent)]">
                          System prompt
                        </p>
                        <p className="mt-1 whitespace-pre-wrap text-xs leading-5 text-[var(--omni-text-muted)]">
                          {agent.systemPrompt}
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-[var(--omni-border)] pt-3 text-xs">
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : agent.id)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[var(--omni-text-muted)] hover:text-[var(--omni-text)]"
                    >
                      {isExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                      {isExpanded ? 'Hide prompt' : 'Inspect prompt'}
                    </button>

                    <Link
                      href={`/workspace/chat?agentId=${encodeURIComponent(agent.id)}`}
                      className="inline-flex items-center gap-1 font-semibold text-[var(--omni-section-accent)] hover:underline"
                    >
                      Launch in Chat
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </article>
              )
            })}
          </div>
        )}
        <AgentPermissionsCard />
      </main>
    </div>
  )
}
