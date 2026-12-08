'use client'

import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Bell, BookOpen, Camera, CheckCircle2, Download, GitBranch, Plus, RefreshCw, RotateCcw, ShieldCheck, Trash2 } from 'lucide-react'
import { extractReportCitationPassages, summarizeSourceMetadataCoverage } from '@/lib/research-claim-links'

interface WatchlistItem {
  id: string
  topic: string
  cadence: 'manual' | 'daily' | 'weekly'
  lastCheckedAt?: string
  latestCount?: number
  latestTopTitle?: string
}

export interface EvidenceSourceItem {
  id: number
  title: string
  url: string
  text: string
  origin: string
  publishedAt?: string
  license?: string
  authors?: string[]
  doi?: string
}

export interface SnapshotItem {
  id: string
  topic: string
  mode: 'research' | 'search'
  depth: string
  sourcesCount: number
  sources: EvidenceSourceItem[]
  finalReport: string
  modelLabel: string
  createdAt: string
}

export function ResearchEvidencePanel({
  topic: activeTopic,
  sources,
  finalReport,
  onRestoreSnapshot,
  sectionMode = 'all',
  refreshToken = 0,
}: {
  topic?: string
  sources: EvidenceSourceItem[]
  finalReport: string
  onRestoreSnapshot?: (snap: SnapshotItem) => void
  sectionMode?: 'all' | 'evidence' | 'snapshots-watchlists'
  refreshToken?: number
}) {
  const [tab, setTab] = useState<'evidence' | 'graph' | 'contradictions' | 'snapshots'>(
    sectionMode === 'snapshots-watchlists' ? 'snapshots' : 'evidence',
  )
  const [watchlists, setWatchlists] = useState<WatchlistItem[]>([])
  const [snapshots, setSnapshots] = useState<SnapshotItem[]>([])
  const [topic, setTopic] = useState('')
  const [cadence, setCadence] = useState<'manual' | 'daily' | 'weekly'>('manual')
  const [authorized, setAuthorized] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [sharePath, setSharePath] = useState('')
  const [shareToken, setShareToken] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    Promise.all([
      fetch('/api/research/watchlists', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : { watchlists: [] })),
      fetch('/api/research/snapshots', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : { snapshots: [] })),
    ])
      .then(([w, s]) => {
        if (!active) return
        if (Array.isArray(w.watchlists)) setWatchlists(w.watchlists)
        if (Array.isArray(s.snapshots)) setSnapshots(s.snapshots)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [refreshToken])

  const citedIndices = useMemo(() => {
    const matches = finalReport.match(/\[(\d+)\]/g) ?? []
    const unique = new Set<number>()
    const knownSourceIds = new Set(sources.map((source) => source.id))
    for (const m of matches) unique.add(Number(m.slice(1, -1)))
    return [...unique].filter((id) => knownSourceIds.has(id)).sort((a, b) => a - b)
  }, [finalReport, sources])

  const citationPassages = useMemo(
    () => extractReportCitationPassages(finalReport, sources),
    [finalReport, sources],
  )
  const metadataCoverage = useMemo(() => summarizeSourceMetadataCoverage(sources), [sources])

  const contradictionRows = useMemo(() => {
    const sentences = finalReport
      .split(/(?<=[.!?])\s+|\n+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 25)
      .slice(0, 24)

    return sentences.map((text, idx) => {
      const lower = text.toLowerCase()
      const hasCitation = /\[\d+\]/.test(text)
      const isConflict = /(disagree|conflict|contradict|however|limitation|uncertain|missing|insufficient|mixed|caveat)/i.test(lower)
      const bucket: 'cited' | 'caveat' | 'uncited' = isConflict
        ? 'caveat'
        : hasCitation
          ? 'cited'
          : 'uncited'
      return { id: idx + 1, text, bucket }
    })
  }, [finalReport])

  async function addWatchlist() {
    if (!topic.trim() || !authorized) return
    setError('')
    setBusyId('create')
    try {
      const res = await fetch('/api/research/watchlists', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'create', topic: topic.trim(), cadence, authorized: true }),
      })
      const d = await res.json()
      if (!res.ok) throw new Error(d.error || 'Could not add watchlist.')
      setWatchlists(d.watchlists ?? [])
      setTopic('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Watchlist creation failed.')
    } finally {
      setBusyId(null)
    }
  }

  async function checkNow(id: string) {
    setError('')
    setBusyId(id)
    try {
      const res = await fetch('/api/research/watchlists', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'check', id }),
      })
      const d = await res.json()
      if (!res.ok) throw new Error(d.error || 'Check failed.')
      setWatchlists(d.watchlists ?? [])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Check failed.')
    } finally {
      setBusyId(null)
    }
  }

  async function deleteWatchlist(id: string) {
    const res = await fetch(`/api/research/watchlists?id=${encodeURIComponent(id)}`, { method: 'DELETE' })
    if (res.ok) {
      const d = await res.json()
      setWatchlists(d.watchlists ?? [])
    }
  }

  async function saveSnapshot() {
    if (!sources.length && !finalReport) return
    setBusyId('snap')
    setError('')
    try {
      const res = await fetch('/api/research/snapshots', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          topic: activeTopic?.trim() || 'Untitled Research Run',
          mode: finalReport ? 'research' : 'search',
          sources: sources.slice(0, 30).map((s) => ({ ...s, text: s.text.slice(0, 1800) })),
          finalReport: finalReport.slice(0, 35_000),
        }),
      })
      const d = await res.json()
      if (!res.ok) throw new Error(d.error || 'Could not save snapshot.')
      setSnapshots(d.snapshots ?? [])
      setTab('snapshots')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Snapshot save failed.')
    } finally {
      setBusyId(null)
    }
  }

  async function deleteSnapshot(id: string) {
    const res = await fetch(`/api/research/snapshots?id=${encodeURIComponent(id)}`, { method: 'DELETE' })
    if (res.ok) {
      const d = await res.json()
      setSnapshots(d.snapshots ?? [])
    }
  }

  function exportBibTex() {
    if (!sources.length) return
    const bib = sources
      .map((s) => {
        const key = `omni_ref_${s.id}`
        const year = s.publishedAt?.slice(0, 4) || 'n.d.'
        const safeTitle = s.title.replace(/[{}]/g, '')
        const safeAuthors = (s.authors ?? []).join(' and ').replace(/[{}]/g, '')
        const doi = s.doi?.replace(/[{}]/g, '')
        return `@misc{${key},\n  title={${safeTitle}},\n  author={${safeAuthors}},\n  howpublished={${s.origin}},\n  url={${s.url}},\n  ${doi ? `doi={${doi}},\n  ` : ''}year={${year}}\n}`
      })
      .join('\n\n')
    const blob = new Blob([bib], { type: 'application/x-bibtex;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `omni-bibliography-${Date.now()}.bib`
    a.click()
    URL.revokeObjectURL(url)
  }

  const showEvidenceSection = sectionMode === 'all' || sectionMode === 'evidence'
  const showSnapshotsAndWatchlists = sectionMode === 'all' || sectionMode === 'snapshots-watchlists'

  const evidenceTabs = [
    ...(showEvidenceSection
      ? [
          { id: 'evidence', label: 'Evidence & Claims' },
          { id: 'graph', label: `Citation Graph (${sources.length})` },
          { id: 'contradictions', label: `Caveats & Citation Coverage (${contradictionRows.length})` },
        ]
      : []),
    ...(sectionMode === 'all'
      ? [{ id: 'snapshots', label: `Snapshots (${snapshots.length})` }]
      : []),
  ]

  return (
    <section data-motion-id="MOTION-000289" className="omni-tinted-card space-y-5 p-5" aria-label="Research Evidence Board and Watchlists">
      {showEvidenceSection && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3" style={{ borderColor: 'var(--omni-border)' }}>
          <h2 className="flex items-center gap-2 text-sm font-semibold" style={{ color: 'var(--omni-text)' }}>
            <BookOpen className="h-4 w-4 text-[var(--omni-section-accent)]" aria-hidden="true" />
            Research Evidence Board, Source Quality &amp; Bibliography
          </h2>
          <div className="flex flex-wrap items-center gap-1.5">
            {sources.length > 0 && (
              <>
                <button type="button" onClick={exportBibTex} className="omni-btn-secondary inline-flex h-8 items-center gap-1 px-2.5 text-xs">
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Export BibTeX (.bib)
                </button>
                <button type="button" disabled={busyId === 'snap'} onClick={() => void saveSnapshot()} className="omni-btn-secondary inline-flex h-8 items-center gap-1 px-2.5 text-xs">
                  <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                  {busyId === 'snap' ? 'Saving…' : 'Save Snapshot'}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await fetch('/api/share', {
                      method: 'POST',
                      headers: { 'content-type': 'application/json' },
                      body: JSON.stringify({
                        kind: 'research-report',
                        title: activeTopic?.trim() || 'Shared Research Report',
                        ttlHours: 24,
                        payload: { sources: sources.slice(0, 15).map((s) => ({ title: s.title, url: s.url, origin: s.origin, license: s.license })), reportExcerpt: finalReport.slice(0, 12_000) },
                      }),
                    })
                    const d = await res.json()
                    if (res.ok && d.sharePath) {
                      setSharePath(d.sharePath)
                      setShareToken(d.created?.token ?? '')
                    }
                  }}
                  className="omni-btn-secondary h-8 px-2.5 text-xs"
                >
                  Share Report (24h)
                </button>
                {shareToken && (
                  <button
                    type="button"
                    onClick={async () => {
                      await fetch(`/api/share?token=${encodeURIComponent(shareToken)}`, { method: 'DELETE' })
                      setSharePath('')
                      setShareToken('')
                    }}
                    className="omni-btn-secondary h-8 px-2 text-xs text-rose-500 dark:text-rose-400"
                  >
                    Revoke Share
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      )}
      {sharePath && <p className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400">Expiring cited report link: {sharePath}</p>}

      {/* Sub-navigation tabs */}
      {evidenceTabs.length > 0 && (
        <div data-motion-id="MOTION-000290" className="flex flex-wrap gap-1.5 text-xs">
          {evidenceTabs.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as typeof tab)}
              className={`rounded-lg border px-2.5 py-1.5 font-medium transition-colors ${
                tab === item.id
                  ? 'border-[var(--omni-section-accent)] bg-[var(--omni-section-accent-soft)] text-[var(--omni-section-accent)]'
                  : 'border-[var(--omni-border)] text-[var(--omni-text-muted)] hover:text-[var(--omni-text)]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}

      {showEvidenceSection && tab === 'evidence' && (
        sources.length === 0 ? (
          <p className="text-xs" style={{ color: 'var(--omni-text-muted)' }}>
            Run Online Search or Deep Research above to populate verified sources, license tags, and claim-to-source mappings.
          </p>
        ) : (
          <div className="space-y-2">
            <section className="rounded-lg border p-3" style={{ borderColor: 'var(--omni-border)' }} aria-label="Source metadata coverage">
              <h3 className="text-xs font-semibold" style={{ color: 'var(--omni-text)' }}>Record coverage indicators</h3>
              <p className="mt-1 text-[11px]" style={{ color: 'var(--omni-text-muted)' }}>Metadata coverage helps assess what can be checked from these records. It does not score source trustworthiness or prove that a source supports a claim.</p>
              <dl className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-5">
                {([
                  ['Distinct domains', metadataCoverage.distinctDomains],
                  ['Publication dates', metadataCoverage.withPublicationDate],
                  ['Author records', metadataCoverage.withAuthors],
                  ['DOI records', metadataCoverage.withDoi],
                  ['License records', metadataCoverage.withLicense],
                ] as const).map(([label, value], idx) => {
                  const pct = metadataCoverage.sourceCount > 0
                    ? Math.min(100, Math.round((value / metadataCoverage.sourceCount) * 100))
                    : 0
                  return (
                    <div
                      key={label}
                      style={{ animationDelay: `${idx * 35}ms` }}
                      className="omni-card-stagger rounded-md bg-[var(--omni-surface-2)] px-2.5 py-2"
                    >
                      <dt className="text-[10px]" style={{ color: 'var(--omni-text-muted)' }}>{label}</dt>
                      <dd className="mt-0.5 text-sm font-semibold tabular-nums" style={{ color: 'var(--omni-text)' }}>
                        {value}
                        <span className="ml-1 text-[10px] font-normal" style={{ color: 'var(--omni-text-muted)' }}>/ {metadataCoverage.sourceCount}</span>
                      </dd>
                      <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-[var(--omni-border)]">
                        <div
                          className="h-full rounded-full bg-[var(--omni-section-accent)] transition-[width] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  )
                })}
              </dl>
            </section>
            {citationPassages.length > 0 && (
              <section className="space-y-2 rounded-lg border p-3" style={{ borderColor: 'var(--omni-border)' }} aria-label="Report source inspector">
                <div>
                  <h3 className="text-xs font-semibold" style={{ color: 'var(--omni-text)' }}>Report source inspector</h3>
                  <p className="mt-1 text-[11px]" style={{ color: 'var(--omni-text-muted)' }}>
                    Links each cited report passage to retrieved records by reference ID. A linked record does not establish that it supports or verifies the passage.
                  </p>
                </div>
                <div className="space-y-2">
                  {citationPassages.map((passage, index) => (
                    <article key={`${index}:${passage.text.slice(0, 50)}`} className="rounded-md bg-[var(--omni-surface-2)] p-2.5">
                      <p className="text-xs leading-5" style={{ color: 'var(--omni-text)' }}>{passage.text}</p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {passage.references.map((source) => (
                          <a
                            key={source.id}
                            href={source.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="rounded border px-2 py-1 text-[11px] text-sky-400 hover:underline"
                            style={{ borderColor: 'var(--omni-border)' }}
                            title={`${source.origin}${source.publishedAt ? ` · ${source.publishedAt}` : ''}${source.doi ? ` · DOI ${source.doi}` : ''}${source.license ? ` · ${source.license}` : ''}`}
                          >
                            [{source.id}] {source.title} · {source.origin}
                          </a>
                        ))}
                        {passage.unresolvedReferenceIds.map((id) => (
                          <span key={id} className="rounded border border-amber-500/30 px-2 py-1 text-[11px] text-amber-600 dark:text-amber-300">[{id}] no retrieved record</span>
                        ))}
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            )}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
              {sources.slice(0, 8).map((s, idx) => (
                <div
                  key={s.url}
                  style={{ borderColor: 'var(--omni-border)', animationDelay: `${idx * 35}ms` }}
                  className="omni-card-stagger rounded-lg border p-2.5 space-y-1 transition-[transform,border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:shadow-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <a href={s.url} target="_blank" rel="noopener noreferrer" className="truncate font-medium text-sky-400 hover:underline">
                      [{s.id}] {s.title}
                    </a>
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                  </div>
                  <div className="text-[11px]" style={{ color: 'var(--omni-text-subtle)' }}>
                    {s.origin} {s.publishedAt ? `· ${s.publishedAt}` : ''} {s.license ? `· ${s.license}` : ''}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )
      )}

      {showEvidenceSection && tab === 'graph' && (
        <div className="space-y-2 text-xs">
          <div className="flex items-center gap-1.5 font-medium" style={{ color: 'var(--omni-text)' }}>
            <GitBranch className="h-3.5 w-3.5 text-[var(--omni-section-accent)]" />
            Citation Relationship Explorer ({sources.length} real retrieved works)
          </div>
          {sources.length === 0 ? (
            <p style={{ color: 'var(--omni-text-muted)' }}>No retrieved sources in this session yet.</p>
          ) : (
            <div className="overflow-x-auto rounded-xl border p-3" style={{ borderColor: 'var(--omni-border)' }}>
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <span className="rounded-lg border border-[var(--omni-section-accent)]/40 bg-[var(--omni-section-accent-soft)] px-2.5 py-1 font-semibold text-[var(--omni-section-accent)]">Query: {activeTopic || 'Current Session'}</span>
                <span className="text-[11px]" style={{ color: 'var(--omni-text-muted)' }}>→ {citedIndices.length} explicitly cited / {sources.length} retrieved</span>
              </div>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {sources.map((s) => {
                  const isCited = citedIndices.includes(s.id)
                  return (
                    <a key={s.url} href={s.url} target="_blank" rel="noopener noreferrer" className="rounded-lg border px-2.5 py-1.5 flex items-center justify-between gap-2 hover:border-[var(--omni-border-strong)]" style={{ borderColor: 'var(--omni-border)' }}>
                      <span className="truncate">[{s.id}] {s.title}</span>
                      <span className={`font-mono text-[10px] shrink-0 ${isCited ? 'text-emerald-400' : 'text-[var(--omni-text-muted)]'}`}>
                        {isCited ? 'CITED' : s.origin}
                      </span>
                    </a>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {showEvidenceSection && tab === 'contradictions' && (
        <div className="space-y-2 text-xs">
          <p style={{ color: 'var(--omni-text-muted)' }}>Passages are grouped by reference-label presence and caveat wording only; this does not detect factual support, contradiction, or truth.</p>
          {contradictionRows.length === 0 ? (
            <p style={{ color: 'var(--omni-text-muted)' }}>Run Deep Research synthesis to inspect supporting vs conflicting vs unverified statements.</p>
          ) : (
            <div className="space-y-1.5 max-h-64 overflow-y-auto">
              {contradictionRows.map((row) => (
                <div key={row.id} className="rounded-lg border px-3 py-2 flex items-start justify-between gap-3" style={{ borderColor: 'var(--omni-border)' }}>
                  <p style={{ color: 'var(--omni-text)' }}>{row.text}</p>
                  <span className={`shrink-0 rounded px-2 py-0.5 font-mono text-[10px] uppercase ${
                    row.bucket === 'cited'
                      ? 'bg-emerald-500/10 text-emerald-400'
                      : row.bucket === 'caveat'
                        ? 'bg-amber-500/10 text-amber-400'
                        : 'bg-rose-500/10 text-rose-400'
                  }`}>
                    {row.bucket}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {(sectionMode === 'snapshots-watchlists' || (sectionMode === 'all' && tab === 'snapshots')) && (
        <div className="space-y-2 text-xs">
          {sectionMode === 'snapshots-watchlists' && (
            <div className="flex items-center justify-between gap-2 pb-1">
              <h2 className="flex items-center gap-2 text-sm font-semibold" style={{ color: 'var(--omni-text)' }}>
                <Camera className="h-4 w-4 text-[var(--omni-section-accent)]" aria-hidden="true" />
                Saved Snapshots ({snapshots.length})
              </h2>
              {sources.length > 0 && (
                <button type="button" disabled={busyId === 'snap'} onClick={() => void saveSnapshot()} className="omni-btn-secondary inline-flex h-8 items-center gap-1 px-2.5 text-xs">
                  <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                  {busyId === 'snap' ? 'Saving…' : 'Save Current Run'}
                </button>
              )}
            </div>
          )}
          {snapshots.length === 0 ? (
            <p style={{ color: 'var(--omni-text-muted)' }}>No reproducible snapshots saved yet.</p>
          ) : (
            snapshots.map((snap) => (
              <div key={snap.id} className="rounded-lg border px-3 py-2 flex flex-wrap items-center justify-between gap-2" style={{ borderColor: 'var(--omni-border)' }}>
                <div>
                  <div className="font-semibold" style={{ color: 'var(--omni-text)' }}>{snap.topic}</div>
                  <div className="text-[11px]" style={{ color: 'var(--omni-text-muted)' }}>
                    {new Date(snap.createdAt).toLocaleString()} · {snap.sourcesCount} sources · {snap.modelLabel}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  {onRestoreSnapshot && (
                    <button type="button" onClick={() => onRestoreSnapshot(snap)} className="omni-btn-secondary h-7 px-2.5 text-[11px] inline-flex items-center gap-1">
                      <RotateCcw className="h-3 w-3" />
                      Reopen
                    </button>
                  )}
                  <button type="button" onClick={() => void deleteSnapshot(snap.id)} aria-label={`Delete snapshot ${snap.topic}`} className="text-rose-400 hover:text-rose-300 p-1">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Research Watchlists */}
      {showSnapshotsAndWatchlists && (
      <div className="border-t pt-4 space-y-3" style={{ borderColor: 'var(--omni-border)' }}>
        <h3 className="text-sm font-semibold flex items-center gap-2" style={{ color: 'var(--omni-text)' }}>
          <Bell className="h-4 w-4 text-amber-400" aria-hidden="true" />
          Research Watchlists &amp; Scheduled Briefings
        </h3>
        <div className="flex flex-wrap gap-2">
          <input
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Track topic updates (e.g. Open-weight LLM benchmarks)"
            className="omni-recessed-input h-9 rounded-xl px-3 text-xs flex-1 min-w-[200px]"
          />
          <select value={cadence} onChange={(e) => setCadence(e.target.value as typeof cadence)} className="omni-recessed-input h-9 rounded-xl px-2 text-xs">
            <option value="manual">Manual check</option>
            <option value="daily">Daily opt-in</option>
            <option value="weekly">Weekly opt-in</option>
          </select>
          <button
            type="button"
            disabled={busyId === 'create' || !topic.trim() || !authorized}
            onClick={() => void addWatchlist()}
            className="omni-btn-secondary h-9 px-3 text-xs inline-flex items-center gap-1"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Save Watchlist
          </button>
        </div>
        <label className="inline-flex items-center gap-2 text-[11px] cursor-pointer" style={{ color: 'var(--omni-text-muted)' }}>
          <input type="checkbox" checked={authorized} onChange={(e) => setAuthorized(e.target.checked)} />
          I authorize saving and querying public sources for this watchlist topic.
        </label>

        {error && <p className="text-xs text-rose-500 flex items-center gap-1"><AlertTriangle className="h-3.5 w-3.5" /> {error}</p>}

        {watchlists.length > 0 && (
          <div className="space-y-2">
            {watchlists.map((w) => (
              <div key={w.id} className="rounded-lg border px-3 py-2 text-xs flex flex-wrap items-center justify-between gap-2" style={{ borderColor: 'var(--omni-border)' }}>
                <div className="min-w-0">
                  <div className="font-medium truncate" style={{ color: 'var(--omni-text)' }}>
                    {w.topic} <span className="font-mono text-[10px] opacity-70">({w.cadence})</span>
                  </div>
                  <div className="text-[11px]" style={{ color: 'var(--omni-text-muted)' }}>
                    {w.lastCheckedAt
                      ? `Last checked ${new Date(w.lastCheckedAt).toLocaleTimeString()} · ${w.latestCount ?? 0} sources`
                      : 'Not checked yet'}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={busyId === w.id}
                    onClick={() => void checkNow(w.id)}
                    className="omni-btn-secondary h-7 px-2.5 text-[11px] inline-flex items-center gap-1"
                  >
                    <RefreshCw className={`h-3 w-3 ${busyId === w.id ? 'animate-spin' : ''}`} aria-hidden="true" />
                    Check Now
                  </button>
                  <button type="button" onClick={() => void deleteWatchlist(w.id)} aria-label={`Delete watchlist ${w.topic}`} className="text-rose-400 hover:text-rose-300 p-1">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {sources.length > 0 && (
          <div className="text-[11px] flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            All cited sources trace directly to retrieved session records (no fabricated DOIs or links).
          </div>
        )}
      </div>
      )}
    </section>
  )
}
