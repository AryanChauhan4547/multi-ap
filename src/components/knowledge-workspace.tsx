'use client'

import { useEffect, useMemo, useState, type FormEvent, lazy, Suspense } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { KnowledgeRagPanel } from '@/components/KnowledgeRagPanel'
import { DataFlowParticles } from '@/components/motion/app-interactions/DataFlowParticles'
import { SkeletonToContent } from '@/components/motion/app-interactions/SkeletonToContent'
import { ExpandableDetailMorph } from '@/components/motion/app-interactions/ExpandableDetailMorph'
import { useMotion } from '@/providers/MotionProvider'

const ProceduralInkDiffusion = lazy(() =>
  import('@/components/motion/webgl/ProceduralInkDiffusion').then((m) => ({ default: m.ProceduralInkDiffusion })),
)
const BioluminescentKnowledgeLoom = lazy(() =>
  import('@/components/motion/webgl/BioluminescentKnowledgeLoom').then((m) => ({
    default: m.BioluminescentKnowledgeLoom,
  })),
)
import {
  ArrowLeft,
  CheckCircle2,
  Database,
  FileText,
  FileUp,
  Layers,
  Plus,
  Search,
  Settings,
  Trash2,
  X,
} from 'lucide-react'

export type KnowledgeBaseItem = {
  id: string
  name: string
  description: string | null
  embeddingModel?: string
  chunkSize?: number
  chunkOverlap?: number
  updatedAt: string
  _count: { documents: number }
}

type KnowledgeDoc = {
  id: string
  title: string
  fileName: string | null
  fileType: string | null
  fileSize: number | null
  status: string
  createdAt: string
}

type BaseDetail = KnowledgeBaseItem & {
  documents: KnowledgeDoc[]
}

function formatBytes(bytes: number | null) {
  if (!bytes) return '—'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function KnowledgeWorkspace({ initialBases }: { initialBases: KnowledgeBaseItem[] }) {
  const router = useRouter()
  const { effectiveQuality } = useMotion()
  const isStaticMotion = effectiveQuality === 'static'
  const [bases, setBases] = useState<KnowledgeBaseItem[]>(initialBases)
  const [isDragOver, setIsDragOver] = useState(false)
  const [query, setQuery] = useState('')
  const [showCreate, setShowCreate] = useState(initialBases.length === 0)
  const [selectedId, setSelectedId] = useState<string | null>(initialBases[0]?.id ?? null)
  const [detail, setDetail] = useState<BaseDetail | null>(null)
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [tab, setTab] = useState<'documents' | 'settings'>('documents')

  // Create form
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  // Settings form
  const [editName, setEditName] = useState('')
  const [editDescription, setEditDescription] = useState('')
  const [editChunkSize, setEditChunkSize] = useState(1000)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [metaOpen, setMetaOpen] = useState(false)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return bases
    return bases.filter(
      (b) =>
        b.name.toLowerCase().includes(q) ||
        (b.description ?? '').toLowerCase().includes(q),
    )
  }, [bases, query])

  async function refreshDetail(baseId: string) {
    try {
      const r = await fetch(`/api/knowledge/${encodeURIComponent(baseId)}`, { cache: 'no-store' })
      const j = await r.json()
      if (!r.ok) throw new Error(j.error || 'Could not load knowledge base.')
      setDetail(j)
      setEditName(j.name)
      setEditDescription(j.description ?? '')
      setEditChunkSize(j.chunkSize ?? 1000)
      setBases((prev) =>
        prev.map((b) =>
          b.id === baseId
            ? { ...b, _count: { documents: j._count?.documents ?? j.documents?.length ?? b._count.documents } }
            : b,
        ),
      )
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load knowledge base.')
    } finally {
      setLoadingDetail(false)
    }
  }

  useEffect(() => {
    if (!selectedId) return
    const controller = new AbortController()
    fetch(`/api/knowledge/${encodeURIComponent(selectedId)}`, {
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(async (r) => {
        const j = await r.json()
        if (!r.ok) throw new Error(j.error || 'Could not load knowledge base.')
        return j
      })
      .then((j) => {
        setDetail(j)
        setEditName(j.name)
        setEditDescription(j.description ?? '')
        setEditChunkSize(j.chunkSize ?? 1000)
        setError('')
      })
      .catch((e) => {
        if (!controller.signal.aborted) {
          setError(e instanceof Error ? e.message : 'Could not load knowledge base.')
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingDetail(false)
      })
    return () => controller.abort()
  }, [selectedId])

  async function handleCreate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!name.trim() || busy) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const r = await fetch('/api/knowledge', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim() || undefined,
        }),
      })
      const j = await r.json()
      if (!r.ok) throw new Error(j.error || 'Could not create knowledge base.')
      const created: KnowledgeBaseItem = {
        ...j,
        updatedAt: j.updatedAt ?? new Date().toISOString(),
        _count: j._count ?? { documents: 0 },
      }
      setBases((v) => [created, ...v])
      setName('')
      setDescription('')
      setShowCreate(false)
      setSelectedId(created.id)
      setNotice(`Created "${created.name}".`)
      router.refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Request failed.')
    } finally {
      setBusy(false)
    }
  }

  async function handleUpload(file: File | undefined) {
    if (!file || !selectedId || busy) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const content = await file.text()
      const r = await fetch(`/api/knowledge/${encodeURIComponent(selectedId)}/documents`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ title: file.name, content }),
      })
      const j = await r.json()
      if (!r.ok) throw new Error(j.error || 'Upload failed.')
      setBases((prev) =>
        prev.map((b) =>
          b.id === selectedId ? { ...b, _count: { documents: b._count.documents + 1 } } : b,
        ),
      )
      setNotice(`Saved "${file.name}" to your knowledge base.`)
      await refreshDetail(selectedId)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Upload failed.')
    } finally {
      setBusy(false)
    }
  }

  async function handleSaveSettings(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!selectedId || !editName.trim() || busy) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const r = await fetch(`/api/knowledge/${encodeURIComponent(selectedId)}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: editName.trim(),
          description: editDescription.trim(),
          chunkSize: editChunkSize,
        }),
      })
      const j = await r.json()
      if (!r.ok) throw new Error(j.error || 'Could not update knowledge base.')
      setBases((prev) =>
        prev.map((b) =>
          b.id === selectedId
            ? { ...b, name: editName.trim(), description: editDescription.trim() || null }
            : b,
        ),
      )
      setDetail((prev) =>
        prev
          ? { ...prev, name: editName.trim(), description: editDescription.trim() || null, chunkSize: editChunkSize }
          : null,
      )
      setNotice('Knowledge base settings updated.')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update knowledge base.')
    } finally {
      setBusy(false)
    }
  }

  async function handleDeleteBase() {
    if (!selectedId || busy) return
    setBusy(true)
    setError('')
    try {
      const r = await fetch(`/api/knowledge/${encodeURIComponent(selectedId)}`, { method: 'DELETE' })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.error || 'Could not delete knowledge base.')
      const remaining = bases.filter((b) => b.id !== selectedId)
      setBases(remaining)
      setSelectedId(remaining[0]?.id ?? null)
      setDetail(null)
      setConfirmDelete(false)
      setNotice('Knowledge base deleted.')
      router.refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not delete knowledge base.')
    } finally {
      setBusy(false)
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
              <Database className="h-3.5 w-3.5" />
            </span>
            <h1 className="truncate text-sm font-semibold tracking-tight text-[var(--omni-text)]">Knowledge Base</h1>
            <span className="rounded-full bg-[var(--omni-section-accent-soft)] px-2 py-0.5 font-mono text-[11px] font-medium text-[var(--omni-section-accent)]">
              {bases.length}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowCreate((v) => !v)}
          className="omni-gradient-btn h-8 shrink-0 rounded-xl px-3 text-xs"
        >
          <Plus className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">New knowledge base</span>
          <span className="sm:hidden">New</span>
        </button>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <div
          data-motion-id="MOTION-000241"
          className="relative h-40 overflow-hidden rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] sm:h-44"
        >
          <Suspense fallback={null}>
            <BioluminescentKnowledgeLoom
              intensity={0.92}
              className="absolute inset-0 h-full w-full"
            />
          </Suspense>
          <div className="pointer-events-none relative z-10 flex h-full items-end justify-between gap-3 px-4 pb-3">
            <div className="min-w-0 rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel)]/85 px-3 py-1.5 backdrop-blur-sm">
              <p className="truncate text-xs font-semibold tracking-tight text-[var(--ds-text)]">
                Vector Knowledge Index
              </p>
              <p className="truncate text-[11px] text-[var(--ds-text-2)]">
                Private document collections, hybrid chunking, and semantic retrieval
              </p>
            </div>
            <span className="hidden shrink-0 rounded-full border border-[var(--ds-line-strong)] bg-[var(--ds-panel)]/85 px-2.5 py-0.5 font-mono text-[10px] font-medium text-[var(--ds-text-2)] backdrop-blur-sm sm:inline-flex">
              {bases.length} collections
            </span>
          </div>
        </div>

        {showCreate && (
          <form onSubmit={handleCreate} className="omni-ambient-panel omni-animate-in-fast">
            <div className="omni-top-hairline" aria-hidden="true" />
            <div className="flex items-center justify-between border-b border-[var(--omni-border)] px-5 py-3.5">
              <h2 className="text-sm font-semibold text-[var(--omni-text)]">Create knowledge base</h2>
              {bases.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  aria-label="Close"
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--omni-text-muted)] hover:bg-[var(--omni-surface-2)]"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
            <div className="grid gap-4 p-5 sm:grid-cols-2">
              <label className="block text-xs font-medium text-[var(--omni-text-muted)]">
                Name
                <input
                  required
                  maxLength={100}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Product Documentation"
                  className="omni-recessed-input mt-1.5 w-full rounded-xl px-3 py-2 text-sm"
                  disabled={busy}
                />
              </label>
              <label className="block text-xs font-medium text-[var(--omni-text-muted)]">
                Description (optional)
                <input
                  maxLength={500}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Reference manuals, specs, and notes"
                  className="omni-recessed-input mt-1.5 w-full rounded-xl px-3 py-2 text-sm"
                  disabled={busy}
                />
              </label>
            </div>
            <div className="flex justify-end gap-2 border-t border-[var(--omni-border)] px-5 py-3.5">
              {bases.length > 0 && (
                <button type="button" onClick={() => setShowCreate(false)} className="omni-btn-secondary h-8 px-3 text-xs">
                  Cancel
                </button>
              )}
              <button
                type="submit"
                disabled={busy || !name.trim()}
                className="omni-gradient-btn h-8 rounded-xl px-4 text-xs"
              >
                {busy ? 'Creating…' : 'Create knowledge base'}
              </button>
            </div>
          </form>
        )}

        {notice && (
          <p role="status" className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-2.5 text-xs font-medium text-emerald-600 dark:text-emerald-300">
            {notice}
          </p>
        )}
        {error && (
          <p role="alert" className="rounded-xl border border-rose-500/25 bg-rose-500/10 px-4 py-2.5 text-xs font-medium text-rose-500">
            {error}
          </p>
        )}

        {bases.length === 0 ? (
          <Suspense fallback={null}>
            <ProceduralInkDiffusion triggerKey="kb-empty" className="omni-ambient-panel border-dashed p-10 text-center">
              <div className="omni-top-hairline" aria-hidden="true" />
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--omni-section-accent-soft)] text-[var(--omni-section-accent)]">
                <Database className="h-6 w-6" />
              </div>
              <h2 className="mt-4 text-base font-semibold text-[var(--omni-text)]">No knowledge bases yet</h2>
              <p className="mx-auto mt-1.5 max-w-sm text-xs leading-5 text-[var(--omni-text-muted)]">
                Store private text, Markdown, CSV, or JSON reference documents in structured collections for RAG retrieval.
              </p>
              <div className="mx-auto mt-4 max-w-md space-y-3 text-left">
                <DataFlowParticles sourceLabel="Documents" targetLabel="Semantic Index" />
                <SkeletonToContent loading={loadingDetail} skeleton={<div className="omni-skeleton h-16 rounded-xl" />}>
                  <ExpandableDetailMorph
                    title="Private RAG Pipeline Overview"
                    summary="Chunking, hybrid vector scoring, and source citations"
                    open={metaOpen}
                    onToggle={() => setMetaOpen((v) => !v)}
                  >
                    <p className="text-xs leading-5 text-[var(--omni-text-muted)]">
                      Uploaded files are segmented locally with configurable chunk overlap and indexed per private collection.
                    </p>
                  </ExpandableDetailMorph>
                </SkeletonToContent>
              </div>
              <button
                type="button"
                onClick={() => setShowCreate(true)}
                className="omni-gradient-btn mt-5 h-9 rounded-xl px-4 text-xs"
              >
                <Plus className="h-3.5 w-3.5" />
                Create knowledge base
              </button>
            </ProceduralInkDiffusion>
          </Suspense>
        ) : (
          <div className="grid items-start gap-6 lg:grid-cols-[290px_minmax(0,1fr)]">
            {/* Left Collection Rail */}
            <aside className="omni-ambient-panel">
              <div className="omni-top-hairline" aria-hidden="true" />
              <div className="border-b border-[var(--omni-border)] bg-[var(--omni-surface-2)]/50 px-3.5 py-2.5">
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--omni-text-subtle)]">
                    Collections
                  </span>
                  <span className="font-mono text-[10px] text-[var(--omni-text-subtle)]">{bases.length}</span>
                </div>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--omni-text-subtle)]" />
                  <input
                    type="search"
                    aria-label="Filter knowledge bases"
                    placeholder="Filter collections…"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    className="omni-recessed-input h-8 w-full rounded-xl pl-8 pr-3 text-xs"
                  />
                </div>
              </div>
              <ul
                data-motion-id="MOTION-000183"
                className="max-h-[32rem] divide-y divide-[var(--omni-border)] overflow-y-auto omni-scrollbar-subtle"
              >
                {filtered.map((base, idx) => {
                  const active = selectedId === base.id
                  return (
                    <li
                      key={base.id}
                      style={isStaticMotion ? undefined : { animationDelay: `${Math.min(idx, 10) * 30}ms` }}
                      className={isStaticMotion ? undefined : 'omni-card-stagger'}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedId(base.id)
                          setTab('documents')
                          setConfirmDelete(false)
                        }}
                        className={`relative flex w-full items-start justify-between gap-2 px-4 py-3 text-left transition-colors ${
                          active
                            ? 'bg-[var(--omni-section-accent-soft)]'
                            : 'hover:bg-[var(--omni-surface-2)]/60'
                        }`}
                      >
                        {active && (
                          <span
                            className="absolute inset-y-1.5 left-0 w-[3px] rounded-r-full bg-[var(--omni-section-accent)]"
                            aria-hidden="true"
                          />
                        )}
                        <div className="min-w-0">
                          <p
                            className={`truncate text-xs font-semibold ${
                              active ? 'text-[var(--omni-section-accent)]' : 'text-[var(--omni-text)]'
                            }`}
                          >
                            {base.name}
                          </p>
                          <p className="mt-0.5 truncate text-[11px] text-[var(--omni-text-muted)]">
                            {base.description || 'No description'}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 rounded-md px-1.5 py-0.5 font-mono text-[10px] ${
                            active
                              ? 'bg-[var(--omni-surface)] text-[var(--omni-section-accent)] font-semibold'
                              : 'bg-[var(--omni-surface-2)] text-[var(--omni-text-muted)]'
                          }`}
                        >
                          {base._count.documents}
                        </span>
                      </button>
                    </li>
                  )
                })}
                {filtered.length === 0 && (
                  <li className="px-4 py-8 text-center text-xs text-[var(--omni-text-muted)]">
                    No matching collections.
                  </li>
                )}
              </ul>
            </aside>

            {/* Right Detail Workspace + RAG Panel */}
            {selectedId && (
              <div className="min-w-0 space-y-6">
                <section className="omni-ambient-panel">
                  <div className="omni-top-hairline" aria-hidden="true" />
                  <Suspense fallback={null}>
                    <ProceduralInkDiffusion triggerKey={selectedId}>
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--omni-border)] px-5 py-4">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="truncate text-base font-semibold tracking-tight text-[var(--omni-text)]">
                          {detail?.name ?? bases.find((b) => b.id === selectedId)?.name}
                        </h2>
                        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--omni-section-accent-soft)] px-2 py-0.5 font-mono text-[10px] font-medium text-[var(--omni-section-accent)]">
                          <Layers className="h-3 w-3" />
                          {detail?.chunkSize ?? 1000} chars/chunk
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-[var(--omni-text-muted)]">
                        {detail?.description || 'Private reference collection'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)] p-1">
                      <button
                        type="button"
                        onClick={() => setTab('documents')}
                        className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                          tab === 'documents'
                            ? 'bg-[var(--omni-surface)] text-[var(--omni-section-accent)] shadow-[var(--omni-shadow-xs)]'
                            : 'text-[var(--omni-text-muted)] hover:text-[var(--omni-text)]'
                        }`}
                      >
                        Documents
                      </button>
                      <button
                        type="button"
                        onClick={() => setTab('settings')}
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                          tab === 'settings'
                            ? 'bg-[var(--omni-surface)] text-[var(--omni-section-accent)] shadow-[var(--omni-shadow-xs)]'
                            : 'text-[var(--omni-text-muted)] hover:text-[var(--omni-text)]'
                        }`}
                      >
                        <Settings className="h-3 w-3" />
                        Settings
                      </button>
                    </div>
                  </div>
                    </ProceduralInkDiffusion>
                  </Suspense>

                  {tab === 'documents' ? (
                    <div className="space-y-5 p-5">
                      <DataFlowParticles sourceLabel="Documents" targetLabel="Hybrid RAG Chunks" />
                      <ExpandableDetailMorph
                        title="Collection Indexing Metadata"
                        summary={`${detail?.documents.length ?? 0} documents · ${detail?.chunkSize ?? 1000} char chunk`}
                        open={metaOpen}
                        onToggle={() => setMetaOpen((v) => !v)}
                      >
                        <p className="text-xs text-[var(--omni-text-2)]">
                          Model: {detail?.embeddingModel ?? 'hybrid-bm25-vector'} · Chunk overlap: {detail?.chunkOverlap ?? 150} chars.
                        </p>
                      </ExpandableDetailMorph>
                      {/* Upload Dropzone */}
                      <label
                        data-motion-id="MOTION-000185"
                        onDragEnter={(e) => {
                          e.preventDefault()
                          setIsDragOver(true)
                        }}
                        onDragOver={(e) => {
                          e.preventDefault()
                          if (!isDragOver) setIsDragOver(true)
                        }}
                        onDragLeave={(e) => {
                          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                            setIsDragOver(false)
                          }
                        }}
                        onDrop={(e) => {
                          e.preventDefault()
                          setIsDragOver(false)
                          const file = e.dataTransfer.files?.[0]
                          void handleUpload(file)
                        }}
                        className={`omni-tinted-card relative flex cursor-pointer flex-col items-center justify-center overflow-hidden border-dashed px-4 py-6 text-center ${
                          isStaticMotion
                            ? ''
                            : 'transition-[transform,border-color,background-color,box-shadow] duration-200 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-0.5 active:scale-[0.99]'
                        } ${
                          isDragOver
                            ? 'scale-[1.015] border-[var(--omni-section-accent)] bg-[var(--omni-section-accent-soft)]/50 shadow-md'
                            : 'hover:border-[var(--omni-section-accent)]/60'
                        }`}
                      >
                        <div
                          aria-hidden="true"
                          className={`pointer-events-none absolute inset-0 bg-gradient-to-br from-[var(--omni-section-accent)]/12 via-transparent to-[var(--omni-section-accent)]/5 transition-opacity duration-200 ${
                            isDragOver ? 'opacity-100' : 'opacity-0'
                          }`}
                        />
                        <div
                          className={`relative flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--omni-section-accent-soft)] text-[var(--omni-section-accent)] ${
                            isStaticMotion ? '' : 'transition-transform duration-200'
                          } ${isDragOver ? 'scale-110' : ''}`}
                        >
                          <FileUp className="h-5 w-5" />
                        </div>
                        <span className="relative mt-2.5 text-xs font-semibold text-[var(--omni-text)]">
                          {busy ? 'Uploading document…' : isDragOver ? 'Drop file to index now' : 'Upload or drop a document'}
                        </span>
                        <span className="relative mt-1 text-[11px] text-[var(--omni-text-muted)]">
                          Supports .txt, .md, .csv, .json (up to 200,000 characters)
                        </span>
                        <input
                          type="file"
                          accept=".txt,.md,.csv,.json"
                          disabled={busy}
                          className="sr-only"
                          onChange={(e) => {
                            const file = e.target.files?.[0]
                            void handleUpload(file)
                            e.target.value = ''
                          }}
                        />
                      </label>

                      {/* Document List */}
                      <div>
                        <div className="mb-2.5 flex items-center justify-between">
                          <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--omni-text-subtle)]">
                            Stored Documents ({detail?.documents.length ?? 0})
                          </h3>
                        </div>

                        <SkeletonToContent
                          loading={loadingDetail}
                          skeleton={
                            <div className="space-y-2">
                              {[1, 2, 3].map((i) => (
                                <div key={i} className="omni-skeleton h-12 rounded-xl" />
                              ))}
                            </div>
                          }
                        >
                        {detail?.documents.length ? (
                          <ul className="divide-y divide-[var(--omni-border)] rounded-xl border border-[var(--omni-border)]">
                            {detail.documents.map((doc) => (
                              <li key={doc.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs">
                                <div className="flex min-w-0 items-center gap-3">
                                  <FileText className="h-4 w-4 shrink-0 text-[var(--omni-section-accent)]" />
                                  <div className="min-w-0">
                                    <p className="truncate font-medium text-[var(--omni-text)]">{doc.title}</p>
                                    <p className="mt-0.5 font-mono text-[10px] text-[var(--omni-text-subtle)]">
                                      {formatBytes(doc.fileSize)} · {new Date(doc.createdAt).toLocaleDateString()}
                                    </p>
                                  </div>
                                </div>
                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                                  <CheckCircle2 className="h-3 w-3" />
                                  {doc.status || 'SAVED'}
                                </span>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <div className="rounded-xl border border-dashed border-[var(--omni-border)] py-8 text-center">
                            <p className="text-xs text-[var(--omni-text-muted)]">
                              No documents uploaded to this collection yet.
                            </p>
                          </div>
                        )}
                        </SkeletonToContent>
                      </div>
                    </div>
                  ) : (
                    <form onSubmit={handleSaveSettings} className="space-y-4 p-5">
                      <div className="grid gap-4 sm:grid-cols-2">
                        <label className="block text-xs font-medium text-[var(--omni-text-muted)]">
                          Collection name
                          <input
                            required
                            maxLength={100}
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            className="omni-recessed-input mt-1.5 w-full rounded-xl px-3 py-2 text-sm"
                            disabled={busy}
                          />
                        </label>
                        <label className="block text-xs font-medium text-[var(--omni-text-muted)]">
                          Chunk size (characters)
                          <input
                            type="number"
                            min={100}
                            max={5000}
                            value={editChunkSize}
                            onChange={(e) => setEditChunkSize(Number(e.target.value))}
                            className="omni-recessed-input mt-1.5 w-full rounded-xl px-3 py-2 font-mono text-sm"
                            disabled={busy}
                          />
                        </label>
                      </div>
                      <label className="block text-xs font-medium text-[var(--omni-text-muted)]">
                        Description
                        <textarea
                          rows={2}
                          maxLength={500}
                          value={editDescription}
                          onChange={(e) => setEditDescription(e.target.value)}
                          className="omni-recessed-input mt-1.5 w-full resize-y rounded-xl p-3 text-sm"
                          disabled={busy}
                        />
                      </label>

                      <div className="flex items-center justify-between border-t border-[var(--omni-border)] pt-4">
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(true)}
                          disabled={busy}
                          className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-rose-500 hover:bg-rose-500/10"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete collection
                        </button>
                        <button
                          type="submit"
                          disabled={busy || !editName.trim()}
                          className="omni-gradient-btn h-9 rounded-xl px-4 text-xs"
                        >
                          {busy ? 'Saving…' : 'Save changes'}
                        </button>
                      </div>

                      {confirmDelete && (
                        <div className="rounded-xl border border-rose-500/25 bg-rose-500/5 p-3.5 text-xs">
                          <p className="text-[var(--omni-text)]">
                            Delete <strong>{editName}</strong> and all stored documents inside it?
                          </p>
                          <div className="mt-2.5 flex gap-2">
                            <button
                              type="button"
                              onClick={() => void handleDeleteBase()}
                              disabled={busy}
                              className="rounded-lg bg-rose-500 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-600"
                            >
                              Confirm delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDelete(false)}
                              disabled={busy}
                              className="omni-btn-secondary h-7 px-3 text-xs"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}
                    </form>
                  )}
                </section>

                <div
                  key={`rag-${selectedId}`}
                  data-motion-id="MOTION-000184"
                  className={isStaticMotion ? 'rounded-2xl' : 'omni-focus-sweep omni-tab-enter rounded-2xl'}
                >
                  <KnowledgeRagPanel
                    baseId={selectedId}
                    documents={detail?.documents.map((d) => ({ id: d.id, title: d.title })) ?? []}
                    onImported={() => void refreshDetail(selectedId)}
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  )
}
