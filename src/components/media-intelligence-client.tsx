'use client'

import { Suspense, lazy, useEffect, useState, type ChangeEvent } from 'react'
import { FileAudio, Search, Sparkles, Trash2, Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useMotion } from '@/providers/MotionProvider'

const ProceduralMotionSurface = lazy(() =>
  import('@/components/motion/ProceduralMotionSurface').then((mod) => ({
    default: mod.ProceduralMotionSurface,
  })),
)

export function MediaIntelligenceClient() {
  const { effectiveQuality } = useMotion()
  const isStatic = effectiveQuality === 'static'

  const [mediaUrl, setMediaUrl] = useState('')
  const [mediaName, setMediaName] = useState('')
  const [mediaKind, setMediaKind] = useState<'audio' | 'video'>('audio')
  const [transcript, setTranscript] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [summary, setSummary] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    return () => {
      if (mediaUrl) URL.revokeObjectURL(mediaUrl)
    }
  }, [mediaUrl])

  function handleFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setError('')
    if (mediaUrl) URL.revokeObjectURL(mediaUrl)
    setMediaUrl(URL.createObjectURL(file))
    setMediaName(file.name)
    setMediaKind(file.type.startsWith('video/') ? 'video' : 'audio')
  }

  function clearMedia() {
    if (mediaUrl) URL.revokeObjectURL(mediaUrl)
    setMediaUrl('')
    setMediaName('')
  }

  async function summarizeTranscript() {
    if (!transcript.trim() || busy) return
    setBusy(true)
    setError('')
    try {
      const res = await fetch('/api/workflows/run', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          input: transcript.trim().slice(0, 3800),
          steps: [
            {
              id: 'summarize',
              title: 'Media Summary & Key Points',
              promptTemplate: 'Summarize this audio/video transcript and list key moments and topics:\n\n{{input}}',
            },
          ],
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Summarization failed.')
      setSummary(data.finalOutput || '')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Summarization failed.')
    } finally {
      setBusy(false)
    }
  }

  const lines = transcript ? transcript.split('\n') : []
  const filteredLines = lines.filter(
    (line) => !searchQuery.trim() || line.toLowerCase().includes(searchQuery.toLowerCase()),
  )

  return (
    <div className="omni-shell min-h-full">
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--omni-border)] pb-5">
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--omni-accent)]">
              Media Intelligence
            </p>
            <h1 className="mt-1 text-xl font-semibold tracking-tight text-[var(--omni-text)]">
              Audio &amp; Video Transcript Analysis
            </h1>
            <p className="mt-1 text-xs text-[var(--omni-text-muted)]">
              Inspect local audio/video playback, filter transcript lines, and synthesize structured summaries.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {mediaUrl && (
              <Button type="button" variant="outline" size="sm" onClick={clearMedia}>
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Clear Media
              </Button>
            )}
            <label className="omni-btn-primary inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg px-3 text-xs font-medium">
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Load Media</span>
              <input type="file" accept="audio/*,video/*" onChange={handleFile} className="hidden" />
            </label>
          </div>
        </header>

        {error && (
          <p
            role="alert"
            className="rounded-xl border border-[var(--omni-danger)]/30 bg-[var(--omni-danger)]/10 px-4 py-2.5 text-xs text-[var(--omni-danger)]"
          >
            {error}
          </p>
        )}

        <section
          data-motion-id="MOTION-000296"
          className="omni-section-settle relative overflow-hidden rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface)] p-4"
        >
          {mediaUrl ? (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs text-[var(--omni-text-muted)]">
                <span className="truncate font-medium text-[var(--omni-text)]">{mediaName}</span>
                <span className="font-mono uppercase">{mediaKind}</span>
              </div>
              {mediaKind === 'video' ? (
                <video src={mediaUrl} controls className="max-h-80 w-full rounded-lg border border-[var(--omni-border)] bg-black" />
              ) : (
                <audio src={mediaUrl} controls className="w-full" />
              )}
            </div>
          ) : (
            <div className="relative flex flex-col items-center justify-center overflow-hidden rounded-lg border border-dashed border-[var(--omni-border-strong)] bg-[var(--omni-canvas)] py-10 text-center">
              {!isStatic && (
                <Suspense fallback={null}>
                  <ProceduralMotionSurface
                    recipe="voronoi-prism"
                    className="pointer-events-none absolute inset-0 opacity-40"
                    intensity={0.7}
                  />
                </Suspense>
              )}
              <FileAudio className="relative z-10 h-8 w-8 text-[var(--omni-text-subtle)]" aria-hidden="true" />
              <p className="relative z-10 mt-2.5 text-xs text-[var(--omni-text-muted)]">
                Load a local audio or video file to preview alongside its transcript.
              </p>
            </div>
          )}
        </section>

        <div data-motion-id="MOTION-000297" className="omni-card-stagger grid gap-5 lg:grid-cols-2">
          <section className="flex flex-col space-y-3 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label htmlFor="media-transcript" className="text-xs font-semibold">
                Transcript
              </Label>
              <div className="relative w-48">
                <Search
                  className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--omni-text-subtle)]"
                  aria-hidden="true"
                />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter transcript…"
                  aria-label="Filter transcript"
                  className="h-8 pl-8 text-xs"
                />
              </div>
            </div>
            <textarea
              id="media-transcript"
              rows={10}
              value={transcript}
              onChange={(e) => setTranscript(e.target.value)}
              placeholder="Paste or edit transcript text with timestamps…"
              className="w-full flex-1 rounded-lg border border-[var(--omni-border)] bg-[var(--omni-surface-2)] p-3 text-xs leading-relaxed text-[var(--omni-text)] placeholder:text-[var(--omni-text-subtle)] focus:border-[var(--omni-accent)] focus:bg-[var(--omni-surface)] focus:outline-none focus:ring-2 focus:ring-[var(--omni-ring)]"
            />
            {searchQuery.trim() && (
              <div className="space-y-1.5 border-t border-[var(--omni-border)] pt-2.5">
                <p className="font-mono text-[11px] text-[var(--omni-text-muted)]">
                  Matching lines: {filteredLines.length} of {lines.length}
                </p>
                {filteredLines.length > 0 && (
                  <div className="max-h-28 space-y-1 overflow-y-auto rounded-lg border border-[var(--omni-border)] bg-[var(--omni-canvas)] p-2 text-xs text-[var(--omni-text)]">
                    {filteredLines.slice(0, 20).map((line, i) => (
                      <p key={i} className="truncate font-mono text-[11px]">
                        {line}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>

          <section
            data-motion-id="MOTION-000298"
            className="omni-tab-enter flex flex-col space-y-3 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface)] p-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-semibold text-[var(--omni-text)]">AI Summary &amp; Highlights</h2>
              <Button
                type="button"
                size="sm"
                disabled={busy || !transcript.trim()}
                onClick={() => void summarizeTranscript()}
                className="h-8 px-3 text-xs"
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                {busy ? 'Analyzing…' : 'Summarize'}
              </Button>
            </div>
            <div className="min-h-[240px] flex-1 whitespace-pre-wrap rounded-lg border border-[var(--omni-border)] bg-[var(--omni-canvas)] p-3.5 text-xs leading-relaxed text-[var(--omni-text-muted)]">
              {summary || 'Paste a transcript and click Summarize to extract key points and topics.'}
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
