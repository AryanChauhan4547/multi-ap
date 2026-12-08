'use client'

import { useEffect, useMemo, useState, type KeyboardEvent } from 'react'
import Link from 'next/link'
import {
  Download,
  Eye,
  EyeOff,
  GitBranch,
  History,
  Layers,
  Link2,
  Maximize2,
  Plus,
  Redo2,
  RotateCcw,
  Save,
  Trash2,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import {
  buildArtifactLineage,
  CANVAS_TEMPLATES,
  type ArtifactKind,
  type ArtifactRelation,
  type CanvasEdge,
  type CanvasNode,
  type CanvasWorkspaceState,
} from '@/lib/omni-canvas'

const KIND_STYLES: Record<ArtifactKind, string> = {
  research: 'border-sky-500/30 bg-[var(--omni-surface)]',
  chat: 'border-indigo-500/30 bg-[var(--omni-surface)]',
  finding: 'border-amber-500/30 bg-[var(--omni-surface)]',
  script: 'border-violet-500/30 bg-[var(--omni-surface)]',
  image: 'border-emerald-500/30 bg-[var(--omni-surface)]',
  video: 'border-cyan-500/30 bg-[var(--omni-surface)]',
  audio: 'border-teal-500/30 bg-[var(--omni-surface)]',
  note: 'border-[var(--omni-border-strong)] bg-[var(--omni-surface)]',
  report: 'border-blue-500/30 bg-[var(--omni-surface)]',
  export: 'border-green-500/30 bg-[var(--omni-surface)]',
}

function nextArtifactId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`
}

export function OmniCanvasWorkspace({ projectId, projectName }: { projectId: string; projectName: string }) {
  const [canvas, setCanvas] = useState<CanvasWorkspaceState | null>(null)
  const [undoStack, setUndoStack] = useState<CanvasWorkspaceState[]>([])
  const [redoStack, setRedoStack] = useState<CanvasWorkspaceState[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [connectFromId, setConnectFromId] = useState<string | null>(null)
  const [connectRelation, setConnectRelation] = useState<ArtifactRelation>('derived_from')
  const [snapshotLabel, setSnapshotLabel] = useState('')
  const [comments, setComments] = useState<Array<{ id: string; authorName: string; body: string; createdAt: string }>>([])
  const [commentText, setCommentText] = useState('')
  const [isOnline, setIsOnline] = useState(true)
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState('')
  const [dragState, setDragState] = useState<{ id: string; startX: number; startY: number; origX: number; origY: number } | null>(null)

  useEffect(() => {
    let active = true
    Promise.all([
      fetch(`/api/projects/${encodeURIComponent(projectId)}/canvas`, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)),
      fetch(`/api/projects/${encodeURIComponent(projectId)}/comments`, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([d, c]) => {
        if (!active) return
        setIsOnline(typeof navigator === 'undefined' ? true : navigator.onLine)
        if (d?.canvas) {
          setCanvas(d.canvas)
          setSelectedId(d.canvas.nodes?.[0]?.id ?? null)
          setUndoStack([])
          setRedoStack([])
        }
        if (Array.isArray(c?.comments)) setComments(c.comments)
      })
      .catch(() => {})
    const onUp = () => setIsOnline(true)
    const onDown = () => setIsOnline(false)
    window.addEventListener('online', onUp)
    window.addEventListener('offline', onDown)
    return () => {
      active = false
      window.removeEventListener('online', onUp)
      window.removeEventListener('offline', onDown)
    }
  }, [projectId])

  function mutateCanvas(updater: (prev: CanvasWorkspaceState) => CanvasWorkspaceState) {
    setCanvas((prev) => {
      if (!prev) return prev
      setUndoStack((u) => [prev, ...u].slice(0, 20))
      setRedoStack([])
      return updater(prev)
    })
  }

  function undo() {
    if (!undoStack.length || !canvas) return
    const [top, ...rest] = undoStack
    setUndoStack(rest)
    setRedoStack((r) => [canvas, ...r].slice(0, 20))
    setCanvas(top)
  }

  function redo() {
    if (!redoStack.length || !canvas) return
    const [top, ...rest] = redoStack
    setRedoStack(rest)
    setUndoStack((u) => [canvas, ...u].slice(0, 20))
    setCanvas(top)
  }

  async function saveCanvas() {
    if (!canvas) return
    setSaving(true)
    setStatus('')
    try {
      const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}/canvas`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          zoom: canvas.zoom,
          focusMode: canvas.focusMode,
          nodes: canvas.nodes,
          edges: canvas.edges,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Could not save canvas.')
      setCanvas(data.canvas)
      setStatus('Canvas saved & provenance updated.')
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Save failed.')
    } finally {
      setSaving(false)
    }
  }

  async function runCanvasAction(payload: Record<string, unknown>) {
    setSaving(true)
    setStatus('')
    try {
      const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}/canvas`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Canvas action failed.')
      setCanvas(data.canvas)
      setSelectedId(data.canvas.nodes?.[0]?.id ?? null)
      setStatus('Updated project canvas.')
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Action failed.')
    } finally {
      setSaving(false)
    }
  }

  function addNode(kind: ArtifactKind) {
    const now = new Date().toISOString()
    const id = nextArtifactId('n')
    const count = canvas?.nodes.length ?? 0
    const newNode: CanvasNode = {
      id,
      kind,
      title: `New ${kind} artifact`,
      content: 'Click to edit notes, prompt context, or provenance reference.',
      x: 60 + (count % 4) * 240,
      y: 60 + Math.floor(count / 4) * 165,
      version: 1,
      createdAt: now,
      updatedAt: now,
    }
    mutateCanvas((prev) => ({ ...prev, nodes: [...prev.nodes, newNode] }))
    setSelectedId(id)
  }

  function handleNodeClick(id: string) {
    if (connectFromId && connectFromId !== id) {
      const newEdge: CanvasEdge = {
        id: nextArtifactId('e'),
        fromNodeId: connectFromId,
        toNodeId: id,
        relation: connectRelation,
        createdAt: new Date().toISOString(),
      }
      mutateCanvas((prev) => ({
        ...prev,
        edges: prev.edges.some((e) => e.fromNodeId === connectFromId && e.toNodeId === id)
          ? prev.edges
          : [...prev.edges, newEdge],
      }))
      setConnectFromId(null)
      setStatus('Linked artifact dependency.')
    }
    setSelectedId(id)
  }

  function handleKeyNudge(e: KeyboardEvent<HTMLButtonElement>, nodeId: string) {
    const step = e.shiftKey ? 32 : 12
    const delta =
      e.key === 'ArrowRight' ? [step, 0] :
      e.key === 'ArrowLeft' ? [-step, 0] :
      e.key === 'ArrowDown' ? [0, step] :
      e.key === 'ArrowUp' ? [0, -step] : null
    if (!delta) return
    e.preventDefault()
    mutateCanvas((prev) => ({
      ...prev,
      nodes: prev.nodes.map((n) =>
        n.id === nodeId
          ? { ...n, x: Math.max(0, n.x + delta[0]), y: Math.max(0, n.y + delta[1]), updatedAt: new Date().toISOString() }
          : n,
      ),
    }))
  }

  function exportBundle() {
    if (!canvas) return
    const bundle = { schema: 'omniai-canvas-graph/v1', projectName, ...canvas }
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `omni-canvas-${projectName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  const selectedNode = useMemo(
    () => canvas?.nodes.find((n) => n.id === selectedId) ?? null,
    [canvas, selectedId],
  )
  const lineage = useMemo(
    () => (canvas && selectedNode ? buildArtifactLineage(canvas.nodes, canvas.edges, selectedNode.id) : { upstream: [], downstream: [] }),
    [canvas, selectedNode],
  )

  if (!canvas) {
    return (
      <div className="omni-card mt-6 p-6 text-xs text-[var(--omni-text-muted)]">
        Loading OMNI Canvas for {projectName}…
      </div>
    )
  }

  return (
    <section className="omni-card mt-6 space-y-4 p-5" aria-label="OMNI Canvas and Connected Artifact Graph">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--omni-border)] pb-3">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--omni-text)]">
            <Layers className="h-4 w-4 text-[var(--omni-accent)]" aria-hidden="true" />
            OMNI Canvas · {projectName}
          </h2>
          <p className="mt-0.5 text-xs text-[var(--omni-text-muted)]">
            Drag nodes or use arrow keys to position artifacts, connect provenance links, and capture Time Machine snapshots.
          </p>
        </div>

        <div
          data-motion-id="MOTION-000283"
          className="flex flex-wrap items-center gap-1.5 [&_button]:transition-[transform,box-shadow,background-color] [&_button]:duration-150 [&_button]:ease-[cubic-bezier(0.22,1,0.36,1)] [&_button:hover:not(:disabled)]:-translate-y-0.5 [&_button:active:not(:disabled)]:scale-[0.95]"
        >
          <button type="button" onClick={undo} disabled={!undoStack.length} aria-label="Undo canvas action" className="omni-btn-secondary h-8 px-2.5 text-xs disabled:opacity-40">
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button type="button" onClick={redo} disabled={!redoStack.length} aria-label="Redo canvas action" className="omni-btn-secondary h-8 px-2.5 text-xs disabled:opacity-40">
            <Redo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => mutateCanvas((p) => ({ ...p, zoom: Math.max(0.6, Number((p.zoom - 0.15).toFixed(2))) }))}
            aria-label="Zoom out"
            className="omni-btn-secondary h-8 px-2.5 text-xs"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <span className="font-mono text-[11px] px-1" style={{ color: 'var(--omni-text-muted)' }}>{Math.round(canvas.zoom * 100)}%</span>
          <button
            type="button"
            onClick={() => mutateCanvas((p) => ({ ...p, zoom: Math.min(1.5, Number((p.zoom + 0.15).toFixed(2))) }))}
            aria-label="Zoom in"
            className="omni-btn-secondary h-8 px-2.5 text-xs"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => mutateCanvas((p) => ({ ...p, focusMode: !p.focusMode }))}
            className="omni-btn-secondary h-8 px-2.5 text-xs inline-flex items-center gap-1"
          >
            {canvas.focusMode ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
            {canvas.focusMode ? 'Pro Mode' : 'Focus Mode'}
          </button>
          <button type="button" onClick={exportBundle} className="omni-btn-secondary h-8 px-2.5 text-xs inline-flex items-center gap-1">
            <Download className="h-3.5 w-3.5" />
            Export Graph
          </button>
          <button type="button" onClick={() => void saveCanvas()} disabled={saving} className="omni-btn-primary h-8 px-3 text-xs inline-flex items-center gap-1.5">
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Saving…' : 'Save Canvas'}
          </button>
        </div>
      </div>

      {/* Quick toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div
          data-motion-id="MOTION-000283"
          className="flex flex-wrap items-center gap-1.5 [&_button]:transition-[transform,box-shadow,background-color] [&_button]:duration-150 [&_button]:ease-[cubic-bezier(0.22,1,0.36,1)] [&_button:hover:not(:disabled)]:-translate-y-0.5 [&_button:active:not(:disabled)]:scale-[0.95]"
        >
          {(['research', 'finding', 'script', 'image', 'video', 'audio', 'note', 'report'] as ArtifactKind[]).map((kind) => (
            <button
              key={kind}
              type="button"
              onClick={() => addNode(kind)}
              className="omni-btn-secondary h-7 px-2.5 text-[11px] inline-flex items-center gap-1"
            >
              <Plus className="h-3 w-3" />
              {kind}
            </button>
          ))}
        </div>

        <select
          aria-label="Apply project canvas template"
          defaultValue=""
          onChange={(e) => {
            if (e.target.value) void runCanvasAction({ action: 'apply-template', templateKey: e.target.value })
            e.target.value = ''
          }}
          className="omni-input h-8 px-2 text-xs w-56"
        >
          <option value="" disabled>Apply Smart Template…</option>
          {CANVAS_TEMPLATES.map((t) => (
            <option key={t.key} value={t.key}>{t.name}</option>
          ))}
        </select>
      </div>

      {status && <p className="text-xs font-medium text-[var(--omni-success)]">{status}</p>}

      <div className={`grid gap-4 ${canvas.focusMode ? 'grid-cols-1' : 'lg:grid-cols-[1fr_320px]'}`}>
        {/* Interactive Canvas Surface */}
        <div
          data-motion-id="MOTION-000284"
          className="relative min-h-[430px] overflow-auto rounded-xl border border-[var(--omni-border)] bg-[var(--omni-canvas)]"
          style={{
            backgroundImage: 'radial-gradient(var(--omni-border-strong) 1px, transparent 1px)',
            backgroundSize: '20px 20px',
          }}
          onMouseMove={(e) => {
            if (!dragState) return
            const dx = (e.clientX - dragState.startX) / canvas.zoom
            const dy = (e.clientY - dragState.startY) / canvas.zoom
            setCanvas((prev) =>
              prev
                ? {
                    ...prev,
                    nodes: prev.nodes.map((n) =>
                      n.id === dragState.id
                        ? { ...n, x: Math.max(0, Math.round(dragState.origX + dx)), y: Math.max(0, Math.round(dragState.origY + dy)) }
                        : n,
                    ),
                  }
                : prev,
            )
          }}
          onMouseUp={() => setDragState(null)}
          onMouseLeave={() => setDragState(null)}
        >
          <div
            className="relative"
            style={{
              width: 1120,
              height: 520,
              transform: `scale(${canvas.zoom})`,
              transformOrigin: 'top left',
            }}
          >
            {/* Provenance connector lines */}
            <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
              {canvas.edges.map((edge) => {
                const from = canvas.nodes.find((n) => n.id === edge.fromNodeId)
                const to = canvas.nodes.find((n) => n.id === edge.toNodeId)
                if (!from || !to) return null
                const x1 = from.x + 105
                const y1 = from.y + 44
                const x2 = to.x + 105
                const y2 = to.y + 44
                return (
                  <g key={edge.id}>
                    <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--omni-accent)" strokeOpacity="0.45" strokeWidth="1.75" strokeDasharray="4 3" />
                    <text x={(x1 + x2) / 2} y={(y1 + y2) / 2 - 4} fontSize="10" fill="currentColor" className="text-[var(--omni-text-subtle)]">
                      {edge.relation}
                    </text>
                  </g>
                )
              })}
            </svg>

            {canvas.nodes.map((node) => {
              const selected = node.id === selectedId
              const isLinkSource = node.id === connectFromId
              return (
                <button
                  key={node.id}
                  type="button"
                  onClick={() => handleNodeClick(node.id)}
                  onKeyDown={(e) => handleKeyNudge(e, node.id)}
                  onMouseDown={(e) => {
                    setSelectedId(node.id)
                    setDragState({ id: node.id, startX: e.clientX, startY: e.clientY, origX: node.x, origY: node.y })
                  }}
                  style={{ left: node.x, top: node.y, width: 215 }}
                  className={`omni-card absolute rounded-xl border p-3 text-left transition-[transform,box-shadow,border-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:shadow-lg ${KIND_STYLES[node.kind]} ${
                    selected ? 'ring-2 ring-[var(--omni-accent)] shadow-[var(--omni-shadow-md)]' : ''
                  } ${isLinkSource ? 'ring-2 ring-[var(--omni-warning)]' : ''}`}
                >
                  <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider" style={{ color: 'var(--omni-text-subtle)' }}>
                    <span>{node.kind}</span>
                    <span>v{node.version}</span>
                  </div>
                  <div className="mt-1 truncate text-xs font-semibold" style={{ color: 'var(--omni-text)' }}>
                    {node.title}
                  </div>
                  <div className="mt-1 line-clamp-2 text-[11px]" style={{ color: 'var(--omni-text-muted)' }}>
                    {node.content}
                  </div>
                  {node.model && (
                    <div className="mt-1.5 truncate font-mono text-[10px]" style={{ color: 'var(--omni-text-subtle)' }}>
                      {node.model}
                    </div>
                  )}
                </button>
              )
            })}
          </div>
        </div>

        {/* Contextual Inspector & Time Machine */}
        {!canvas.focusMode && (
          <aside className="space-y-4">
            {selectedNode ? (
              <div className="space-y-2.5 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface)] p-3.5">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--omni-text)]">
                    <Maximize2 className="h-3.5 w-3.5 text-[var(--omni-accent)]" />
                    Artifact Inspector
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      mutateCanvas((p) => ({
                        ...p,
                        nodes: p.nodes.filter((n) => n.id !== selectedNode.id),
                        edges: p.edges.filter((e) => e.fromNodeId !== selectedNode.id && e.toNodeId !== selectedNode.id),
                      }))
                      setSelectedId(null)
                    }}
                    aria-label="Delete selected node"
                    className="text-[var(--omni-danger)] hover:opacity-80"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <input
                  value={selectedNode.title}
                  onChange={(e) => {
                    const val = e.target.value
                    mutateCanvas((p) => ({
                      ...p,
                      nodes: p.nodes.map((n) => (n.id === selectedNode.id ? { ...n, title: val, version: n.version + 1 } : n)),
                    }))
                  }}
                  className="omni-input h-8 w-full px-2.5 text-xs"
                  aria-label="Artifact title"
                />
                <textarea
                  rows={3}
                  value={selectedNode.content}
                  onChange={(e) => {
                    const val = e.target.value
                    mutateCanvas((p) => ({
                      ...p,
                      nodes: p.nodes.map((n) => (n.id === selectedNode.id ? { ...n, content: val } : n)),
                    }))
                  }}
                  className="omni-input w-full p-2 text-xs"
                  aria-label="Artifact notes or prompt"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    value={selectedNode.model ?? ''}
                    placeholder="Model / Tool"
                    onChange={(e) => {
                      const val = e.target.value
                      mutateCanvas((p) => ({
                        ...p,
                        nodes: p.nodes.map((n) => (n.id === selectedNode.id ? { ...n, model: val } : n)),
                      }))
                    }}
                    className="omni-input h-8 px-2 text-[11px]"
                  />
                  <input
                    value={selectedNode.license ?? ''}
                    placeholder="License / Rights"
                    onChange={(e) => {
                      const val = e.target.value
                      mutateCanvas((p) => ({
                        ...p,
                        nodes: p.nodes.map((n) => (n.id === selectedNode.id ? { ...n, license: val } : n)),
                      }))
                    }}
                    className="omni-input h-8 px-2 text-[11px]"
                  />
                </div>

                {selectedNode.sourceRef && selectedNode.sourceRef.startsWith('/workspace') && (
                  <Link href={selectedNode.sourceRef} className="omni-btn-secondary h-7 px-2.5 text-[11px] inline-flex items-center gap-1">
                    Open {selectedNode.sourceRef}
                  </Link>
                )}

                <div className="pt-2 border-t space-y-2" style={{ borderColor: 'var(--omni-border)' }}>
                  <div className="flex items-center gap-1.5">
                    <select
                      value={connectRelation}
                      onChange={(e) => setConnectRelation(e.target.value as ArtifactRelation)}
                      className="omni-input h-7 px-1.5 text-[11px]"
                    >
                      <option value="derived_from">derived_from</option>
                      <option value="cites">cites</option>
                      <option value="renders">renders</option>
                      <option value="attaches">attaches</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => setConnectFromId(connectFromId === selectedNode.id ? null : selectedNode.id)}
                      className="omni-btn-secondary h-7 px-2.5 text-[11px] flex-1 inline-flex items-center justify-center gap-1"
                    >
                      <Link2 className="h-3 w-3" />
                      {connectFromId === selectedNode.id ? 'Click target node…' : 'Link To Node'}
                    </button>
                  </div>
                  <div className="text-[11px]" style={{ color: 'var(--omni-text-muted)' }}>
                    <GitBranch className="inline h-3 w-3 mr-1" />
                    Upstream: {lineage.upstream.length} · Downstream: {lineage.downstream.length}
                  </div>
                </div>
              </div>
            ) : null}

            {/* Project Time Machine */}
            <div className="space-y-2.5 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface)] p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--omni-text)]">
                <History className="h-3.5 w-3.5 text-[var(--omni-success)]" />
                Project Time Machine ({canvas.snapshots.length})
              </div>
              <div className="flex gap-1.5">
                <input
                  value={snapshotLabel}
                  onChange={(e) => setSnapshotLabel(e.target.value)}
                  placeholder="Checkpoint name…"
                  className="omni-input h-8 px-2 text-xs flex-1"
                />
                <button
                  type="button"
                  disabled={saving || !snapshotLabel.trim()}
                  onClick={() => {
                    void runCanvasAction({ action: 'snapshot', label: snapshotLabel.trim() })
                    setSnapshotLabel('')
                  }}
                  className="omni-btn-secondary h-8 px-2.5 text-xs"
                >
                  Save Point
                </button>
              </div>
                  <div className="max-h-36 overflow-y-auto space-y-1.5">
                {canvas.snapshots.map((snap) => (
                  <div key={snap.id} className="rounded border px-2 py-1.5 text-[11px] flex items-center justify-between gap-2" style={{ borderColor: 'var(--omni-border)' }}>
                    <div className="min-w-0">
                      <div className="truncate font-medium" style={{ color: 'var(--omni-text)' }}>{snap.label}</div>
                      <div style={{ color: 'var(--omni-text-muted)' }}>{snap.nodeCount} nodes · {snap.edgeCount} links</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void runCanvasAction({ action: 'restore', snapshotId: snap.id })}
                      className="omni-btn-secondary h-6 px-2 text-[10px] inline-flex items-center gap-1 shrink-0"
                    >
                      <RotateCcw className="h-2.5 w-2.5" />
                      Restore
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Project Comments & Offline Draft */}
            <div className="space-y-2 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface)] p-3.5">
              <div className="flex items-center justify-between text-xs font-semibold text-[var(--omni-text)]">
                <span>Project Comments ({comments.length})</span>
                <span className={isOnline ? 'text-[10px] text-[var(--omni-success)]' : 'text-[10px] text-[var(--omni-warning)]'}>
                  {isOnline ? 'Online' : 'Offline Draft Mode'}
                </span>
              </div>
              <div className="flex gap-1.5">
                <input value={commentText} onChange={(e) => setCommentText(e.target.value)} placeholder="Add project review note…" className="omni-input h-8 px-2 text-xs flex-1" />
                <button
                  type="button"
                  disabled={!commentText.trim()}
                  onClick={async () => {
                    if (!isOnline) {
                      try { localStorage.setItem(`omni_offline_draft:${projectId}`, JSON.stringify(canvas)) } catch {}
                      setStatus('Saved offline canvas draft locally; reconnect to sync comments.')
                      return
                    }
                    const r = await fetch(`/api/projects/${encodeURIComponent(projectId)}/comments`, {
                      method: 'POST',
                      headers: { 'content-type': 'application/json' },
                      body: JSON.stringify({ body: commentText.trim(), targetNodeId: selectedId ?? undefined }),
                    })
                    const d = await r.json()
                    if (r.ok && Array.isArray(d.comments)) {
                      setComments(d.comments)
                      setCommentText('')
                    }
                  }}
                  className="omni-btn-secondary h-8 px-2.5 text-xs"
                >
                  Post
                </button>
              </div>
              <div className="max-h-28 overflow-y-auto space-y-1 text-[11px]">
                {comments.slice(0, 5).map((c) => (
                  <div key={c.id} className="rounded border px-2 py-1" style={{ borderColor: 'var(--omni-border)' }}>
                    <span className="font-semibold" style={{ color: 'var(--omni-text)' }}>{c.authorName}:</span>{' '}
                    <span style={{ color: 'var(--omni-text-muted)' }}>{c.body}</span>
                  </div>
                ))}
              </div>
            </div>
          </aside>
        )}
      </div>
    </section>
  )
}
