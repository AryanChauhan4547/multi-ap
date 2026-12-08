'use client'

import { useMemo, useState } from 'react'
import {
  BookmarkPlus,
  Check,
  Copy,
  FileText,
  Film,
  Globe,
  Image as ImageIcon,
  Maximize2,
  Search,
  X,
} from 'lucide-react'
import type { ResearchMedia } from '@/lib/research-media'
import { GoogleImageSearchPanel } from '@/components/GoogleImageSearchPanel'

export interface ExplorerWebSource {
  id?: string | number
  title: string
  url: string
  snippet?: string
  sourceName?: string
  type?: string
}

type ExplorerTab = 'all' | 'web' | 'image' | 'video' | 'documents'
type SortMode = 'default' | 'title' | 'resolution'

export function ResearchMediaExplorer({
  topic,
  media,
  sources,
  loadingMore,
  hasMore,
  onLoadMore,
  onInsertIntoReport,
  providers,
}: {
  topic: string
  media: ResearchMedia[]
  sources: ExplorerWebSource[]
  loadingMore: boolean
  hasMore: boolean
  onLoadMore: (kind: 'all' | 'image' | 'video') => void
  onInsertIntoReport?: (markdown: string) => void
  providers?: { openverse: boolean; wikimedia: boolean; nasa: boolean; met: boolean; artic: boolean; googleImages: boolean; braveImages: boolean; pinterest: boolean; externalGoogleImages: boolean; externalPinterest: boolean; embeddedGoogleImages: boolean } | null
}) {
  const [tab, setTab] = useState<ExplorerTab>('all')
  const [filterQuery, setFilterQuery] = useState('')
  const [sortMode, setSortMode] = useState<SortMode>('default')
  const [brokenMedia, setBrokenMedia] = useState<Record<string, boolean>>({})
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [savedId, setSavedId] = useState<string | null>(null)
  const [previewItem, setPreviewItem] = useState<ResearchMedia | null>(null)
  const [showGoogleImages, setShowGoogleImages] = useState(false)

  const documentSources = useMemo(
    () =>
      sources.filter((s) => {
        const lower = `${s.url} ${s.title} ${s.type ?? ''}`.toLowerCase()
        return lower.includes('.pdf') || lower.includes('arxiv') || lower.includes('wikipedia') || lower.includes('docs') || lower.includes('paper')
      }),
    [sources],
  )

  const filteredMedia = useMemo(() => {
    const q = filterQuery.trim().toLowerCase()
    const base = media.filter((m) => {
      if (tab === 'image' && m.kind !== 'image') return false
      if (tab === 'video' && m.kind !== 'video') return false
      if (tab === 'web' || tab === 'documents') return false
      if (!q) return true
      return m.title.toLowerCase().includes(q) || (m.sourceLabel ?? '').toLowerCase().includes(q)
    })
    if (sortMode === 'title') {
      return [...base].sort((a, b) => a.title.localeCompare(b.title))
    }
    if (sortMode === 'resolution') {
      return [...base].sort((a, b) => ((b.width ?? 0) * (b.height ?? 0)) - ((a.width ?? 0) * (a.height ?? 0)))
    }
    return base
  }, [media, tab, filterQuery, sortMode])

  const filteredSources = useMemo(() => {
    if (tab === 'image' || tab === 'video') return []
    const list = tab === 'documents' ? documentSources : sources
    const q = filterQuery.trim().toLowerCase()
    const base = q
      ? list.filter((s) => s.title.toLowerCase().includes(q) || s.url.toLowerCase().includes(q) || (s.snippet ?? '').toLowerCase().includes(q))
      : list
    if (sortMode === 'title') {
      return [...base].sort((a, b) => a.title.localeCompare(b.title))
    }
    return base
  }, [tab, sources, documentSources, filterQuery, sortMode])

  function copyCitation(id: string, text: string) {
    navigator.clipboard.writeText(text).catch(() => {})
    setCopiedId(id)
    setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1500)
  }

  async function saveToProject(item: ResearchMedia) {
    try {
      const res = await fetch('/api/research/snapshots', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          topic: `${topic || 'Research'} — ${item.title}`,
          summary: `Saved ${item.kind} reference from ${item.sourceLabel ?? 'Wikimedia Commons'}: ${item.source}`,
          sources: [{ title: item.title, url: item.source }],
        }),
      })
      if (res.ok) {
        setSavedId(item.source)
        setTimeout(() => setSavedId((cur) => (cur === item.source ? null : cur)), 1800)
      }
    } catch {}
  }

  const imageCount = media.filter((m) => m.kind === 'image').length
  const videoCount = media.filter((m) => m.kind === 'video').length

  return (
    <section className="omni-card space-y-4 p-5" aria-label="Research Media Explorer">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-[var(--omni-text)]">
            Research Media Explorer ({media.length} media · {sources.length} sources)
          </h2>
          <p className="text-[11px] text-[var(--omni-text-muted)]">
            Filter, preview, cite, and insert attributed images, videos, and source documents.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {(
            [
              { id: 'all', label: `All Results (${media.length + sources.length})` },
              { id: 'web', label: `Web Sources (${sources.length})` },
              { id: 'image', label: `Images (${imageCount})` },
              { id: 'video', label: `Videos (${videoCount})` },
              { id: 'documents', label: `Documents (${documentSources.length})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                tab === t.id
                  ? 'bg-[var(--omni-accent-soft)] text-[var(--omni-accent)]'
                  : 'text-[var(--omni-text-muted)] hover:bg-[var(--omni-surface-2)]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--omni-text-subtle)]" />
          <input
            value={filterQuery}
            onChange={(e) => setFilterQuery(e.target.value)}
            placeholder="Filter results by title, domain, or keyword…"
            className="omni-input h-8 w-full pl-8 text-xs"
          />
        </div>
        <select
          aria-label="Sort explorer results"
          value={sortMode}
          onChange={(e) => setSortMode(e.target.value as SortMode)}
          className="omni-input h-8 w-auto text-xs"
        >
          <option value="default">Sort: Relevance</option>
          <option value="title">Sort: Title A–Z</option>
          <option value="resolution">Sort: Resolution</option>
        </select>
      </div>

      <div className="flex flex-wrap items-center gap-2" aria-label="Image search sources">
        <span className="text-[11px] text-[var(--omni-text-muted)]">Free providers:</span>
        {([
          ['openverse', 'Openverse'],
          ['wikimedia', 'Wikimedia'],
          ['nasa', 'NASA'],
          ['met', 'The Met'],
          ['artic', 'Art Institute of Chicago'],
        ] as const).map(([key, label]) => (
          <span key={key} title={providers?.[key] === false ? 'Provider temporarily unavailable; other free sources remain active.' : 'Free public image source'} className="rounded-full border border-[var(--omni-border)] px-2.5 py-1 text-[11px]">{label}</span>
        ))}
        {providers?.embeddedGoogleImages && (
          <>
            <span className="ml-1 text-[11px] text-[var(--omni-text-muted)]">Embedded image search:</span>
            <span className="rounded-full border border-[var(--omni-accent)]/30 bg-[var(--omni-accent-soft)] px-2.5 py-1 text-[11px] text-[var(--omni-accent)]">Google Images (embedded)</span>
          </>
        )}
        <span className="ml-1 text-[11px] text-[var(--omni-text-muted)]">External image search:</span>
        <a href={`https://www.google.com/search?tbm=isch&q=${encodeURIComponent(topic.trim())}`} target="_blank" rel="noopener noreferrer" className="text-[11px] text-[var(--omni-accent)] hover:underline">Google Images</a>
        <a href={`https://www.pinterest.com/search/pins/?q=${encodeURIComponent(topic.trim())}`} target="_blank" rel="noopener noreferrer" className="text-[11px] text-[var(--omni-accent)] hover:underline">Pinterest</a>
        <button
          type="button"
          onClick={() => setShowGoogleImages((shown) => !shown)}
          aria-expanded={showGoogleImages}
          className="rounded-md border border-[var(--omni-border)] px-2.5 py-1 text-[11px] text-[var(--omni-text)] hover:border-[var(--omni-accent)]"
        >
          {showGoogleImages ? 'Hide embedded Google Images' : 'Search Google Images here'}
        </button>
      </div>

      {showGoogleImages && <GoogleImageSearchPanel query={topic} autoSearch className="w-full" />}

      {filteredMedia.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredMedia.map((item) => {
            const isBroken = brokenMedia[item.source]
            const citation = `${item.title} (${item.sourceLabel ?? 'Wikimedia Commons'}): ${item.source}`
            return (
              <figure
                key={item.source}
                className="group flex min-w-0 flex-col overflow-hidden rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)] transition hover:border-[var(--omni-accent)]/40"
              >
                <div className="relative aspect-video w-full overflow-hidden bg-[var(--omni-surface-3)]">
                  {isBroken ? (
                    <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-[var(--omni-surface-2)] p-3 text-center text-[var(--omni-text-muted)]">
                      {item.kind === 'video' ? <Film className="h-6 w-6" /> : <ImageIcon className="h-6 w-6" />}
                      <span className="line-clamp-2 text-[11px] font-medium">{item.title}</span>
                    </div>
                  ) : item.kind === 'video' ? (
                    <video
                      controls
                      playsInline
                      preload="metadata"
                      poster={item.posterUrl}
                      src={item.url}
                      aria-label={item.title}
                      onError={() => setBrokenMedia((prev) => ({ ...prev, [item.source]: true }))}
                      className="h-full w-full bg-black object-contain"
                    />
                  ) : (
                    <a
                      href={item.source}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Open original ${item.sourceLabel ?? 'image'} source: ${item.title}`}
                      className="block h-full w-full"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={item.url}
                        alt={item.title}
                        loading="lazy"
                        onError={() => setBrokenMedia((prev) => ({ ...prev, [item.source]: true }))}
                        className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-[1.02]"
                      />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => setPreviewItem(item)}
                    aria-label={`Preview ${item.title}`}
                    className="absolute right-2 top-2 rounded-lg bg-black/65 p-1.5 text-white opacity-0 transition group-hover:opacity-100 hover:bg-black/85"
                  >
                    <Maximize2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                <figcaption className="flex flex-1 flex-col justify-between gap-2 p-3 text-xs">
                  <div>
                    <p className="line-clamp-2 break-words font-medium text-[var(--omni-text)]">{item.title}</p>
                    <p className="mt-0.5 text-[11px] text-[var(--omni-text-subtle)]">
                      {item.sourceLabel}
                      {item.width && item.height ? ` · ${item.width}×${item.height}` : ''}
                    </p>
                    {(item.creator || item.license || item.attribution) && (
                      <p className="mt-1 line-clamp-3 break-words text-[10px] text-[var(--omni-text-muted)]">
                        {[item.creator ? `Creator: ${item.creator}` : '', item.license ? `License: ${item.license}` : '', item.attribution].filter(Boolean).join(' · ')}
                        {item.licenseUrl && <> · <a href={item.licenseUrl} target="_blank" rel="noopener noreferrer" className="underline">License details</a></>}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--omni-border)] pt-2">
                    <button
                      type="button"
                      onClick={() => copyCitation(item.source, citation)}
                      className="inline-flex items-center gap-1 rounded-md border border-[var(--omni-border)] px-2 py-1 text-[10px] font-medium hover:border-[var(--omni-accent)]/50"
                    >
                      {copiedId === item.source ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                      {copiedId === item.source ? 'Copied' : 'Cite'}
                    </button>
                    {onInsertIntoReport && (
                      <button
                        type="button"
                        onClick={() => onInsertIntoReport(`\n\n- [${item.kind === 'video' ? 'Video' : 'Image'}: ${item.title}](${item.source}) — ${item.sourceLabel ?? 'Wikimedia Commons'}`)}
                        className="inline-flex items-center gap-1 rounded-md border border-[var(--omni-border)] px-2 py-1 text-[10px] font-medium hover:border-[var(--omni-accent)]/50"
                      >
                        Insert
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void saveToProject(item)}
                      className="inline-flex items-center gap-1 rounded-md border border-[var(--omni-border)] px-2 py-1 text-[10px] font-medium hover:border-[var(--omni-accent)]/50"
                    >
                      <BookmarkPlus className="h-3 w-3" />
                      {savedId === item.source ? 'Saved' : 'Save'}
                    </button>
                  </div>
                </figcaption>
              </figure>
            )
          })}
        </div>
      )}

      {filteredSources.length > 0 && (
        <div className="space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--omni-text-subtle)]">
            {tab === 'documents' ? 'Document References' : 'Web & Document Sources'} ({filteredSources.length})
          </p>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {filteredSources.map((src) => (
              <div
                key={src.url}
                className="flex flex-col justify-between gap-2 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)] p-3 text-xs"
              >
                <div>
                  <div className="flex items-start gap-2">
                    {tab === 'documents' ? (
                      <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--omni-accent)]" />
                    ) : (
                      <Globe className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--omni-accent)]" />
                    )}
                    <a
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="line-clamp-2 font-medium text-[var(--omni-accent)] hover:underline"
                    >
                      {src.title}
                    </a>
                  </div>
                  {src.snippet && (
                    <p className="mt-1 line-clamp-2 text-[11px] text-[var(--omni-text-muted)]">{src.snippet}</p>
                  )}
                </div>
                <div className="flex items-center justify-between text-[10px] text-[var(--omni-text-subtle)]">
                  <span className="truncate">{src.sourceName || (() => { try { return new URL(src.url).hostname } catch { return src.url } })()}</span>
                  <button
                    type="button"
                    onClick={() => copyCitation(src.url, `${src.title} — ${src.url}`)}
                    className="inline-flex items-center gap-1 rounded border border-[var(--omni-border)] px-1.5 py-0.5 hover:border-[var(--omni-accent)]/50"
                  >
                    {copiedId === src.url ? 'Copied' : 'Copy citation'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {topic.trim() && hasMore && (tab === 'all' || tab === 'image' || tab === 'video') && (
        <div className="flex justify-center pt-1">
          <button
            type="button"
            disabled={loadingMore}
            onClick={() => onLoadMore(tab === 'image' || tab === 'video' ? tab : 'all')}
            className="omni-btn-secondary h-8 px-4 text-xs"
          >
            {loadingMore ? 'Loading more…' : 'Load More Media'}
          </button>
        </div>
      )}

      {previewItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          onClick={() => setPreviewItem(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl overflow-hidden rounded-2xl border border-[var(--omni-border-strong)] bg-[var(--omni-surface)] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[var(--omni-border)] px-4 py-3">
              <p className="truncate text-sm font-semibold text-[var(--omni-text)]">{previewItem.title}</p>
              <button type="button" onClick={() => setPreviewItem(null)} className="rounded-lg p-1 hover:bg-[var(--omni-surface-2)]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="bg-black">
              {previewItem.kind === 'video' ? (
                <video controls autoPlay playsInline poster={previewItem.posterUrl} src={previewItem.fullUrl || previewItem.url} className="max-h-[70vh] w-full" />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={previewItem.fullUrl || previewItem.url} alt={previewItem.title} className="mx-auto max-h-[70vh] object-contain" />
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
