'use client'

import { useEffect, useId, useState } from 'react'
import { BookmarkPlus, Check, Code2, Copy, Download, Maximize2, RefreshCw, X, ZoomIn, ZoomOut } from 'lucide-react'

function normalizeMermaidSource(raw: string): string {
  return raw
    .trim()
    .replace(/^```(?:mermaid)?\s*/i, '')
    .replace(/```\s*$/g, '')
    .trim()
}

export function MermaidCard({ code, isStreaming = false }: { code: string; isStreaming?: boolean }) {
  const reactId = useId().replace(/[^a-zA-Z0-9]/g, '')
  const [editedSource, setEditedSource] = useState<string | null>(null)
  const source = normalizeMermaidSource(editedSource ?? code)
  const [svg, setSvg] = useState('')
  const [error, setError] = useState('')
  const [zoom, setZoom] = useState(100)
  const [showSource, setShowSource] = useState(false)
  const [copied, setCopied] = useState(false)
  const [saved, setSaved] = useState(false)
  const [retryNonce, setRetryNonce] = useState(0)
  const [fullscreen, setFullscreen] = useState(false)

  useEffect(() => {
    if (isStreaming) return
    let cancelled = false
    async function renderDiagram() {
      try {
        const mermaid = (await import('mermaid')).default
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: 'strict',
          theme: 'dark',
          fontFamily: 'ui-sans-serif, system-ui, sans-serif',
        })
        await mermaid.parse(source)
        const { svg: rendered } = await mermaid.render(`omni-mmd-${reactId}-${retryNonce}`, source)
        if (!cancelled) {
          setSvg(rendered)
          setError('')
        }
      } catch (err) {
        if (!cancelled) {
          setSvg('')
          setError(err instanceof Error ? err.message : 'Invalid Mermaid diagram syntax.')
        }
      }
    }
    if (source) void renderDiagram()
    return () => { cancelled = true }
  }, [source, reactId, isStreaming, retryNonce])

  function downloadSvg() {
    if (!svg) return
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = 'omni-diagram.svg'
    a.click()
    URL.revokeObjectURL(a.href)
  }

  function downloadPng() {
    if (!svg) return
    const img = new Image()
    const svgBlob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' })
    const url = URL.createObjectURL(svgBlob)
    img.onload = () => {
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(800, img.width * 2)
      canvas.height = Math.max(480, img.height * 2)
      const ctx = canvas.getContext('2d')
      if (ctx) {
        ctx.fillStyle = '#09090b'
        ctx.fillRect(0, 0, canvas.width, canvas.height)
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
        const a = document.createElement('a')
        a.href = canvas.toDataURL('image/png')
        a.download = 'omni-diagram.png'
        a.click()
      }
      URL.revokeObjectURL(url)
    }
    img.src = url
  }

  return (
    <div
      data-motion-id="MOTION-000273"
      className="omni-tab-enter my-4 overflow-hidden rounded-2xl border border-[var(--omni-border)] bg-[var(--omni-surface)] shadow-xs transition-[box-shadow,border-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-[var(--omni-border-strong)] hover:shadow-md"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--omni-border)] bg-[var(--omni-surface-2)] px-3 py-2 text-xs">
        <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--omni-accent)]">
          Mermaid Diagram
        </span>
        <div
          data-motion-id="MOTION-000274"
          className="flex flex-wrap items-center gap-1 [&_button]:transition-[transform,background-color,color] [&_button]:duration-150 [&_button]:ease-[cubic-bezier(0.22,1,0.36,1)] [&_button:hover:not(:disabled)]:-translate-y-0.5 [&_button:active:not(:disabled)]:scale-[0.95]"
        >
          <button type="button" onClick={() => setZoom((z) => Math.max(50, z - 25))} className="rounded p-1 hover:bg-[var(--omni-surface)]" aria-label="Zoom out diagram">
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <span className="font-mono text-[10px] text-[var(--omni-text-muted)]">{zoom}%</span>
          <button type="button" onClick={() => setZoom((z) => Math.min(200, z + 25))} className="rounded p-1 hover:bg-[var(--omni-surface)]" aria-label="Zoom in diagram">
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard.writeText(source).catch(() => {})
              setCopied(true)
              setTimeout(() => setCopied(false), 1500)
            }}
            className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] hover:bg-[var(--omni-surface)]"
          >
            {copied ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
            Copy
          </button>
          <button type="button" onClick={() => setShowSource((v) => !v)} className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] hover:bg-[var(--omni-surface)]">
            <Code2 className="h-3 w-3" /> {showSource ? 'Hide Source' : 'Edit Source'}
          </button>
          <button type="button" onClick={downloadSvg} disabled={!svg} className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] hover:bg-[var(--omni-surface)] disabled:opacity-40">
            <Download className="h-3 w-3" /> SVG
          </button>
          <button type="button" onClick={downloadPng} disabled={!svg} className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] hover:bg-[var(--omni-surface)] disabled:opacity-40">
            <Download className="h-3 w-3" /> PNG
          </button>
          <button
            type="button"
            disabled={!svg}
            onClick={async () => {
              const res = await fetch('/api/research/snapshots', {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({
                  topic: 'Saved Mermaid Diagram',
                  summary: `\`\`\`mermaid\n${source}\n\`\`\``,
                  sources: [],
                }),
              }).catch(() => null)
              if (res?.ok) {
                setSaved(true)
                setTimeout(() => setSaved(false), 1800)
              }
            }}
            className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] hover:bg-[var(--omni-surface)] disabled:opacity-40"
          >
            <BookmarkPlus className="h-3 w-3" /> {saved ? 'Saved' : 'Save'}
          </button>
          <button type="button" onClick={() => setFullscreen(true)} disabled={!svg} className="rounded p-1 hover:bg-[var(--omni-surface)]" aria-label="Fullscreen diagram">
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {showSource && (
        <div className="border-b border-[var(--omni-border)] bg-[var(--omni-surface-2)] p-3">
          <textarea
            aria-label="Mermaid source"
            value={source}
            onChange={(e) => setEditedSource(e.target.value)}
            rows={6}
            className="omni-input w-full font-mono text-xs"
          />
        </div>
      )}

      <div className="overflow-auto bg-[var(--omni-surface)] p-4">
        {isStreaming ? (
          <p className="py-6 text-center text-xs text-[var(--omni-text-subtle)]">Streaming diagram syntax…</p>
        ) : error ? (
          <div className="space-y-2 text-xs text-rose-400">
            <div className="flex items-center justify-between gap-2">
              <p>Diagram syntax error: {error}</p>
              <button
                type="button"
                onClick={() => setRetryNonce((n) => n + 1)}
                className="inline-flex items-center gap-1 rounded border border-rose-500/30 px-2 py-1 text-[11px] hover:bg-rose-500/10"
              >
                <RefreshCw className="h-3 w-3" /> Retry
              </button>
            </div>
            <pre className="overflow-x-auto rounded-lg border border-[var(--omni-border)] bg-[var(--omni-surface-2)] p-2 font-mono text-[11px] text-[var(--omni-text)]">{source}</pre>
          </div>
        ) : svg ? (
          <div
            style={{ width: `${zoom}%`, minWidth: '100%' }}
            className="flex justify-center [&_svg]:max-w-full [&_svg]:h-auto"
            dangerouslySetInnerHTML={{ __html: svg }}
          />
        ) : (
          <p className="py-6 text-center text-xs text-[var(--omni-text-subtle)]">Rendering diagram…</p>
        )}
      </div>

      {fullscreen && svg && (
        <div className="fixed inset-0 z-50 flex flex-col bg-black/85 p-4 backdrop-blur-xs" onClick={() => setFullscreen(false)}>
          <div className="mb-2 flex items-center justify-between text-xs text-white" onClick={(e) => e.stopPropagation()}>
            <span className="font-mono">Mermaid Diagram Preview</span>
            <button type="button" onClick={() => setFullscreen(false)} className="rounded-lg bg-white/10 p-1.5 hover:bg-white/20">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex flex-1 items-center justify-center overflow-auto rounded-xl border border-[var(--omni-border-strong)] bg-[var(--omni-surface)] p-6 shadow-[var(--omni-shadow-lg)] [&_svg]:max-h-[80vh] [&_svg]:w-auto"
            dangerouslySetInnerHTML={{ __html: svg }}
          />
        </div>
      )}
    </div>
  )
}
