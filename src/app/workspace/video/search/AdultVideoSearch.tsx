'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  ExternalLink,
  Eye,
  Film,
  Heart,
  Play,
  Star,
  X,
} from 'lucide-react'
import { filterAdultVideoResults, type AdultVideoSource, type DurationFilter } from '@/lib/media-providers/adult-search-options'
import { epornerListingUrl, epornerPlayerUrl, epornerThumbnailUrl } from '@/lib/media-providers/eporner-player'

export type { DurationFilter } from '@/lib/media-providers/adult-search-options'

export type Video = {
  id: string
  title: string
  url: string | null
  preview: string | null
  thumbnail?: string | null
  thumbnails?: string[]
  source: AdultVideoSource
  categories?: { slug: string; name: string }[]
  views?: number
  rating?: number
  popularityRank?: number
  duration?: number
  uploadDate?: string | null
  countryCode?: string | null
  languageCode?: string | null
  resolution?: string | null
}

export type VideoSort = 'views' | 'newest' | 'trending-week' | 'trending-month' | 'top-rated' | 'longest' | 'shortest'
const compactNumber = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 })

export function videoKey(video: Pick<Video, 'id' | 'source'>) {
  return `${video.source}:${video.id}`
}

export function formatDuration(seconds?: number): string {
  if (seconds === undefined || !Number.isFinite(seconds) || seconds < 0) return ''
  const hrs = Math.floor(seconds / 3600)
  const mins = Math.floor((seconds % 3600) / 60)
  const secs = Math.floor(seconds % 60)
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
  }
  return `${mins}:${String(secs).padStart(2, '0')}`
}

function resolveThumbnail(video: Video): string | undefined {
  return epornerThumbnailUrl(video.thumbnail) ?? undefined
}

function resolvePreviewFrames(video: Video): string[] {
  const defaultThumb = resolveThumbnail(video)
  const sanitized = (video.thumbnails ?? [])
    .map((src) => epornerThumbnailUrl(src))
    .filter((src): src is string => Boolean(src))
  return Array.from(new Set([defaultThumb, ...sanitized].filter((src): src is string => Boolean(src))))
}

function toThumbProxyUrl(raw?: string): string | undefined {
  if (!raw) return undefined
  return `/api/media/eporner/thumb?${new URLSearchParams({ url: raw })}`
}

function samplePreviewFrames(frames: string[], maxFrames = 8): string[] {
  if (frames.length <= maxFrames) return frames
  const sampled: string[] = [frames[0]]
  const step = (frames.length - 1) / (maxFrames - 1)
  for (let i = 1; i < maxFrames - 1; i += 1) {
    sampled.push(frames[Math.round(i * step)])
  }
  sampled.push(frames[frames.length - 1])
  return Array.from(new Set(sampled))
}

function VideoCardThumbnail({
  video,
  previewEnabled,
}: {
  video: Video
  previewEnabled: boolean
}) {
  const frames = useMemo(() => samplePreviewFrames(resolvePreviewFrames(video), 8), [video])
  const [hovered, setHovered] = useState(false)
  const [frameIndex, setFrameIndex] = useState(0)
  const [loadedSet, setLoadedSet] = useState<Set<string>>(() => new Set())
  const [brokenSet, setBrokenSet] = useState<Set<string>>(() => new Set())
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const usableFrames = useMemo(
    () => frames.filter((src) => !brokenSet.has(src)),
    [frames, brokenSet],
  )

  const readyFrames = useMemo(() => {
    const loaded = usableFrames.filter((src) => loadedSet.has(src))
    if (loaded.length > 0) return loaded
    return usableFrames.slice(0, 1)
  }, [usableFrames, loadedSet])

  // Preload sampled storyboard frames on hover (StrictMode-safe)
  useEffect(() => {
    if (!hovered || !previewEnabled || usableFrames.length <= 1) return
    for (const raw of usableFrames) {
      if (loadedSet.has(raw) || brokenSet.has(raw)) continue
      const proxied = toThumbProxyUrl(raw)
      if (!proxied) continue
      const img = new window.Image()
      img.onload = () => {
        if (!mountedRef.current) return
        setLoadedSet((prev) => {
          if (prev.has(raw)) return prev
          const next = new Set(prev)
          next.add(raw)
          return next
        })
      }
      img.onerror = () => {
        if (!mountedRef.current) return
        setBrokenSet((prev) => {
          if (prev.has(raw)) return prev
          const next = new Set(prev)
          next.add(raw)
          return next
        })
      }
      img.src = proxied
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hovered, previewEnabled, usableFrames])

  useEffect(() => {
    if (!hovered || !previewEnabled || readyFrames.length <= 1) return
    const interval = window.setInterval(() => {
      setFrameIndex((prev) => (prev + 1) % readyFrames.length)
    }, 650)
    return () => window.clearInterval(interval)
  }, [hovered, previewEnabled, readyFrames.length])

  const rawActiveSrc = hovered && previewEnabled
    ? readyFrames[frameIndex % Math.max(1, readyFrames.length)]
    : usableFrames[0]
  const activeSrc = toThumbProxyUrl(rawActiveSrc)
  const showPreviewUi = hovered && previewEnabled && readyFrames.length > 1

  return (
    <span
      className="relative block h-full w-full"
      onMouseEnter={() => {
        setHovered(true)
        if (previewEnabled && readyFrames.length > 1) {
          setFrameIndex(1)
        }
      }}
      onMouseLeave={() => {
        setHovered(false)
        setFrameIndex(0)
      }}
    >
      {activeSrc ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={activeSrc}
          alt={video.title}
          loading="lazy"
          decoding="async"
          onError={() => {
            if (!rawActiveSrc) return
            setBrokenSet((previous) => new Set(previous).add(rawActiveSrc))
          }}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
        />
      ) : (
        <span className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-zinc-900 text-xs text-zinc-300">
          <Film className="h-6 w-6" aria-hidden="true" />
          <span>Preview unavailable</span>
        </span>
      )}

      {activeSrc && (
        <span
          className={`absolute inset-0 flex items-center justify-center transition-colors ${
            showPreviewUi ? 'bg-black/5' : 'bg-black/15 group-hover:bg-black/40'
          }`}
        >
          <span
            className={`flex h-11 w-11 items-center justify-center rounded-full bg-white/90 text-zinc-950 shadow-lg transition-all ${
              showPreviewUi ? 'scale-90 opacity-65' : 'group-hover:scale-110'
            }`}
          >
            <Play className="ml-0.5 h-5 w-5 fill-current" aria-hidden="true" />
          </span>
        </span>
      )}

      {/* Storyboard preview progress bar */}
      {showPreviewUi && (
        <span className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-1 bg-black/50">
          <span
            className="block h-full bg-[var(--omni-accent)] transition-all duration-150"
            style={{ width: `${(((frameIndex % readyFrames.length) + 1) / readyFrames.length) * 100}%` }}
          />
        </span>
      )}
    </span>
  )
}

export function AdultVideoSearch({
  results,
  unavailable,
  loadedPages,
  showResults,
  sort,
  sorting,
  onSort,
  durationFilter = 'all',
  compactGrid = false,
  savedKeys,
  onToggleSave,
  onWatch,
}: {
  results: Video[]
  unavailable: string[]
  loadedPages: string
  showResults: boolean
  sort: VideoSort
  sorting: boolean
  onSort: (sort: VideoSort) => void
  durationFilter?: DurationFilter
  compactGrid?: boolean
  savedKeys?: Set<string>
  onToggleSave?: (video: Video) => void
  onWatch?: (video: Video) => void
}) {
  const playerRef = useRef<HTMLElement>(null)
  const videoElRef = useRef<HTMLVideoElement>(null)
  const resumeTimeRef = useRef(0)
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null)
  const [previewEnabled, setPreviewEnabled] = useState(true)
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const [qualityState, setQualityState] = useState<{
    videoId: string
    qualities: string[]
    selectedQuality: string
  } | null>(null)

  const filteredResults = useMemo(
    () => filterAdultVideoResults(results, durationFilter),
    [results, durationFilter],
  )

  const selected = selectedIndex !== null ? filteredResults[selectedIndex] ?? null : null
  const listingUrl = selected ? epornerListingUrl(selected.url, selected.id) : undefined
  const isEpornerStreamable = Boolean(selected && selected.source === 'Eporner' && /^[A-Za-z0-9]{11}$/.test(selected.id))
  const qualities = isEpornerStreamable && selected && qualityState?.videoId === selected.id
    ? qualityState.qualities
    : []
  const selectedQuality = isEpornerStreamable && selected && qualityState?.videoId === selected.id
    ? qualityState.selectedQuality
    : ''
  const streamUrl = isEpornerStreamable && selected
    ? `/api/media/eporner/stream?${new URLSearchParams({
        id: selected.id,
        ...(selectedQuality ? { quality: selectedQuality } : {}),
      })}`
    : null
  const playerUrl = selected ? epornerPlayerUrl(selected.preview, selected.id) : null

  useEffect(() => {
    if (!isEpornerStreamable || !selected) return
    const targetId = selected.id
    let active = true
    fetch(`/api/media/eporner/stream?${new URLSearchParams({ id: targetId, meta: '1' })}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { qualities?: string[]; defaultQuality?: string | null } | null) => {
        if (!active || !data?.qualities?.length) return
        setQualityState({
          videoId: targetId,
          qualities: data.qualities,
          selectedQuality: data.defaultQuality ?? data.qualities[0],
        })
      })
      .catch(() => {
        // ignore quality metadata errors; default stream still plays
      })
    return () => {
      active = false
    }
  }, [isEpornerStreamable, selected])

  useEffect(() => {
    if (!selected) return
    playerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [selected])

  const selectVideo = (index: number) => {
    const item = filteredResults[index]
    if (!item) return
    resumeTimeRef.current = 0
    setSelectedIndex(index)
    onWatch?.(item)
  }

  const copyVideoLink = async (video: Video) => {
    const link = epornerListingUrl(video.url, video.id)
    if (!link) return
    try {
      await navigator.clipboard.writeText(link)
      const key = videoKey(video)
      setCopiedKey(key)
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1500)
    } catch {
      // clipboard blocked
    }
  }

  return (
    <div className="space-y-5">
      {/* Results status & sort bar */}
      {showResults && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--omni-border)] pb-3">
          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <span className="rounded-full border border-[var(--omni-border)] bg-[var(--omni-surface-2)] px-3 py-1 font-medium text-[var(--omni-text)]">
              {filteredResults.length} {filteredResults.length === 1 ? 'video' : 'videos'}
            </span>
            <span role="status" className="text-[var(--omni-text-muted)]">
              {sorting
                ? 'Updating Eporner results…'
                : filteredResults.length > 0
                  ? `Showing ${loadedPages}`
                  : unavailable.length > 0
                    ? 'Eporner is temporarily unavailable. Please retry shortly.'
                    : results.length > 0
                      ? 'No videos match the active filters.'
                      : 'No videos found for this search.'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              aria-pressed={previewEnabled}
              onClick={() => setPreviewEnabled((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition ${
                previewEnabled
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                  : 'border-[var(--omni-border)] bg-[var(--omni-surface-2)] text-[var(--omni-text-muted)] hover:text-[var(--omni-text)]'
              }`}
            >
              {previewEnabled && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
              Thumbnail Preview: {previewEnabled ? 'ON' : 'OFF'}
            </button>

            <label className="flex items-center gap-2 text-xs text-[var(--omni-text-muted)]">
              <span>Sort by</span>
              <select
                className="omni-input py-1.5 text-xs"
                value={sort}
                disabled={sorting}
                onChange={(event) => onSort(event.target.value as VideoSort)}
              >
                <option value="views">Most Viewed</option>
                <option value="newest">Newest</option>
                <option value="trending-week">Trending this week</option>
                <option value="trending-month">Trending this month</option>
                <option value="top-rated">Top rated</option>
                <option value="longest">Longest</option>
                <option value="shortest">Shortest</option>
              </select>
            </label>
          </div>
        </div>
      )}

      {/* Provider link details */}
      {selected && (
        <section
          ref={playerRef}
          tabIndex={-1}
          aria-label="Video details and provider link"
          className="overflow-hidden rounded-3xl border border-white/[0.08] bg-[var(--omni-surface-2)] shadow-[0_24px_80px_-20px_rgba(0,0,0,0.85)]"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--omni-border)] px-4 py-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="rounded-md bg-[var(--omni-accent-soft)] px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--omni-accent)]">
                  {selected.source}
                </span>
                {selected.duration !== undefined && (
                  <span className="inline-flex items-center gap-1 text-xs text-[var(--omni-text-muted)]">
                    <Clock className="h-3 w-3" aria-hidden="true" />
                    {formatDuration(selected.duration)}
                  </span>
                )}
                {selected.views !== undefined && (
                  <span className="inline-flex items-center gap-1 text-xs text-[var(--omni-text-muted)]">
                    <Eye className="h-3 w-3" aria-hidden="true" />
                    {compactNumber.format(selected.views)} views
                  </span>
                )}
                {selected.rating !== undefined && (
                  <span className="inline-flex items-center gap-1 text-xs text-amber-400">
                    <Star className="h-3 w-3 fill-current" aria-hidden="true" />
                    {selected.rating.toFixed(1)}
                  </span>
                )}
              </div>
              <h2 className="mt-1.5 break-words text-base font-semibold text-[var(--omni-text)]">
                {selected.title}
              </h2>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-1.5">
              {qualities.length > 0 && (
                <label className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--omni-border)] bg-[var(--omni-surface)] px-2 py-1 text-xs text-[var(--omni-text-muted)]">
                  <span>Quality</span>
                  <select
                    aria-label="Video quality"
                    value={selectedQuality}
                    onChange={(event) => {
                      const nextQuality = event.target.value
                      if (videoElRef.current && Number.isFinite(videoElRef.current.currentTime)) {
                        resumeTimeRef.current = videoElRef.current.currentTime
                      }
                      setQualityState((prev) => ({
                        videoId: selected.id,
                        qualities: prev?.videoId === selected.id ? prev.qualities : qualities,
                        selectedQuality: nextQuality,
                      }))
                    }}
                    className="bg-transparent font-medium text-[var(--omni-text)] focus:outline-none"
                  >
                    {qualities.map((quality) => (
                      <option key={quality} value={quality} className="bg-zinc-900 text-white">
                        {quality}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {selectedIndex !== null && selectedIndex > 0 && (
                <button
                  type="button"
                  onClick={() => selectVideo(selectedIndex - 1)}
                  className="omni-btn-secondary inline-flex items-center gap-1 px-2.5 py-1.5 text-xs"
                  aria-label="Previous video"
                >
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  Prev
                </button>
              )}
              {selectedIndex !== null && selectedIndex < filteredResults.length - 1 && (
                <button
                  type="button"
                  onClick={() => selectVideo(selectedIndex + 1)}
                  className="omni-btn-secondary inline-flex items-center gap-1 px-2.5 py-1.5 text-xs"
                  aria-label="Next video"
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
              {onToggleSave && (
                <button
                  type="button"
                  onClick={() => onToggleSave(selected)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                    savedKeys?.has(videoKey(selected))
                      ? 'border-rose-500 bg-rose-500 text-white'
                      : 'border-[var(--omni-border)] bg-[var(--omni-surface)] text-[var(--omni-text)] hover:border-[var(--omni-accent)]'
                  }`}
                >
                  <Heart
                    className={`h-3.5 w-3.5 ${savedKeys?.has(videoKey(selected)) ? 'fill-current' : ''}`}
                    aria-hidden="true"
                  />
                  {savedKeys?.has(videoKey(selected)) ? 'Saved' : 'Save'}
                </button>
              )}
              <button
                type="button"
                onClick={() => void copyVideoLink(selected)}
                className="omni-btn-secondary inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs"
              >
                {copiedKey === videoKey(selected) ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                ) : (
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {copiedKey === videoKey(selected) ? 'Copied' : 'Copy'}
              </button>
              {listingUrl && (
                <a
                  href={listingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="omni-btn-secondary inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs"
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  Eporner
                </a>
              )}
              <button
                type="button"
                onClick={() => setSelectedIndex(null)}
                aria-label="Close video details"
                className="rounded-lg border border-[var(--omni-border)] bg-[var(--omni-surface)] p-1.5 text-[var(--omni-text-muted)] transition hover:text-[var(--omni-text)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {streamUrl ? (
            <div className="aspect-video w-full bg-black">
              <video
                ref={videoElRef}
                key={streamUrl}
                src={streamUrl}
                poster={resolveThumbnail(selected)}
                controls
                autoPlay
                playsInline
                preload="metadata"
                onLoadedMetadata={() => {
                  if (videoElRef.current && resumeTimeRef.current > 0) {
                    videoElRef.current.currentTime = resumeTimeRef.current
                    resumeTimeRef.current = 0
                  }
                }}
                className="h-full w-full bg-black"
              />
            </div>
          ) : playerUrl ? (
            <div className="aspect-video w-full bg-black">
              <iframe
                key={playerUrl}
                src={playerUrl}
                title={selected.title}
                className="h-full w-full border-0"
                allow="autoplay; fullscreen; picture-in-picture"
                allowFullScreen
                referrerPolicy="no-referrer"
              />
            </div>
          ) : (
            <div className="flex min-h-32 items-center justify-center bg-black p-4 text-center text-sm text-[var(--omni-text-muted)]">
              In-app playback is unavailable for this video.
            </div>
          )}
        </section>
      )}

      {/* Video Cards Grid */}
      {filteredResults.length > 0 && (
        <ul
          aria-label="Video results"
          className={
            compactGrid
              ? 'grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4'
              : 'grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3'
          }
        >
          {filteredResults.map((video, index) => {
            const key = videoKey(video)
            const isSaved = Boolean(savedKeys?.has(key))
            const isPlaying = selectedIndex === index

            return (
              <li
                key={key}
                data-video-key={key}
                className={`group flex min-w-0 flex-col overflow-hidden rounded-2xl border bg-[var(--omni-surface-2)] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_18px_40px_-15px_rgba(0,0,0,0.75)] ${
                  isPlaying
                    ? 'border-rose-500 ring-2 ring-rose-500/30'
                    : 'border-white/[0.08] hover:border-rose-500/50'
                }`}
              >
                <div className="relative aspect-video overflow-hidden bg-zinc-950">
                  <button
                    type="button"
                    onClick={() => selectVideo(index)}
                    aria-label={`Show provider link for ${video.title}`}
                    className="block h-full w-full text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--omni-accent)]"
                  >
                    <VideoCardThumbnail video={video} previewEnabled={previewEnabled} />
                  </button>

                  {/* Top-left rating badge */}
                  {video.rating !== undefined && (
                    <span className="pointer-events-none absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-black/75 px-2 py-0.5 text-[11px] font-medium text-amber-400 backdrop-blur-sm">
                      <Star className="h-3 w-3 fill-current" aria-hidden="true" />
                      {video.rating.toFixed(1)}
                    </span>
                  )}

                  {/* Top-right Save button */}
                  {onToggleSave && (
                    <button
                      type="button"
                      aria-label={isSaved ? `Remove ${video.title} from saved` : `Save ${video.title}`}
                      onClick={(event) => {
                        event.stopPropagation()
                        onToggleSave(video)
                      }}
                      className={`absolute right-2 top-2 inline-flex h-8 w-8 items-center justify-center rounded-full backdrop-blur-sm transition ${
                        isSaved
                          ? 'bg-rose-500 text-white'
                          : 'bg-black/65 text-white/90 hover:bg-black/85'
                      }`}
                    >
                      <Heart className={`h-4 w-4 ${isSaved ? 'fill-current' : ''}`} aria-hidden="true" />
                    </button>
                  )}

                  {/* Bottom-right duration badge */}
                  {video.duration !== undefined && (
                    <span className="pointer-events-none absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-md bg-black/80 px-2 py-0.5 font-mono text-[11px] font-medium text-white backdrop-blur-sm">
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      {formatDuration(video.duration)}
                    </span>
                  )}
                </div>

                {/* Card metadata footer */}
                <div className="flex flex-1 flex-col justify-between gap-2 p-3">
                  <button
                    type="button"
                    onClick={() => selectVideo(index)}
                    title={video.title}
                    className="line-clamp-2 text-left text-sm font-medium leading-snug text-[var(--omni-text)] transition hover:text-[var(--omni-accent)]"
                  >
                    {video.title}
                  </button>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--omni-text-muted)]">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-[var(--omni-surface)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--omni-text)]">
                        {video.source}
                      </span>
                      {video.resolution && (
                        <span className="rounded border border-white/[0.1] bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide text-zinc-300">
                          {video.resolution}
                        </span>
                      )}
                      {video.views !== undefined && (
                        <span className="inline-flex items-center gap-1">
                          <Eye className="h-3 w-3" aria-hidden="true" />
                          {compactNumber.format(video.views)}
                        </span>
                      )}
                    </div>
                    {isPlaying && (
                      <span className="font-mono text-[10px] font-semibold uppercase text-[var(--omni-accent)]">
                        Playing
                      </span>
                    )}
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
