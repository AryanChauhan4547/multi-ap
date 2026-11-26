'use client'

import Image from 'next/image'
import { FilmIcon, GlobeAltIcon, Cog6ToothIcon, ClockIcon, EyeIcon, XMarkIcon, PlayIcon, PauseIcon } from '@heroicons/react/24/outline'
import { useEffect, useRef, useState, useCallback } from 'react'

export type Video = {
  id: string
  title: string
  url: string | null
  preview: string | null
  thumbnail?: string | null
  source: string
  views?: number
  rating?: number
  popularityRank?: number
  quality?: string
  duration?: number
  commentCount?: number
  region?: string
  uploadDate?: string
  availableQualities?: string[]
}

const metricFormat = new Intl.NumberFormat('en-US')

export type VideoSort = 'views' | 'rating' | 'newest' | 'comments'
export type Region = 'India' | 'United States' | 'United Kingdom' | 'Japan' | 'South Korea' | 'Europe' | 'Other'

export type VideoQuality = 'auto' | '2160p' | '1440p' | '1080p' | '720p' | '480p' | '360p'

const QUALITY_OPTIONS: { value: VideoQuality; label: string }[] = [
  { value: 'auto', label: 'Auto' },
  { value: '2160p', label: '4K (2160p)' },
  { value: '1440p', label: '1440p' },
  { value: '1080p', label: '1080p' },
  { value: '720p', label: '720p' },
  { value: '480p', label: '480p' },
  { value: '360p', label: '360p' },
]

const REGION_OPTIONS: { value: Region; label: string }[] = [
  { value: 'India', label: 'India' },
  { value: 'United States', label: 'United States' },
  { value: 'United Kingdom', label: 'United Kingdom' },
  { value: 'Japan', label: 'Japan' },
  { value: 'South Korea', label: 'South Korea' },
  { value: 'Europe', label: 'Europe' },
  { value: 'Other', label: 'Other' },
]

type HistoryEntry = {
  id: string
  title: string
  source: string
  openedAt: number
  quality?: string
  thumbnail?: string | null
  duration?: number
  progress?: number
  preview?: string | null
  url?: string | null
}

interface SortFilterState {
  sort: VideoSort
  regions: Region[]
  quality: VideoQuality
}

function getDefaultSortFilter(): SortFilterState {
  if (typeof window !== 'undefined') {
    const stored = localStorage.getItem('video-sort-filter')
    if (stored) {
      try {
        return JSON.parse(stored)
      } catch {
        // Ignore parse errors
      }
    }
  }
  return { sort: 'views', regions: [], quality: 'auto' }
}

function formatDuration(seconds?: number): string {
  if (!seconds) return 'Unknown'
  const mins = Math.floor(seconds / 60)
  const secs = seconds % 60
  return `${mins}:${secs.toString().padStart(2, '0')}`
}

function formatDate(dateString?: string): string {
  if (!dateString) return 'Unknown date'
  try {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    })
  } catch {
    return 'Unknown date'
  }
}

function formatRelativeTime(timestamp: number): string {
  const now = Date.now()
  const diff = now - timestamp
  const minutes = Math.floor(diff / 60000)
  const hours = Math.floor(diff / 3600000)
  const days = Math.floor(diff / 86400000)

  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes}m ago`
  if (hours < 24) return `${hours}h ago`
  if (days < 7) return `${days}d ago`
  return formatDate(new Date(timestamp).toISOString())
}

export function AdultVideoSearch({
  results,
  unavailable,
  historyKey,
  showResults,
  sort: initialSort,
  sorting,
  onSort,
  onRegionFilter,
  onQualityChange,
}: {
  results: Video[]
  unavailable: string[]
  historyKey: string
  showResults: boolean
  sort: VideoSort
  sorting: boolean
  onSort: (sort: VideoSort) => void
  onRegionFilter?: (regions: Region[]) => void
  onQualityChange?: (quality: VideoQuality) => void
}) {
  const resultsList = useRef<HTMLUListElement>(null)
  useEffect(() => { if (resultsList.current) resultsList.current.scrollTop = 0 }, [initialSort])

  const [selected, setSelected] = useState<Video | null>(null)
  const [selectedPreview, setSelectedPreview] = useState<string | null>(null)
  const [previewVideo, setPreviewVideo] = useState<HTMLVideoElement | null>(null)
  const [hoveredVideoId, setHoveredVideoId] = useState<string | null>(null)
  const [hoverPreviewLoading, setHoverPreviewLoading] = useState(false)
  const [hoverPreviewError, setHoverPreviewError] = useState<string | null>(null)
  const player = useRef<HTMLElement>(null)

  // Sort, filter, and quality state
  const [sortFilter, setSortFilter] = useState<SortFilterState>(getDefaultSortFilter)

  // Persist sort/filter preferences
  useEffect(() => {
    localStorage.setItem('video-sort-filter', JSON.stringify(sortFilter))
  }, [sortFilter])

  // Sync with parent sort prop
  useEffect(() => {
    if (initialSort !== sortFilter.sort) {
      setSortFilter(prev => ({ ...prev, sort: initialSort }))
    }
  }, [initialSort])

  useEffect(() => {
    if (!selectedPreview) return
    player.current?.focus({ preventScroll: true })
    player.current?.scrollIntoView({ block: 'center' })
  }, [selectedPreview])

  const [history, setHistory] = useState<HistoryEntry[]>([])
  const [historyError, setHistoryError] = useState('')
  const [showFullHistory, setShowFullHistory] = useState(false)

  function readHistory(): HistoryEntry[] {
    const stored: unknown = JSON.parse(localStorage.getItem(historyKey) ?? '[]')
    if (!Array.isArray(stored)) return []
    return stored.filter((entry): entry is HistoryEntry =>
      entry && typeof entry.title === 'string' && typeof entry.source === 'string' &&
      typeof entry.openedAt === 'number' && Number.isFinite(new Date(entry.openedAt).getTime())
    )
  }

  function openPlayer(video: Video, openedAt: number) {
    if (selectedPreview === video.preview) {
      player.current?.focus({ preventScroll: true })
      player.current?.scrollIntoView({ block: 'center' })
    }
    setSelected(video)
    setSelectedPreview(video.preview)
    try {
      const historyEntry: HistoryEntry = {
        id: video.id,
        title: video.title,
        source: video.source,
        openedAt,
        quality: video.quality,
        thumbnail: video.thumbnail,
        duration: video.duration,
        progress: 0,
        preview: video.preview,
        url: video.url,
      }
      const next = [historyEntry, ...readHistory().filter(h => h.id !== video.id)]
      localStorage.setItem(historyKey, JSON.stringify(next.slice(0, 100)))
      setHistory(next.slice(0, 100))
      setHistoryError('')
    } catch {
      setHistoryError('The browser could not save this entry.')
    }
  }

  function handleCardClick(video: Video) {
    openPlayer(video, Date.now())
  }

  function handleHoverEnter(video: Video) {
    if (video.preview) {
      setHoveredVideoId(video.id)
      setHoverPreviewLoading(true)
      setHoverPreviewError(null)
    }
  }

  function handleHoverLeave() {
    setHoveredVideoId(null)
    setHoverPreviewLoading(false)
    setHoverPreviewError(null)
    if (previewVideo) {
      previewVideo.pause()
      previewVideo.currentTime = 0
    }
  }

  function handlePreviewLoaded() {
    setHoverPreviewLoading(false)
  }

  function handlePreviewError() {
    setHoverPreviewLoading(false)
    setHoverPreviewError('Preview unavailable')
    setHoveredVideoId(null)
  }

  function handleVideoTimeUpdate(e: React.SyntheticEvent<HTMLVideoElement>) {
    const video = e.currentTarget
    if (selected && video.currentTime > 0) {
      const progress = (video.currentTime / (video.duration || 1)) * 100
      try {
        const updated = readHistory().map(entry =>
          entry.id === selected.id ? { ...entry, progress } : entry
        )
        localStorage.setItem(historyKey, JSON.stringify(updated))
        setHistory(updated)
      } catch {
        // Ignore localStorage errors
      }
    }
  }

  function handleQualityChange(quality: VideoQuality) {
    setSortFilter(prev => ({ ...prev, quality }))
    onQualityChange?.(quality)
  }

  function handleRegionChange(region: Region) {
    const newRegions = sortFilter.regions.includes(region)
      ? sortFilter.regions.filter(r => r !== region)
      : [...sortFilter.regions, region]
    setSortFilter(prev => ({ ...prev, regions: newRegions }))
    onRegionFilter?.(newRegions)
  }

  function clearRegionFilters() {
    setSortFilter(prev => ({ ...prev, regions: [] }))
    onRegionFilter?.([])
  }

  function removeHistoryEntry(entryId: string) {
    try {
      const next = readHistory().filter(entry => entry.id !== entryId)
      localStorage.setItem(historyKey, JSON.stringify(next))
      setHistory(next)
      setHistoryError('')
    } catch {
      setHistoryError('The browser could not remove this entry.')
    }
  }

  function clearHistory() {
    try {
      localStorage.removeItem(historyKey)
      setHistory([])
      setHistoryError('')
    } catch {
      setHistoryError('The browser could not clear watch history.')
    }
  }

  function getQualityLabel(quality: Video['quality']): string {
    if (!quality) return ''
    if (typeof quality === 'number') return `${quality}p`
    return quality
  }

  function getAvailableQualities(video: Video): VideoQuality[] {
    if (video.availableQualities && video.availableQualities.length > 0) {
      return video.availableQualities as VideoQuality[]
    }
    // Default available qualities based on video quality
    const baseQuality = video.quality ? parseInt(video.quality) : 1080
    const allQualities: VideoQuality[] = ['auto', '2160p', '1440p', '1080p', '720p', '480p', '360p']
    return allQualities.filter(q => q === 'auto' || parseInt(q) <= baseQuality)
  }

  const handleSortChange = useCallback((event: React.ChangeEvent<HTMLSelectElement>) => {
    const value = event.target.value as VideoSort
    setSortFilter(prev => ({ ...prev, sort: value }))
    onSort(value)
  }, [onSort])

  return (
    <>
      {/* Watch History */}
      <details className="rounded-lg border border-border p-3" onToggle={(event) => {
        if (!event.currentTarget.open) return
        try {
          setHistory(readHistory())
        } catch {
          setHistoryError('The browser could not load watch history.')
        }
      }}>
        <summary className="cursor-pointer font-medium flex items-center justify-between">
          Watch history
          {history.length > 0 && (
            <span className="text-xs text-text-tertiary bg-background px-2 py-0.5 rounded">
              {history.length} videos
            </span>
          )}
        </summary>
        <p className="mt-2 text-sm text-text-secondary">Player openings saved in this browser.</p>
        {historyError && <p role="status" className="text-sm text-error">{historyError}</p>}
        {history.length > 0 ? (
          <>
            <div className="flex items-center justify-between my-2">
              <button className="text-sm underline" type="button" onClick={clearHistory}>
                Clear history
              </button>
              <button
                className="text-sm underline"
                type="button"
                onClick={() => setShowFullHistory(!showFullHistory)}
              >
                {showFullHistory ? 'Show less' : 'Show all'}
              </button>
            </div>
            <ul className="max-h-64 divide-y divide-border overflow-y-auto text-sm">
              {(showFullHistory ? history : history.slice(0, 10)).map((entry, index) => (
                <li key={entry.id} className="py-2 flex items-start gap-3">
                  {entry.thumbnail && (
                    <Image
                      unoptimized
                      src={entry.thumbnail}
                      alt=""
                      width={120}
                      height={68}
                      className="rounded object-cover flex-shrink-0"
                      referrerPolicy="no-referrer"
                      onError={(e) => { e.currentTarget.hidden = true }}
                    />
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="font-medium truncate">{entry.title}</p>
                    <p className="text-text-secondary text-xs">
                      {entry.source} · <time dateTime={new Date(entry.openedAt).toISOString()}>{formatRelativeTime(entry.openedAt)}</time>
                    </p>
                    {entry.duration && (
                      <p className="text-text-tertiary text-xs">
                        Duration: {formatDuration(entry.duration)}
                        {entry.progress !== undefined && entry.progress > 0 && (
                          <> · Watched: {Math.round(entry.progress)}%</>
                        )}
                      </p>
                    )}
                    {entry.quality && (
                      <span className="text-[10px] bg-primary/10 text-primary rounded px-1.5 py-0.5 mt-1 inline-block">
                        {entry.quality}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    className="btn-ghost btn-xs h-5 w-5 rounded text-text-tertiary hover:text-error flex-shrink-0"
                    onClick={() => removeHistoryEntry(entry.id)}
                    aria-label="Remove from history"
                  >
                    <XMarkIcon className="h-3 w-3" />
                  </button>
                </li>
              ))}
            </ul>
            {!showFullHistory && history.length > 10 && (
              <p className="mt-2 text-sm text-text-tertiary text-center">
                And {history.length - 10} more entries...
              </p>
            )}
          </>
        ) : (
          <p className="mt-2 text-sm">No videos opened yet.</p>
        )}
      </details>

      {showResults && (
        <div className="mt-4 border-b border-border pb-4">
          {/* Sort & Filter Bar */}
          <div className="space-y-3">
            {/* Sort Selector */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-medium">18+ results</h2>
              <label className="flex items-center gap-2 text-sm">
                Sort:
                <select
                  className="rounded-lg border border-border bg-background px-2 py-1"
                  value={sortFilter.sort}
                  disabled={sorting}
                  onChange={handleSortChange}
                >
                  <option value="views">Most Viewed</option>
                  <option value="rating">Highest Rated</option>
                  <option value="newest">Newest</option>
                  <option value="comments">Most Commented</option>
                </select>
              </label>
            </div>

            {/* Region Filter */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm text-text-secondary">Region:</span>
              <div className="flex flex-wrap gap-1">
                {REGION_OPTIONS.map(region => (
                  <button
                    key={region.value}
                    type="button"
                    onClick={() => handleRegionChange(region.value)}
                    className={`px-3 py-1 text-xs rounded-full transition-all ${
                      sortFilter.regions.includes(region.value)
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-background text-text-secondary hover:bg-primary/10 hover:text-primary border border-border'
                    }`}
                    aria-pressed={sortFilter.regions.includes(region.value)}
                  >
                    {region.label}
                  </button>
                ))}
                {sortFilter.regions.length > 0 && (
                  <button
                    type="button"
                    onClick={clearRegionFilters}
                    className="px-3 py-1 text-xs rounded-full bg-red-50 text-red-600 hover:bg-red-100 border border-red-200"
                  >
                    Clear filters
                  </button>
                )}
              </div>
            </div>

            {/* Quality Selector */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm text-text-secondary">Quality:</span>
              <select
                className="rounded-lg border border-border bg-background px-2 py-1 text-sm"
                value={sortFilter.quality}
                onChange={(e) => handleQualityChange(e.target.value as VideoQuality)}
              >
                {QUALITY_OPTIONS.map(opt => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>

            <p role="status" className="mt-2 text-sm">
              {sorting ? 'Updating results…' : results.length ? `${results.length} results on this page` : unavailable.length ? 'No results from available providers. Submit the search again to retry.' : 'No results found.'}
            </p>
            <p className="mt-1 text-xs text-text-tertiary">
              Sort: {sorting ? 'Updating…' : sortFilter.sort === 'views' ? 'Most Viewed' : sortFilter.sort === 'rating' ? 'Highest Rated' : sortFilter.sort === 'comments' ? 'Most Commented' : 'Newest'}
              {sortFilter.regions.length > 0 && (
                <> · Region: {sortFilter.regions.map(r => REGION_OPTIONS.find(o => o.value === r)?.label).join(', ')}</>
              )}
              · Quality: {QUALITY_OPTIONS.find(o => o.value === sortFilter.quality)?.label}
            </p>
            {!!unavailable.length && <p className="mt-1 text-sm text-error">Search unavailable from {unavailable.join(', ')}.</p>}
          </div>
        </div>
      )}

      {/* Continue Watching */}
      {history.length > 0 && (
        <details className="rounded-lg border border-border p-3 mt-4" open>
          <summary className="cursor-pointer font-medium flex items-center gap-2">
            <PlayIcon className="h-4 w-4 text-primary" />
            Continue Watching
          </summary>
          <p className="mt-2 text-sm text-text-secondary">Pick up where you left off</p>
          <div className="space-y-2 text-sm">
            {history.slice(0, 5).map((entry) => (
              <button
                key={entry.id}
                onClick={() => openPlayer({
                  id: entry.id,
                  title: entry.title,
                  source: entry.source,
                  preview: entry.preview,
                  url: entry.url,
                  quality: entry.quality,
                  thumbnail: entry.thumbnail,
                  duration: entry.duration,
                } as Video, Date.now())}
                className="w-full text-left flex items-center gap-3 py-2 rounded-lg hover:bg-sidebar-hover transition-colors border border-border"
              >
                {entry.thumbnail && (
                  <div className="relative aspect-video w-24 flex-shrink-0 rounded overflow-hidden bg-background">
                    <Image
                      unoptimized
                      src={entry.thumbnail}
                      alt=""
                      fill
                      sizes="96px"
                      className="object-cover"
                      referrerPolicy="no-referrer"
                      onError={(e) => { e.currentTarget.hidden = true }}
                    />
                    {entry.progress !== undefined && entry.progress > 0 && (
                      <div className="absolute bottom-0 left-0 right-0 h-1 bg-primary/20">
                        <div
                          className="h-full bg-primary"
                          style={{ width: `${Math.min(entry.progress, 100)}%` }}
                        />
                      </div>
                    )}
                    <div className="absolute inset-0 flex items-center justify-center bg-black/50">
                      <PlayIcon className="h-6 w-6 text-white" />
                    </div>
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <p className="font-medium truncate">{entry.title}</p>
                  <p className="text-text-secondary text-xs">
                    {entry.source} · {formatRelativeTime(entry.openedAt)}
                  </p>
                  {entry.duration && (
                    <p className="text-text-tertiary text-xs">
                      {formatDuration(entry.duration)}
                      {entry.progress !== undefined && entry.progress > 0 && (
                        <> · {Math.round(entry.progress)}% watched</>
                      )}
                    </p>
                  )}
                </div>
              </button>
            ))}
          </div>
        </details>
      )}

      {/* Video Player */}
      {selected && selectedPreview && (
        <section ref={player} tabIndex={-1} aria-label="In-app video player"
          className="mt-3 rounded-lg border border-border p-3 bg-background">
          <div className="mb-2 flex items-center justify-between gap-3">
            <div className="flex-1 min-w-0">
              <p className="min-w-0 truncate text-sm font-medium">{selected.title}</p>
              <p className="text-xs text-text-tertiary">{selected.source} · {QUALITY_OPTIONS.find(o => o.value === sortFilter.quality)?.label}</p>
            </div>
            <button type="button" className="shrink-0 text-sm underline" onClick={() => { setSelected(null); setSelectedPreview(null); }}>Close player</button>
          </div>
          <div className="space-y-2">
            {/* Video Player with Quality Selector */}
            <div className="relative">
              {isValidHttpUrl(selectedPreview) && (
                <>
                  <video
                    key={selectedPreview}
                    className="aspect-video w-full rounded-lg bg-black"
                    src={selectedPreview}
                    controls
                    autoPlay
                    onTimeUpdate={handleVideoTimeUpdate}
                    playsInline
                  />
                  {/* Quality Selector Overlay */}
                  <div className="absolute bottom-2 right-2">
                    <select
                      className="rounded bg-background/90 backdrop-blur px-2 py-1 text-xs border border-border"
                      value={sortFilter.quality}
                      onChange={(e) => handleQualityChange(e.target.value as VideoQuality)}
                      onClick={(e) => e.stopPropagation()}
                    >
                      {getAvailableQualities(selected).map(opt => (
                        <option key={opt} value={opt}>{QUALITY_OPTIONS.find(o => o.value === opt)?.label}</option>
                      ))}
                    </select>
                  </div>
                </>
              )}
            </div>
            <p className="mt-2 text-sm text-text-secondary">
              Press Play in the video player. Playback availability depends on the provider and video.
            </p>
            <p className="text-xs text-text-tertiary">
              Some video providers block embedded playback. If the player above doesn&apos;t load, use the buttons below.
            </p>
            <div className="flex flex-wrap gap-2">
              {isValidHttpUrl(selectedPreview) && (
                <button
                  type="button"
                  className="btn-primary btn-sm"
                  onClick={() => window.open(selectedPreview, '_blank', 'noopener,noreferrer')}
                >
                  ▶ Open in New Tab (Recommended)
                </button>
              )}
              {selected.url && selected.source !== 'Eporner' && isValidHttpUrl(selected.url) && (
                <button
                  type="button"
                  className="btn-outline btn-sm"
                  onClick={() => window.open(selected.url!, '_blank', 'noopener,noreferrer')}
                >
                  Open on {selected.source}
                </button>
              )}
              {selected.url && selected.source === 'Eporner' && isValidHttpUrl(selected.url) && (
                <button
                  type="button"
                  className="btn-outline btn-sm"
                  onClick={() => window.open(selected.url!, '_blank', 'noopener,noreferrer')}
                >
                  View on Eporner
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Video Results Grid */}
      {results?.length && (
        <ul ref={resultsList} className="mt-3 grid max-h-[32rem] grid-cols-2 gap-2 overflow-y-auto">
          {results.map((video) => (
            <li
              key={video.source + ':' + video.id}
              className="min-w-0 overflow-hidden rounded-lg border border-border group cursor-pointer"
              onClick={() => handleCardClick(video)}
              onMouseEnter={() => handleHoverEnter(video)}
              onMouseLeave={handleHoverLeave}
            >
              <div className="relative aspect-video bg-background overflow-hidden">
                {video.thumbnail && (
                  <Image
                    unoptimized
                    fill
                    sizes="180px"
                    src={video.thumbnail}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="object-cover transition-transform duration-300 group-hover:scale-105"
                    onError={(event) => { event.currentTarget.hidden = true }}
                  />
                )}
                {/* Hover Preview */}
                {hoveredVideoId === video.id && video.preview && (
                  <div className="absolute inset-0 z-10 bg-black/50">
                    {hoverPreviewLoading && (
                      <div className="absolute inset-0 flex items-center justify-center">
                        <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                      </div>
                    )}
                    {hoverPreviewError && (
                      <div className="absolute inset-0 flex items-center justify-center text-red-400 text-sm">
                        {hoverPreviewError}
                      </div>
                    )}
                    {!hoverPreviewLoading && !hoverPreviewError && (
                      <video
                        ref={setPreviewVideo}
                        className="w-full h-full object-cover"
                        src={video.preview}
                        autoPlay
                        muted
                        loop
                        playsInline
                        preload="metadata"
                        onLoadedData={handlePreviewLoaded}
                        onError={handlePreviewError}
                        data-testid="preview-video"
                      />
                    )}
                    <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between px-2">
                      <span className="text-[10px] bg-black/70 text-white rounded px-1.5 py-0.5">
                        Preview
                      </span>
                      {video.quality && (
                        <span className="text-[10px] bg-black/70 text-white rounded px-1.5 py-0.5">
                          {video.quality}
                        </span>
                      )}
                    </div>
                  </div>
                )}
                {/* Content Rating Badge */}
                {video.rating && (
                  <div className="absolute top-2 left-2">
                    <span className="px-2 py-1 text-xs font-medium rounded bg-primary/90 text-primary-foreground">
                      {metricFormat.format(video.rating)}/5
                    </span>
                  </div>
                )}
                {/* Region Badge */}
                {video.region && (
                  <div className="absolute top-2 right-2">
                    <span className="px-2 py-1 text-[10px] font-medium rounded bg-blue-600/90 text-white flex items-center gap-1">
                      <GlobeAltIcon className="h-2.5 w-2.5" />
                      {video.region}
                    </span>
                  </div>
                )}
                {/* Duration Badge */}
                {video.duration && (
                  <div className="absolute bottom-2 right-2">
                    <span className="px-2 py-1 text-xs font-medium rounded bg-black/70 text-white flex items-center gap-1">
                      <ClockIcon className="h-2.5 w-2.5" />
                      {formatDuration(video.duration)}
                    </span>
                  </div>
                )}
                {/* Play Overlay */}
                <div className="absolute inset-0 flex items-center justify-center bg-black/0 group-hover:bg-black/30 transition-colors">
                  <div className="p-2 rounded-full bg-white/90 text-primary opacity-0 group-hover:opacity-100 transition-opacity">
                    <PlayIcon className="h-6 w-6" />
                  </div>
                </div>
              </div>
              <div className="space-y-1 p-2 text-xs">
                <p className="font-medium truncate" title={video.title}>{video.title}</p>
                <div className="flex flex-wrap gap-x-2 gap-y-1 text-text-secondary">
                  <span className="font-medium text-text-primary">{video.source}</span>
                  {video.views !== undefined && (
                    <span className="flex items-center gap-1">
                      <EyeIcon className="h-3 w-3" />
                      {metricFormat.format(video.views)}
                    </span>
                  )}
                  {video.commentCount !== undefined && (
                    <span className="flex items-center gap-1">
                      <span>💬</span>
                      {metricFormat.format(video.commentCount)}
                    </span>
                  )}
                  {video.rating !== undefined && (
                    <span className="flex items-center gap-1">
                      <span>⭐</span>
                      {metricFormat.format(video.rating)}/5
                    </span>
                  )}
                  {video.uploadDate && (
                    <span className="flex items-center gap-1">
                      <ClockIcon className="h-3 w-3" />
                      {formatDate(video.uploadDate)}
                    </span>
                  )}
                  {video.quality && (
                    <span className="text-[10px] bg-primary/10 text-primary rounded px-1.5 py-0.5 flex items-center gap-1">
                      <Cog6ToothIcon className="h-2.5 w-2.5" />
                      {video.quality}
                    </span>
                  )}
                  {video.region && (
                    <span className="text-[10px] bg-blue-50 text-blue-600 rounded px-1.5 py-0.5 flex items-center gap-1">
                      <GlobeAltIcon className="h-2.5 w-2.5" />
                      {video.region}
                    </span>
                  )}
                </div>
                {video.preview && (
                  <button
                    type="button"
                    className="mr-2 underline"
                    onClick={(e) => { e.stopPropagation(); openPlayer(video, Date.now()); }}
                  >
                    {video.source === 'FANZA' ? 'Play preview' : 'Play in app'}
                  </button>
                )}
                {video.url && video.source !== 'Eporner' && isValidHttpUrl(video.url) && (
                  <a className="underline" href={video.url} target="_blank" rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}>
                    Open on {video.source} <span aria-hidden="true">↗</span>
                  </a>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

function isValidHttpUrl(url: string | null): boolean {
  if (!url) return false
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}