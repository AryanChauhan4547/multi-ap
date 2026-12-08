'use client'

import { Suspense, lazy, useMemo, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  ArrowLeft,
  ArrowRight,
  FolderKanban,
  MessageSquare,
  Pin,
  Plus,
  Search,
  Settings,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import { CreateProjectForm, PROJECT_COLORS, projectColorDot } from '@/components/create-project-form'
import { OmniCanvasWorkspace } from '@/components/OmniCanvasWorkspace'
import { InlineAutoEnhance } from '@/components/prompt-intelligence/InlineAutoEnhance'
import type { TrailItem } from '@/components/motion/effects/PhotoTrail'
import { PerspectiveZoomTransition } from '@/components/motion/transitions/PerspectiveZoomTransition'
import { DepthTilesCarousel } from '@/components/motion/galleries/DepthTilesCarousel'
import { useMotion } from '@/providers/MotionProvider'
import { usePresenceState } from '@/lib/motion/presence'

const LazyPhotoTrail = lazy(() =>
  import('@/components/motion/effects/PhotoTrail').then((m) => ({ default: m.PhotoTrail })),
)
const LazyOpticalRefractionLens = lazy(() =>
  import('@/components/motion/webgl/OpticalRefractionLens').then((m) => ({
    default: m.OpticalRefractionLens,
  })),
)

const PROJECT_TRAIL_PALETTES: readonly [string, string][] = [
  ['#2563EB', '#1E3A8A'],
  ['#0D9488', '#115E59'],
  ['#7C3AED', '#4C1D95'],
  ['#D97706', '#78350F'],
  ['#0284C7', '#0C4A6E'],
  ['#16A34A', '#14532D'],
]

export type ProjectSummary = {
  id: string
  name: string
  description: string | null
  instructions: string | null
  color: string | null
  updatedAt: string
  _count: { conversations: number }
}

type ProjectDetail = {
  id: string
  name: string
  description: string | null
  instructions: string | null
  color: string | null
  createdAt: string
  updatedAt: string
  conversations: Array<{ id: string; title: string; pinned: boolean; updatedAt: string }>
}

export function ProjectsWorkspace({ initialProjects }: { initialProjects: ProjectSummary[] }) {
  const router = useRouter()
  const [projects, setProjects] = useState<ProjectSummary[]>(initialProjects)
  const [query, setQuery] = useState('')
  const [sortBy, setSortBy] = useState<'updated' | 'name' | 'chats'>('updated')
  const [showCreate, setShowCreate] = useState(initialProjects.length === 0)

  // Detail / Settings drawer state
  const { effectiveQuality } = useMotion()
  const isStaticMotion = effectiveQuality === 'static'
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [lastSelectedId, setLastSelectedId] = useState<string | null>(null)
  if (selectedId && selectedId !== lastSelectedId) {
    setLastSelectedId(selectedId)
  }
  const inspectorPresence = usePresenceState(Boolean(selectedId), 220)
  const activeInspectorId = selectedId ?? lastSelectedId
  const [detailTab, setDetailTab] = useState<'overview' | 'settings'>('overview')
  const [detail, setDetail] = useState<ProjectDetail | null>(null)
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [detailError, setDetailError] = useState('')

  // Edit state
  const [editName, setEditName] = useState('')
  const [editDescription, setEditDescription] = useState('')
  const [editInstructions, setEditInstructions] = useState('')
  const [editColor, setEditColor] = useState('blue')
  const [saving, setSaving] = useState(false)
  const [saveNotice, setSaveNotice] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)

  const totalThreads = useMemo(
    () => projects.reduce((sum, p) => sum + p._count.conversations, 0),
    [projects],
  )
  const instructedCount = useMemo(
    () => projects.filter((p) => Boolean(p.instructions?.trim())).length,
    [projects],
  )

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = q
      ? projects.filter(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            (p.description ?? '').toLowerCase().includes(q) ||
            (p.instructions ?? '').toLowerCase().includes(q),
        )
      : [...projects]

    if (sortBy === 'name') {
      list.sort((a, b) => a.name.localeCompare(b.name))
    } else if (sortBy === 'chats') {
      list.sort((a, b) => b._count.conversations - a._count.conversations)
    } else {
      list.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    }
    return list
  }, [projects, query, sortBy])

  async function openProject(project: ProjectSummary, tab: 'overview' | 'settings' = 'overview') {
    setSelectedId(project.id)
    setDetailTab(tab)
    setDetailError('')
    setSaveNotice('')
    setConfirmDelete(false)
    setEditName(project.name)
    setEditDescription(project.description ?? '')
    setEditInstructions(project.instructions ?? '')
    setEditColor(project.color ?? 'blue')
    setLoadingDetail(true)
    try {
      const response = await fetch(`/api/projects/${encodeURIComponent(project.id)}`, { cache: 'no-store' })
      const payload = await response.json()
      if (!response.ok) throw new Error(payload.error || 'Could not load project details.')
      setDetail(payload.project)
      setEditName(payload.project.name)
      setEditDescription(payload.project.description ?? '')
      setEditInstructions(payload.project.instructions ?? '')
      setEditColor(payload.project.color ?? 'blue')
    } catch (e) {
      setDetailError(e instanceof Error ? e.message : 'Could not load project details.')
    } finally {
      setLoadingDetail(false)
    }
  }

  async function saveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selectedId || !editName.trim() || saving) return
    setSaving(true)
    setSaveNotice('')
    setDetailError('')
    try {
      const response = await fetch(`/api/projects/${encodeURIComponent(selectedId)}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: editName.trim(),
          description: editDescription.trim(),
          instructions: editInstructions,
          color: editColor,
        }),
      })
      const payload = await response.json()
      if (!response.ok) throw new Error(payload.error || 'Could not update project.')
      setProjects((prev) =>
        prev.map((p) =>
          p.id === selectedId
            ? {
                ...p,
                name: editName.trim(),
                description: editDescription.trim() || null,
                instructions: editInstructions || null,
                color: editColor,
                updatedAt: new Date().toISOString(),
              }
            : p,
        ),
      )
      setDetail((prev) =>
        prev
          ? {
              ...prev,
              name: editName.trim(),
              description: editDescription.trim() || null,
              instructions: editInstructions || null,
              color: editColor,
            }
          : null,
      )
      setSaveNotice('Project settings saved.')
      router.refresh()
    } catch (e) {
      setDetailError(e instanceof Error ? e.message : 'Could not update project.')
    } finally {
      setSaving(false)
    }
  }

  async function deleteProject() {
    if (!selectedId || saving) return
    setSaving(true)
    setDetailError('')
    try {
      const response = await fetch(`/api/projects/${encodeURIComponent(selectedId)}`, { method: 'DELETE' })
      const payload = await response.json()
      if (!response.ok) throw new Error(payload.error || 'Could not delete project.')
      setProjects((prev) => prev.filter((p) => p.id !== selectedId))
      setSelectedId(null)
      setDetail(null)
      router.refresh()
    } catch (e) {
      setDetailError(e instanceof Error ? e.message : 'Could not delete project.')
    } finally {
      setSaving(false)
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
              <FolderKanban className="h-3.5 w-3.5" />
            </span>
            <h1 className="truncate text-sm font-semibold tracking-tight text-[var(--omni-text)]">Projects</h1>
            <span className="rounded-full bg-[var(--omni-section-accent-soft)] px-2 py-0.5 font-mono text-[11px] font-medium text-[var(--omni-section-accent)]">
              {projects.length}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowCreate((v) => !v)}
          className="omni-gradient-btn h-8 shrink-0 rounded-xl px-3 text-xs"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>New project</span>
        </button>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <div
          data-motion-id="MOTION-000240"
          className="relative h-36 overflow-hidden rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] sm:h-40"
        >
          <Suspense fallback={null}>
            <LazyOpticalRefractionLens
              intensity={0.95}
              className="absolute inset-0 h-full w-full min-h-0 rounded-none border-0 opacity-95"
            />
          </Suspense>
          <div className="pointer-events-none relative z-10 flex h-full items-end justify-between gap-3 px-4 pb-3">
            <div className="min-w-0 rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel)]/85 px-3 py-1.5 backdrop-blur-sm">
              <p className="truncate text-xs font-semibold tracking-tight text-[var(--ds-text)]">
                Project Workspaces
              </p>
              <p className="truncate text-[11px] text-[var(--ds-text-2)]">
                Shared system instructions, pinned context, and multi-thread organization
              </p>
            </div>
            <span className="hidden shrink-0 rounded-full border border-[var(--ds-line-strong)] bg-[var(--ds-panel)]/85 px-2.5 py-0.5 font-mono text-[10px] font-medium text-[var(--ds-text-2)] backdrop-blur-sm sm:inline-flex">
              {projects.length} active
            </span>
          </div>
        </div>

        {showCreate && (
          <CreateProjectForm
            onCreated={(created) => {
              setProjects((prev) => [created, ...prev])
              setShowCreate(false)
            }}
            onCancel={projects.length > 0 ? () => setShowCreate(false) : undefined}
          />
        )}

        {/* Workspace Summary & Filter Bar */}
        {projects.length > 0 && (
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <div className="omni-tinted-card inline-flex items-center gap-2 px-3 py-1.5 text-xs">
                <span className="h-2 w-2 rounded-full bg-[var(--omni-section-accent)]" />
                <span className="font-semibold text-[var(--omni-text)]">{projects.length}</span>
                <span className="text-[var(--omni-text-muted)]">Workspaces</span>
              </div>
              <div className="omni-tinted-card inline-flex items-center gap-2 px-3 py-1.5 text-xs">
                <MessageSquare className="h-3.5 w-3.5 text-[var(--omni-section-accent)]" />
                <span className="font-semibold text-[var(--omni-text)]">{totalThreads}</span>
                <span className="text-[var(--omni-text-muted)]">Linked Threads</span>
              </div>
              <div className="omni-tinted-card inline-flex items-center gap-2 px-3 py-1.5 text-xs">
                <Sparkles className="h-3.5 w-3.5 text-[var(--omni-section-accent)]" />
                <span className="font-semibold text-[var(--omni-text)]">{instructedCount}</span>
                <span className="text-[var(--omni-text-muted)]">With System Context</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative min-w-[210px] flex-1 sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--omni-text-subtle)]" />
                <input
                  type="search"
                  aria-label="Search projects"
                  placeholder="Search projects…"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  className="omni-recessed-input h-9 w-full rounded-xl pl-9 pr-3 text-xs"
                />
              </div>

              <select
                id="project-sort"
                aria-label="Sort projects"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'updated' | 'name' | 'chats')}
                className="omni-recessed-input h-9 w-auto rounded-xl px-3 py-1 text-xs"
              >
                <option value="updated">Recently updated</option>
                <option value="name">Name (A–Z)</option>
                <option value="chats">Most chats</option>
              </select>
            </div>
          </div>
        )}

        <div className={inspectorPresence.rendered ? 'grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_400px]' : ''}>
          {/* Project List */}
          <div className="min-w-0">
            {projects.length === 0 ? (
              <div className="omni-ambient-panel border-dashed p-12 text-center">
                <div className="omni-top-hairline" aria-hidden="true" />
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--omni-section-accent-soft)] text-[var(--omni-section-accent)]">
                  <FolderKanban className="h-6 w-6" />
                </div>
                <h2 className="mt-4 text-base font-semibold text-[var(--omni-text)]">No projects created yet</h2>
                <p className="mx-auto mt-1.5 max-w-sm text-xs leading-5 text-[var(--omni-text-muted)]">
                  Group related chats, shared documents, and persistent system instructions into isolated workspaces.
                </p>
                <button
                  type="button"
                  onClick={() => setShowCreate(true)}
                  className="omni-gradient-btn mt-5 h-9 rounded-xl px-4 text-xs"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Create your first project
                </button>
              </div>
            ) : filtered.length === 0 ? (
              <div className="omni-card p-10 text-center">
                <p className="text-sm font-medium text-[var(--omni-text)]">No matching projects</p>
                <p className="mt-1 text-xs text-[var(--omni-text-muted)]">Try a different search term.</p>
              </div>
            ) : (
              <div
                data-motion-id="MOTION-000180"
                className={`grid gap-3.5 ${
                  inspectorPresence.rendered ? 'sm:grid-cols-1 xl:grid-cols-2' : 'sm:grid-cols-2 lg:grid-cols-3'
                }`}
              >
                {filtered.map((project, idx) => {
                  const isSelected = selectedId === project.id
                  return (
                    <article
                      key={project.id}
                      data-motion-id="MOTION-000181"
                      style={isStaticMotion ? undefined : { animationDelay: `${Math.min(idx, 10) * 35}ms` }}
                      className={`group omni-tinted-card omni-card-interactive relative flex flex-col justify-between overflow-hidden p-5 ${
                        isStaticMotion
                          ? ''
                          : 'omni-card-stagger transition-[transform,box-shadow,border-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:border-[var(--omni-section-accent)]/60 hover:shadow-md'
                      } ${
                        isSelected
                          ? 'border-[var(--omni-section-accent)] ring-2 ring-[var(--omni-section-accent-soft)]'
                          : ''
                      }`}
                    >
                      <div
                        aria-hidden="true"
                        className={`pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[var(--omni-section-accent)] to-transparent transition-opacity duration-200 ${
                          isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-80'
                        }`}
                      />
                      {isSelected && <div className="omni-top-hairline" aria-hidden="true" />}
                      <div onClick={() => void openProject(project, 'overview')} className="cursor-pointer">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${projectColorDot(project.color)}`} />
                            <h3 className="truncate text-sm font-semibold tracking-tight text-[var(--omni-text)]">
                              {project.name}
                            </h3>
                          </div>
                          <span className="shrink-0 rounded-full bg-[var(--omni-surface-2)] px-2 py-0.5 font-mono text-[11px] text-[var(--omni-text-muted)]">
                            {project._count.conversations} chat{project._count.conversations !== 1 ? 's' : ''}
                          </span>
                        </div>

                        <p className="mt-2 line-clamp-2 text-xs leading-5 text-[var(--omni-text-muted)]">
                          {project.description || 'No description provided.'}
                        </p>

                        {project.instructions && (
                          <div className="mt-3 rounded-lg border border-[var(--omni-border)] bg-[var(--omni-surface-2)]/60 px-3 py-2 text-[11px] text-[var(--omni-text-muted)]">
                            <span className="font-semibold text-[var(--omni-section-accent)]">System Context: </span>
                            <span className="line-clamp-1">{project.instructions}</span>
                          </div>
                        )}
                      </div>

                      <div className="mt-4 flex items-center justify-between border-t border-[var(--omni-border)] pt-3 text-xs">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void openProject(project, 'overview')}
                            className="rounded-lg px-2 py-1 text-xs font-medium text-[var(--omni-text-muted)] transition-colors hover:bg-[var(--omni-surface-2)] hover:text-[var(--omni-text)]"
                          >
                            Inspector
                          </button>
                          <button
                            type="button"
                            onClick={() => void openProject(project, 'settings')}
                            aria-label={`Settings for ${project.name}`}
                            className="rounded-lg p-1.5 text-[var(--omni-text-muted)] transition-colors hover:bg-[var(--omni-surface-2)] hover:text-[var(--omni-text)]"
                          >
                            <Settings className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <Link
                          href={`/workspace/chat?projectId=${encodeURIComponent(project.id)}`}
                          className="inline-flex items-center gap-1 font-semibold text-[var(--omni-section-accent)] hover:underline"
                        >
                          Open in Chat
                          <ArrowRight className="h-3 w-3" />
                        </Link>
                      </div>
                    </article>
                  )
                })}
              </div>
            )}
          </div>

          {/* Right Detail & Settings Inspector */}
          {inspectorPresence.rendered && activeInspectorId && (
            <div
              data-motion-id="MOTION-000182"
              className={`sticky top-20 ${
                isStaticMotion
                  ? ''
                  : 'transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]'
              } ${
                inspectorPresence.phase === 'entered'
                  ? 'translate-x-0 scale-100 opacity-100'
                  : 'translate-x-4 scale-[0.98] opacity-0'
              }`}
            >
            <PerspectiveZoomTransition activeKey={activeInspectorId}>
              <aside className="omni-ambient-panel">
              <div className="omni-top-hairline" aria-hidden="true" />
              <div className="flex items-center justify-between border-b border-[var(--omni-border)] px-4 py-3">
                <div className="flex min-w-0 items-center gap-2">
                  <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${projectColorDot(detail?.color ?? editColor)}`} />
                  <h2 className="truncate text-sm font-semibold text-[var(--omni-text)]">
                    {detail?.name ?? editName}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedId(null)}
                  aria-label="Close project details"
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--omni-text-muted)] hover:bg-[var(--omni-surface-2)] hover:text-[var(--omni-text)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Tabs */}
              <div className="flex gap-4 border-b border-[var(--omni-border)] bg-[var(--omni-surface-2)]/40 px-4 pt-2">
                <button
                  type="button"
                  onClick={() => setDetailTab('overview')}
                  className={`border-b-2 pb-2 text-xs font-medium transition-colors ${
                    detailTab === 'overview'
                      ? 'border-[var(--omni-section-accent)] text-[var(--omni-section-accent)]'
                      : 'border-transparent text-[var(--omni-text-muted)] hover:text-[var(--omni-text)]'
                  }`}
                >
                  Conversations
                </button>
                <button
                  type="button"
                  onClick={() => setDetailTab('settings')}
                  className={`border-b-2 pb-2 text-xs font-medium transition-colors ${
                    detailTab === 'settings'
                      ? 'border-[var(--omni-section-accent)] text-[var(--omni-section-accent)]'
                      : 'border-transparent text-[var(--omni-text-muted)] hover:text-[var(--omni-text)]'
                  }`}
                >
                  Settings
                </button>
              </div>

              <div className="p-4">
                {detailError && (
                  <p role="alert" className="mb-3 rounded-lg border border-rose-500/25 bg-rose-500/10 p-2.5 text-xs text-rose-500">
                    {detailError}
                  </p>
                )}

                {detailTab === 'overview' ? (
                  loadingDetail ? (
                    <div className="space-y-2.5">
                      {[1, 2, 3].map((i) => (
                        <div key={i} className="omni-skeleton h-10 rounded-lg" />
                      ))}
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {detail?.instructions && (
                        <div className="rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)]/50 p-3">
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--omni-section-accent)]">
                            System instructions
                          </p>
                          <p className="mt-1 whitespace-pre-wrap text-xs leading-5 text-[var(--omni-text-muted)]">
                            {detail.instructions}
                          </p>
                        </div>
                      )}

                      <div>
                        <div className="mb-2 flex items-center justify-between">
                          <p className="text-xs font-semibold text-[var(--omni-text)]">
                            Threads ({detail?.conversations.length ?? 0})
                          </p>
                          <Link
                            href={`/workspace/chat?projectId=${encodeURIComponent(activeInspectorId)}`}
                            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--omni-section-accent)] hover:underline"
                          >
                            <Plus className="h-3 w-3" />
                            New thread
                          </Link>
                        </div>

                        {detail?.conversations.length ? (
                          <ul className="max-h-72 divide-y divide-[var(--omni-border)] overflow-y-auto rounded-xl border border-[var(--omni-border)]">
                            {detail.conversations.map((c) => (
                              <li key={c.id}>
                                <Link
                                  href={`/workspace/chat?id=${encodeURIComponent(c.id)}`}
                                  className="flex items-center justify-between gap-2 px-3 py-2.5 text-xs transition-colors hover:bg-[var(--omni-surface-2)]"
                                >
                                  <span className="flex min-w-0 items-center gap-2 font-medium text-[var(--omni-text)]">
                                    {c.pinned && <Pin className="h-3 w-3 shrink-0 text-[var(--omni-section-accent)]" />}
                                    <span className="truncate">{c.title}</span>
                                  </span>
                                  <span className="shrink-0 font-mono text-[10px] text-[var(--omni-text-subtle)]">
                                    {new Date(c.updatedAt).toLocaleDateString()}
                                  </span>
                                </Link>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <div className="rounded-xl border border-dashed border-[var(--omni-border)] py-8 text-center">
                            <MessageSquare className="mx-auto h-5 w-5 text-[var(--omni-text-subtle)]" />
                            <p className="mt-2 text-xs text-[var(--omni-text-muted)]">
                              No conversations in this project yet.
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  )
                ) : (
                  <form onSubmit={saveSettings} className="space-y-3.5">
                    <label className="block text-xs font-medium text-[var(--omni-text-muted)]">
                      Name
                      <input
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        required
                        maxLength={60}
                        className="omni-recessed-input mt-1 h-9 w-full rounded-xl px-3 text-xs"
                        disabled={saving}
                      />
                    </label>
                    <label className="block text-xs font-medium text-[var(--omni-text-muted)]">
                      Description
                      <input
                        value={editDescription}
                        onChange={(e) => setEditDescription(e.target.value)}
                        maxLength={240}
                        className="omni-recessed-input mt-1 h-9 w-full rounded-xl px-3 text-xs"
                        disabled={saving}
                      />
                    </label>
                    <div>
                      <span className="block text-xs font-medium text-[var(--omni-text-muted)]">Color</span>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {PROJECT_COLORS.map((c) => (
                          <button
                            key={c.value}
                            type="button"
                            onClick={() => setEditColor(c.value)}
                            aria-label={`Color ${c.label}`}
                            className={`flex h-7 w-7 items-center justify-center rounded-lg border transition-colors ${
                              editColor === c.value
                                ? 'border-[var(--omni-section-accent)] bg-[var(--omni-section-accent-soft)]'
                                : 'border-[var(--omni-border)] hover:border-[var(--omni-border-strong)]'
                            }`}
                          >
                            <span className={`h-3 w-3 rounded-full ${c.dot}`} />
                          </button>
                        ))}
                      </div>
                    </div>
                    <label className="block text-xs font-medium text-[var(--omni-text-muted)]">
                      System instructions
                      <textarea
                        value={editInstructions}
                        onChange={(e) => setEditInstructions(e.target.value)}
                        maxLength={2000}
                        rows={4}
                        className="omni-recessed-input mt-1 w-full resize-y rounded-xl p-3 text-xs leading-5"
                        disabled={saving}
                      />
                    </label>
                    <InlineAutoEnhance
                      value={editInstructions}
                      onApply={(next) => setEditInstructions(next.slice(0, 2000))}
                      workspace="projects"
                      maxLength={2000}
                      context={
                        editName.trim()
                          ? {
                              domainNotes: `Project: ${editName.trim()}${editDescription.trim() ? ` — ${editDescription.trim()}` : ''}`,
                            }
                          : undefined
                      }
                      disabled={saving}
                      compact
                    />

                    {saveNotice && (
                      <p role="status" className="text-xs font-medium text-[var(--omni-section-accent)]">
                        {saveNotice}
                      </p>
                    )}

                    <div className="flex items-center justify-between border-t border-[var(--omni-border)] pt-3">
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(true)}
                        disabled={saving}
                        className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-rose-500 hover:bg-rose-500/10"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </button>
                      <button
                        type="submit"
                        disabled={saving || !editName.trim()}
                        className="omni-gradient-btn h-8 rounded-xl px-3.5 text-xs"
                      >
                        {saving ? 'Saving…' : 'Save changes'}
                      </button>
                    </div>

                    {confirmDelete && (
                      <div className="rounded-xl border border-rose-500/25 bg-rose-500/5 p-3 text-xs">
                        <p className="text-[var(--omni-text)]">
                          Delete <strong>{editName}</strong>? Linked conversations will remain in your history.
                        </p>
                        <div className="mt-2.5 flex gap-2">
                          <button
                            type="button"
                            onClick={() => void deleteProject()}
                            disabled={saving}
                            className="rounded-lg bg-rose-500 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-600"
                          >
                            Confirm delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDelete(false)}
                            disabled={saving}
                            className="omni-btn-secondary h-7 px-3 text-xs"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </form>
                )}
              </div>
            </aside>
            </PerspectiveZoomTransition>
            </div>
          )}
        </div>
        {(selectedId || projects[0]?.id) && (
          <OmniCanvasWorkspace
            projectId={selectedId ?? projects[0].id}
            projectName={projects.find((p) => p.id === (selectedId ?? projects[0].id))?.name ?? 'Project'}
          />
        )}

        <section aria-label="Interactive Project Showcase" className="mt-6 grid gap-4 lg:grid-cols-2">
          <Suspense fallback={null}>
            <LazyPhotoTrail
              heightClassName="min-h-[190px]"
              items={
                projects.length > 0
                  ? projects.slice(0, 6).map((p, idx): TrailItem => ({
                      id: p.id,
                      title: p.name,
                      tag: `${p._count.conversations} thread${p._count.conversations === 1 ? '' : 's'}`,
                      palette: PROJECT_TRAIL_PALETTES[idx % PROJECT_TRAIL_PALETTES.length]!,
                    }))
                  : undefined
              }
            />
          </Suspense>
          <DepthTilesCarousel
            items={
              projects.length > 0
                ? projects.slice(0, 4).map((p) => ({
                    id: p.id,
                    title: p.name,
                    subtitle: p.description ?? `${p._count.conversations} workspace threads`,
                  }))
                : [
                    { id: 'proj-default-1', title: 'Workspace Architecture', subtitle: 'Shared system prompts and curated thread collections' },
                    { id: 'proj-default-2', title: 'Research Synthesis', subtitle: 'Cross-referenced briefs and canvas documents' },
                  ]
            }
          />
        </section>
      </main>
    </div>
  )
}
