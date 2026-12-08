'use client'

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Film,
  LoaderCircle,
  Play,
  Radio,
  Search,
  ShieldCheck,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react'
import type { SafeVideoDuration, SafeVideoItem } from '@/app/api/media/safe-video-search/route'
import { usePresenceState } from '@/lib/motion/presence'

export interface SafeVideoSearchGalleryProps {
  initialQuery?: string
  compact?: boolean
}

const QUICK_CHIPS = [
  'Nature',
  'Space',
  'Technology',
  'Ocean',
  'Architecture',
  'Timelapse',
  'City',
  'Science',
] as const

const DURATION_OPTIONS: ReadonlyArray<{ value: SafeVideoDuration; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'short', label: 'Short' },
  { value: 'medium', label: 'Medium' },
  { value: 'long', label: 'Long' },
]

const SAVED_STORAGE_KEY = 'omni_safe_video_saved_v1'

function readSavedVideos(): SafeVideoItem[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(SAVED_STORAGE_KEY)
    return raw ? (JSON.parse(raw) as SafeVideoItem[]) : []
  } catch {
    return []
  }
}

function writeSavedVideos(items: SafeVideoItem[]) {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify(items.slice(0, 60)))
  } catch {
    // Ignore storage quota errors
  }
}

export function SafeVideoSearchGallery({
  initialQuery = '',
  compact = false,
}: SafeVideoSearchGalleryProps) {
  const defaultQuery = initialQuery.trim() || 'Nature'
  const [queryInput, setQueryInput] = useState(defaultQuery)
  const [activeQuery, setActiveQuery] = useState(defaultQuery)
  const [duration, setDuration] = useState<SafeVideoDuration>('all')
  const [page, setPage] = useState(1)
  const [livePreviews, setLivePreviews] = useState(true)
  const [viewTab, setViewTab] = useState<'results' | 'saved'>('results')

  const [items, setItems] = useState<SafeVideoItem[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [offline, setOffline] = useState(false)
  const [error, setError] = useState('')

  const [savedItems, setSavedItems] = useState<SafeVideoItem[]>([])
  const [selectedVideo, setSelectedVideo] = useState<SafeVideoItem | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const modalPresence = usePresenceState(modalOpen && Boolean(selectedVideo), 200)
  const [prevInitialQuery, setPrevInitialQuery] = useState(initialQuery)
  const dialogRef = useRef<HTMLDialogElement | null>(null)
  const abortRef = useRef<AbortController | null>(null)

  if (initialQuery !== prevInitialQuery) {
    setPrevInitialQuery(initialQuery)
    const trimmed = initialQuery.trim()
    if (trimmed && trimmed !== activeQuery) {
      setQueryInput(trimmed)
      setActiveQuery(trimmed)
      setPage(1)
      setViewTab('results')
    }
  }

  useEffect(() => {
    const rafId = window.requestAnimationFrame(() => {
      setSavedItems(readSavedVideos())
    })
    return () => window.cancelAnimationFrame(rafId)
  }, [])

  const runSearch = useCallback(
    async (q: string, targetPage: number, targetDuration: SafeVideoDuration) => {
      const trimmed = q.trim()
      if (!trimmed) {
        setItems([])
        setTotal(0)
        return
      }

      if (abortRef.current) {
        abortRef.current.abort()
      }
      const controller = new AbortController()
      abortRef.current = controller

      setLoading(true)
      setError('')
      setOffline(false)

      try {
        const params = new URLSearchParams({
          q: trimmed,
          page: String(targetPage),
          duration: targetDuration,
        })
        const res = await fetch(`/api/media/safe-video-search?${params.toString()}`, {
          signal: controller.signal,
        })
        if (!res.ok) {
          const body = (await res.json().catch(() => ({}))) as { error?: string }
          throw new Error(body.error || 'Failed to search videos')
        }
        const data = (await res.json()) as {
          items?: SafeVideoItem[]
          total?: number
          page?: number
          offline?: boolean
        }
        setItems(data.items ?? [])
        setTotal(data.total ?? 0)
        setOffline(Boolean(data.offline))
      } catch (err) {
        if (controller.signal.aborted) return
        setError(err instanceof Error ? err.message : 'Unable to load video results')
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false)
        }
      }
    },
    [],
  )

  useEffect(() => {
    const rafId = window.requestAnimationFrame(() => {
      void runSearch(activeQuery, page, duration)
    })
    return () => {
      window.cancelAnimationFrame(rafId)
    }
  }, [activeQuery, page, duration, runSearch])

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (modalPresence.rendered && selectedVideo) {
      if (!dialog.open) dialog.showModal()
    } else if (dialog.open) {
      dialog.close()
    }
  }, [modalPresence.rendered, selectedVideo])

  const openPreviewModal = useCallback((video: SafeVideoItem) => {
    setSelectedVideo(video)
    setModalOpen(true)
  }, [])

  const closePreviewModal = useCallback(() => {
    setModalOpen(false)
  }, [])

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const trimmed = queryInput.trim()
    if (!trimmed) return
    setViewTab('results')
    setPage(1)
    setActiveQuery(trimmed)
  }

  const handleChipClick = (chip: string) => {
    setQueryInput(chip)
    setViewTab('results')
    setPage(1)
    setActiveQuery(chip)
  }

  const isSaved = useCallback(
    (id: string) => savedItems.some((item) => item.id === id),
    [savedItems],
  )

  const toggleSave = useCallback((video: SafeVideoItem) => {
    setSavedItems((prev) => {
      const exists = prev.some((item) => item.id === video.id)
      const next = exists ? prev.filter((item) => item.id !== video.id) : [video, ...prev]
      writeSavedVideos(next)
      return next
    })
  }, [])

  const displayedItems = viewTab === 'saved' ? savedItems : items

  return (
    <div className={compact ? 'space-y-4' : 'mx-auto max-w-[1440px] space-y-5 px-4 py-5 sm:px-6'}>
      {/* Search & Controls Header */}
      <div className="rounded-2xl border border-[var(--omni-border)] bg-[var(--omni-surface)] p-4 shadow-[var(--omni-shadow-xs)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[var(--omni-text)]">
                Family-Safe Video Search
              </h2>
              <p className="text-[11px] text-[var(--omni-text-muted)]">
                Public SFW video clips from Internet Archive &amp; Wikimedia Commons
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Results / Saved Switcher */}
            <div className="inline-flex rounded-lg border border-[var(--omni-border)] bg-[var(--omni-surface-2)] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setViewTab('results')}
                className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                  viewTab === 'results'
                    ? 'bg-[var(--omni-surface)] text-[var(--omni-text)] shadow-xs'
                    : 'text-[var(--omni-text-muted)] hover:text-[var(--omni-text)]'
                }`}
              >
                Results {total > 0 ? `(${items.length})` : ''}
              </button>
              <button
                type="button"
                onClick={() => setViewTab('saved')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition-colors ${
                  viewTab === 'saved'
                    ? 'bg-[var(--omni-surface)] text-[var(--omni-text)] shadow-xs'
                    : 'text-[var(--omni-text-muted)] hover:text-[var(--omni-text)]'
                }`}
              >
                <Bookmark className="h-3 w-3" aria-hidden="true" />
                <span>Saved ({savedItems.length})</span>
              </button>
            </div>

            {/* Live Previews Toggle */}
            <button
              type="button"
              role="switch"
              aria-checked={livePreviews}
              onClick={() => setLivePreviews((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                livePreviews
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : 'border-[var(--omni-border)] bg-[var(--omni-surface-2)] text-[var(--omni-text-muted)]'
              }`}
              title="Automatically play muted video previews for visible cards"
            >
              <Radio className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Live Previews</span>
              <span className="font-mono text-[10px] uppercase">
                {livePreviews ? 'ON' : 'OFF'}
              </span>
            </button>
          </div>
        </div>

        {/* Search Form + Duration Filter */}
        <form onSubmit={handleSubmit} className="mt-3.5 flex flex-wrap items-center gap-2">
          <div className="relative min-w-[220px] flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--omni-text-subtle)]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              placeholder="Search family-safe videos (e.g. ocean waves, mars rover, city timelapse)…"
              aria-label="Search family-safe videos"
              className="h-9 w-full rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)] pl-9 pr-3 text-xs text-[var(--omni-text)] placeholder:text-[var(--omni-text-subtle)] focus:border-[var(--omni-accent)] focus:outline-none"
            />
          </div>

          <div
            className="inline-flex items-center gap-1 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)] p-1"
            role="group"
            aria-label="Video duration filter"
          >
            {DURATION_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  setDuration(opt.value)
                  setPage(1)
                  setViewTab('results')
                }}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                  duration === opt.value
                    ? 'bg-[var(--omni-surface)] text-[var(--omni-text)] shadow-xs'
                    : 'text-[var(--omni-text-muted)] hover:text-[var(--omni-text)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="submit"
            disabled={loading || !queryInput.trim()}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--omni-accent)] px-4 text-xs font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-50"
          >
            {loading ? (
              <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>Search</span>
          </button>
        </form>

        {/* SFW Quick Chips */}
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-medium text-[var(--omni-text-subtle)]">Explore:</span>
          {QUICK_CHIPS.map((chip) => {
            const isCurrent = activeQuery.toLowerCase() === chip.toLowerCase() && viewTab === 'results'
            return (
              <button
                key={chip}
                type="button"
                onClick={() => handleChipClick(chip)}
                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                  isCurrent
                    ? 'border-[var(--omni-accent)] bg-[var(--omni-accent)]/10 text-[var(--omni-accent)]'
                    : 'border-[var(--omni-border)] bg-[var(--omni-surface-2)] text-[var(--omni-text-muted)] hover:text-[var(--omni-text)]'
                }`}
              >
                {chip}
              </button>
            )
          })}
        </div>
      </div>

      {/* Status Messages */}
      {error && (
        <div
          className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-600 dark:text-rose-300"
          role="alert"
        >
          {error}
        </div>
      )}

      {offline && !loading && (
        <div className="flex items-center gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-700 dark:text-amber-300">
          <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            Public video providers are currently unreachable. Check your connection or try again in a moment.
          </span>
        </div>
      )}

      {/* Video Grid */}
      {loading ? (
        <div
          className={`grid gap-4 ${
            compact
              ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
              : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
          }`}
        >
          {Array.from({ length: compact ? 6 : 8 }).map((_, idx) => (
            <div
              key={idx}
              className="overflow-hidden rounded-2xl border border-[var(--omni-border)] bg-[var(--omni-surface)]"
            >
              <div className="aspect-video animate-pulse bg-[var(--omni-surface-2)]" />
              <div className="space-y-2 p-3">
                <div className="h-3.5 w-3/4 animate-pulse rounded bg-[var(--omni-surface-2)]" />
                <div className="h-3 w-1/2 animate-pulse rounded bg-[var(--omni-surface-2)]" />
              </div>
            </div>
          ))}
        </div>
      ) : displayedItems.length === 0 ? (
        <div className="rounded-2xl border border-[var(--omni-border)] bg-[var(--omni-surface)] px-6 py-12 text-center">
          <Film className="mx-auto mb-2.5 h-8 w-8 text-[var(--omni-text-subtle)]" aria-hidden="true" />
          <p className="text-sm font-medium text-[var(--omni-text)]">
            {viewTab === 'saved' ? 'No saved videos yet' : 'No family-safe videos found'}
          </p>
          <p className="mt-1 text-xs text-[var(--omni-text-muted)]">
            {viewTab === 'saved'
              ? 'Click the bookmark icon on any video to save it here for quick reference.'
              : 'Try another SFW search term or switch the duration filter to All.'}
          </p>
        </div>
      ) : (
        <div
          data-motion-id="MOTION-000215"
          className={`grid gap-4 ${
            compact
              ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
              : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
          }`}
        >
          {displayedItems.map((video, index) => (
            <VideoPreviewCard
              key={video.id}
              video={video}
              index={index}
              livePreviews={livePreviews}
              saved={isSaved(video.id)}
              onOpen={() => openPreviewModal(video)}
              onToggleSave={() => toggleSave(video)}
            />
          ))}
        </div>
      )}

      {/* Pagination */}
      {viewTab === 'results' && !loading && items.length > 0 && (
        <div className="flex items-center justify-between rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface)] px-4 py-2.5 text-xs">
          <span className="text-[var(--omni-text-muted)]">
            Page <strong className="text-[var(--omni-text)]">{page}</strong> of 10
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--omni-border)] bg-[var(--omni-surface-2)] px-2.5 py-1 font-medium text-[var(--omni-text)] disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Prev</span>
            </button>
            <button
              type="button"
              onClick={() => setPage((p) => Math.min(10, p + 1))}
              disabled={page >= 10}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--omni-border)] bg-[var(--omni-surface-2)] px-2.5 py-1 font-medium text-[var(--omni-text)] disabled:opacity-40"
            >
              <span>Next</span>
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* Video Player Modal */}
      <dialog
        ref={dialogRef}
        data-motion-id="MOTION-000214"
        data-presence={modalPresence.phase}
        onCancel={(e) => {
          e.preventDefault()
          closePreviewModal()
        }}
        onClick={(e) => {
          if (e.target === dialogRef.current) {
            closePreviewModal()
          }
        }}
        className={`m-auto w-[min(92vw,920px)] rounded-2xl border border-[var(--omni-border)] bg-[var(--omni-surface)] p-0 text-[var(--omni-text)] shadow-2xl transition-[opacity,transform] duration-200 ease-out backdrop:bg-black/75 ${
          modalPresence.phase === 'entered'
            ? 'translate-y-0 scale-100 opacity-100'
            : 'translate-y-2 scale-[0.98] opacity-0'
        }`}
      >
        {modalPresence.rendered && selectedVideo && (
          <div className="flex flex-col">
            <div className="flex items-center justify-between gap-3 border-b border-[var(--omni-border)] px-4 py-3">
              <div className="min-w-0">
                <h3 className="truncate text-sm font-semibold">{selectedVideo.title}</h3>
                <p className="truncate text-[11px] text-[var(--omni-text-muted)]">
                  {selectedVideo.author} · {selectedVideo.source}
                  {selectedVideo.durationLabel ? ` · ${selectedVideo.durationLabel}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={closePreviewModal}
                aria-label="Close video player"
                className="rounded-lg p-1.5 text-[var(--omni-text-muted)] hover:bg-[var(--omni-surface-2)] hover:text-[var(--omni-text)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="bg-black">
              <video
                key={selectedVideo.videoUrl}
                src={selectedVideo.videoUrl}
                poster={selectedVideo.posterUrl || undefined}
                controls
                autoPlay
                playsInline
                className="max-h-[68vh] w-full object-contain"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--omni-border)] px-4 py-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => toggleSave(selectedVideo)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                    isSaved(selectedVideo.id)
                      ? 'border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-300'
                      : 'border-[var(--omni-border)] bg-[var(--omni-surface-2)] text-[var(--omni-text)]'
                  }`}
                >
                  {isSaved(selectedVideo.id) ? (
                    <>
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Remove Bookmark</span>
                    </>
                  ) : (
                    <>
                      <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Save Bookmark</span>
                    </>
                  )}
                </button>
              </div>

              <a
                href={selectedVideo.pageUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--omni-surface-2)] px-3 py-1.5 text-xs font-medium text-[var(--omni-text)] hover:opacity-85"
              >
                <span>View Source Page</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
          </div>
        )}
      </dialog>
    </div>
  )
}

function VideoPreviewCard({
  video,
  index,
  livePreviews,
  saved,
  onOpen,
  onToggleSave,
}: {
  video: SafeVideoItem
  index: number
  livePreviews: boolean
  saved: boolean
  onOpen: () => void
  onToggleSave: () => void
}) {
  const cardRef = useRef<HTMLDivElement | null>(null)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const [isVisible, setIsVisible] = useState(false)
  const [isHovered, setIsHovered] = useState(false)
  const [isPlaying, setIsPlaying] = useState(false)

  useEffect(() => {
    const el = cardRef.current
    if (!el || typeof IntersectionObserver === 'undefined') {
      const rafId = window.requestAnimationFrame(() => setIsVisible(true))
      return () => window.cancelAnimationFrame(rafId)
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          setIsVisible(entry.isIntersecting)
        }
      },
      { threshold: 0.25 },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const shouldPlay = isHovered || (livePreviews && isVisible)

  useEffect(() => {
    const el = videoRef.current
    if (!el) return
    if (shouldPlay) {
      el.play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false))
      return
    }
    el.pause()
    const rafId = window.requestAnimationFrame(() => setIsPlaying(false))
    return () => window.cancelAnimationFrame(rafId)
  }, [shouldPlay])

  return (
    <div
      ref={cardRef}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      style={{ animationDelay: `${Math.min(index, 11) * 35}ms` }}
      className="omni-card-stagger group relative flex flex-col overflow-hidden rounded-2xl border border-[var(--omni-border)] bg-[var(--omni-surface)] transition-shadow hover:shadow-md"
    >
      <div
        role="button"
        tabIndex={0}
        onClick={onOpen}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            onOpen()
          }
        }}
        className="relative aspect-video w-full cursor-pointer overflow-hidden bg-black focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--omni-accent)]"
        aria-label={`Play ${video.title}`}
      >
        <video
          ref={videoRef}
          src={video.videoUrl}
          poster={video.posterUrl || undefined}
          muted
          loop
          playsInline
          preload="metadata"
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
        />

        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/20" />

        {/* Top-left Source Badge */}
        <span className="pointer-events-none absolute left-2.5 top-2.5 rounded-md bg-black/65 px-2 py-0.5 text-[10px] font-medium text-white backdrop-blur-xs">
          {video.source}
        </span>

        {/* Top-right Live / Play indicator */}
        {isPlaying ? (
          <span className="pointer-events-none absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-md bg-emerald-600/85 px-1.5 py-0.5 text-[10px] font-semibold text-white">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
            PREVIEW
          </span>
        ) : (
          <span className="pointer-events-none absolute right-2.5 top-2.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/65 text-white">
            <Play className="h-3 w-3 fill-current" aria-hidden="true" />
          </span>
        )}

        {/* Bottom-right Duration Badge */}
        {video.durationLabel && (
          <span className="pointer-events-none absolute bottom-2 right-2.5 inline-flex items-center gap-1 rounded-md bg-black/75 px-1.5 py-0.5 font-mono text-[10px] font-medium text-white">
            <Clock className="h-2.5 w-2.5" aria-hidden="true" />
            {video.durationLabel}
          </span>
        )}
      </div>

      {/* Card Metadata & Bookmark */}
      <div className="flex flex-1 items-start justify-between gap-2 p-3">
        <div className="min-w-0 flex-1">
          <button
            type="button"
            onClick={onOpen}
            className="line-clamp-2 text-left text-xs font-semibold text-[var(--omni-text)] hover:text-[var(--omni-accent)]"
          >
            {video.title}
          </button>
          <p className="mt-1 truncate text-[11px] text-[var(--omni-text-muted)]">
            {video.author}
          </p>
        </div>

        <button
          type="button"
          onClick={onToggleSave}
          aria-label={saved ? 'Remove bookmark' : 'Save bookmark'}
          title={saved ? 'Remove bookmark' : 'Save bookmark'}
          className={`shrink-0 rounded-lg border p-1.5 transition-colors ${
            saved
              ? 'border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-300'
              : 'border-[var(--omni-border)] bg-[var(--omni-surface-2)] text-[var(--omni-text-muted)] hover:text-[var(--omni-text)]'
          }`}
        >
          <Bookmark className={`h-3.5 w-3.5 ${saved ? 'fill-current' : ''}`} aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}
