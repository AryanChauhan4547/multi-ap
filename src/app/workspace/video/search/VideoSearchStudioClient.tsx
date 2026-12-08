'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  AlertTriangle,
  Bookmark,
  Clock,
  Flame,
  History,
  LoaderCircle,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import {
  COUNTRY_OPTIONS,
  RESOLUTION_OPTIONS,
  type AdultVideoSource,
  type ResolutionFilter,
} from '@/lib/media-providers/adult-search-options'
import { BackNavigation } from '@/components/BackNavigation'
import {
  AdultVideoSearch,
  videoKey,
  type DurationFilter,
  type Video,
  type VideoSort,
} from './AdultVideoSearch'

export type ProviderStatus = {
  name: AdultVideoSource
  status: 'configured' | 'operational' | 'unavailable' | 'rate-limited' | 'authentication-failed'
  message: string
}

interface VideoSearchStudioClientProps {
  initialQuery: string
  page: number
  sort: VideoSort
  hasMore: boolean
  mediaTab?: boolean
  showAdultSources: boolean
  hasAccess: boolean
  ageConfirmed: boolean
  results: Video[]
  unavailable: string[]
  providerStatuses: ProviderStatus[]
}

type VideoTab = 'discover' | 'saved' | 'history'

const SAVED_VIDEOS_KEY = 'omni_adult_video_saved_v2'
const WATCH_HISTORY_KEY = 'omni_adult_video_history_v2'
const SEARCH_HISTORY_KEY = 'omni_adult_video_searches_v2'

const QUICK_CATEGORIES = [
  'HD 1080p',
  '4K Ultra HD',
  '60 FPS',
  'Indian',
  'Desi',
  'Amateur',
  'POV',
  'Brunette',
  'Blonde',
  'Latina',
  'Asian',
  'Ebony',
  'Redhead',
  'Massage',
  'Solo',
  'Couples',
  'Romantic',
  'Passionate',
  'Lingerie',
  'Outdoor',
  'Bedroom',
  'Hotel',
  'Office',
  'Fitness',
  'Cosplay',
  'Compilation',
  'Trending',
  'Full Length',
] as const

function readLocal<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback
  try {
    const raw = window.localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

function writeLocal<T>(key: string, value: T) {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // ignore storage quota errors
  }
}

export default function VideoSearchStudioClient({
  initialQuery,
  page: initialPage,
  sort: initialSort,
  hasMore: initialHasMore,
  mediaTab,
  showAdultSources,
  hasAccess,
  ageConfirmed,
  results: initialResults,
  unavailable: initialUnavailable,
  providerStatuses: initialStatuses,
}: VideoSearchStudioClientProps) {
  const router = useRouter()

  const [tab, setTab] = useState<VideoTab>('discover')
  const [input, setInput] = useState(initialQuery)
  const [activeQuery, setActiveQuery] = useState(initialQuery)
  const [sort, setSort] = useState<VideoSort>(initialSort)
  const [durationFilter, setDurationFilter] = useState<DurationFilter>('all')
  const [countryFilter, setCountryFilter] = useState('all')
  const [resolutionFilter, setResolutionFilter] = useState<ResolutionFilter>('all')

  const [results, setResults] = useState<Video[]>(initialResults)
  const [page, setPage] = useState(initialPage)
  const [hasMore, setHasMore] = useState(initialHasMore)
  const [unavailable, setUnavailable] = useState<string[]>(initialUnavailable)
  const [providerStatuses, setProviderStatuses] = useState<ProviderStatus[]>(initialStatuses)

  const [searching, setSearching] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [loadError, setLoadError] = useState('')

  // Persistent client collections (loaded after mount to avoid hydration mismatch)
  const [savedVideos, setSavedVideos] = useState<Video[]>([])
  const [watchHistory, setWatchHistory] = useState<Video[]>([])
  const [searchHistory, setSearchHistory] = useState<string[]>([])

  // Age verification state
  const [pendingAge, setPendingAge] = useState(false)
  const [ageError, setAgeError] = useState('')

  const sentinelRef = useRef<HTMLDivElement>(null)
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    queueMicrotask(() => {
      setSavedVideos(readLocal<Video[]>(SAVED_VIDEOS_KEY, []))
      setWatchHistory(readLocal<Video[]>(WATCH_HISTORY_KEY, []))
      setSearchHistory(readLocal<string[]>(SEARCH_HISTORY_KEY, []))
    })
  }, [])

  const savedKeys = useMemo(() => new Set(savedVideos.map(videoKey)), [savedVideos])

  const recordSearch = useCallback((term: string) => {
    setSearchHistory((prev) => {
      const next = [term, ...prev.filter((item) => item.toLowerCase() !== term.toLowerCase())].slice(0, 8)
      writeLocal(SEARCH_HISTORY_KEY, next)
      return next
    })
  }, [])

  const toggleSaveVideo = useCallback((video: Video) => {
    const key = videoKey(video)
    setSavedVideos((prev) => {
      const exists = prev.some((item) => videoKey(item) === key)
      const next = exists ? prev.filter((item) => videoKey(item) !== key) : [video, ...prev]
      writeLocal(SAVED_VIDEOS_KEY, next)
      return next
    })
  }, [])

  const recordWatch = useCallback((video: Video) => {
    const key = videoKey(video)
    setWatchHistory((prev) => {
      const next = [video, ...prev.filter((item) => videoKey(item) !== key)].slice(0, 40)
      writeLocal(WATCH_HISTORY_KEY, next)
      return next
    })
  }, [])

  const fetchCatalog = useCallback(
    async (
      queryToRun: string,
      targetPage: number,
      order: VideoSort,
      append: boolean,
      filters?: {
        country?: string
        resolution?: ResolutionFilter
      },
    ) => {
      const clean = queryToRun.trim().slice(0, 120)
      if (!clean) return

      const nextCountry = filters?.country ?? countryFilter
      const nextResolution = filters?.resolution ?? resolutionFilter

      abortRef.current?.abort()
      const controller = new AbortController()
      abortRef.current = controller

      if (append) {
        setLoadingMore(true)
      } else {
        setSearching(true)
        setActiveQuery(clean)
        setTab('discover')
        recordSearch(clean)
      }
      setLoadError('')

      try {
        const params = new URLSearchParams({
          q: clean,
          page: String(targetPage),
          sort: order,
        })
        if (nextCountry && nextCountry !== 'all') {
          params.set('country', nextCountry)
        }
        if (nextResolution && nextResolution !== 'all') {
          params.set('resolution', nextResolution)
        }
        const response = await fetch(`/api/media/adult-catalog?${params.toString()}`, {
          cache: 'no-store',
          signal: controller.signal,
        })
        if (!response.ok) {
          const payload = (await response.json().catch(() => null)) as { error?: string } | null
          throw new Error(payload?.error || 'Eporner search failed. Please retry shortly.')
        }
        const data = (await response.json()) as {
          results: Video[]
          hasMore: boolean
          unavailable: string[]
          providerStatuses: ProviderStatus[]
        }

        if (append) {
          setResults((prev) => {
            const known = new Set(prev.map(videoKey))
            const uniqueNew = data.results.filter((v) => {
              const k = videoKey(v)
              if (known.has(k)) return false
              known.add(k)
              return true
            })
            return [...prev, ...uniqueNew]
          })
          setUnavailable((prev) => Array.from(new Set([...prev, ...data.unavailable])))
        } else {
          setResults(data.results)
          setUnavailable(data.unavailable)
          if (typeof window !== 'undefined') {
            const urlParams = new URLSearchParams({ q: clean, page: '1', sort: order })
            if (mediaTab) urlParams.set('tab', 'video-search')
            if (nextCountry && nextCountry !== 'all') urlParams.set('country', nextCountry)
            if (nextResolution && nextResolution !== 'all') urlParams.set('resolution', nextResolution)
            window.history.replaceState(null, '', `?${urlParams.toString()}`)
          }
        }

        setPage(targetPage)
        setHasMore(Boolean(data.hasMore))
        setProviderStatuses(data.providerStatuses)
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return
        setLoadError(err instanceof Error ? err.message : 'Could not load results from Eporner.')
      } finally {
        if (abortRef.current === controller) {
          setSearching(false)
          setLoadingMore(false)
        }
      }
    },
    [countryFilter, mediaTab, recordSearch, resolutionFilter],
  )

  const applyCatalogFilters = useCallback(
    (next: { country?: string; resolution?: ResolutionFilter }) => {
      if (next.country !== undefined) setCountryFilter(next.country)
      if (next.resolution !== undefined) setResolutionFilter(next.resolution)
      const term = activeQuery.trim() || input.trim()
      if (term) {
        void fetchCatalog(term, 1, sort, false, next)
      }
    },
    [activeQuery, fetchCatalog, input, sort],
  )

  // Infinite scroll for Discover tab
  useEffect(() => {
    const node = sentinelRef.current
    if (!node || !hasMore || searching || loadingMore || tab !== 'discover' || !activeQuery) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          void fetchCatalog(activeQuery, page + 1, sort, true)
        }
      },
      { rootMargin: '500px' },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [hasMore, searching, loadingMore, tab, activeQuery, page, sort, fetchCatalog])

  async function confirmAge() {
    setPendingAge(true)
    setAgeError('')
    try {
      const response = await fetch('/api/media/age-verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ purpose: 'personal', confirm: true }),
      })
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null
        setAgeError(body?.error ?? 'Age confirmation failed.')
        return
      }
      router.refresh()
    } catch {
      setAgeError('Age confirmation failed. Try again.')
    } finally {
      setPendingAge(false)
    }
  }

  const epornerStatus = providerStatuses.find((p) => p.name === 'Eporner')

  return (
    <section
      className="mx-auto w-full max-w-7xl space-y-5 px-4 py-6 sm:px-6"
      aria-labelledby="video-search-title"
    >
      {/* Premium Ambient Cinema Studio Header */}
      <header className="relative overflow-hidden rounded-3xl border border-white/[0.08] bg-[radial-gradient(ellipse_at_top_left,rgba(244,63,94,0.16),transparent_60%),var(--omni-surface-2)] p-5 shadow-[0_20px_60px_-24px_rgba(0,0,0,0.8)] sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            {!mediaTab && (
              <div className="mb-2">
                <BackNavigation fallbackHref="/workspace/media" />
              </div>
            )}
            <div className="flex items-center gap-2">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-rose-400">
                18+ Cinema Studio
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                Eporner {epornerStatus?.status === 'unavailable' ? 'Unavailable' : 'Live'}
              </span>
            </div>
            <h1 id="video-search-title" className="text-2xl font-semibold tracking-tight text-[var(--omni-text)]">
              18+ Video Search
            </h1>
            <p className="text-xs text-[var(--omni-text-muted)]">
              Eporner search · Link-out playback · Saved &amp; watch history
            </p>
          </div>

          {showAdultSources && hasAccess && ageConfirmed && (
            <div className="inline-flex flex-wrap rounded-2xl border border-white/[0.08] bg-black/25 p-1 text-xs backdrop-blur-md">
              <button
                type="button"
                onClick={() => setTab('discover')}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 font-medium transition ${
                  tab === 'discover'
                    ? 'bg-rose-500 text-white shadow-sm'
                    : 'text-[var(--omni-text-muted)] hover:text-[var(--omni-text)]'
                }`}
              >
                <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                Discover {results.length > 0 ? `(${results.length})` : ''}
              </button>
              <button
                type="button"
                onClick={() => setTab('saved')}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 font-medium transition ${
                  tab === 'saved'
                    ? 'bg-rose-500 text-white shadow-sm'
                    : 'text-[var(--omni-text-muted)] hover:text-[var(--omni-text)]'
                }`}
              >
                <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                Saved ({savedVideos.length})
              </button>
              <button
                type="button"
                onClick={() => setTab('history')}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 font-medium transition ${
                  tab === 'history'
                    ? 'bg-rose-500 text-white shadow-sm'
                    : 'text-[var(--omni-text-muted)] hover:text-[var(--omni-text)]'
                }`}
              >
                <History className="h-3.5 w-3.5" aria-hidden="true" />
                History ({watchHistory.length})
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Access & Age Gates */}
      {!showAdultSources ? (
        <div className="omni-card p-6 text-sm text-[var(--omni-text-muted)]">
          This search is available to administrators and the workspace owner.
        </div>
      ) : !hasAccess ? (
        <div className="omni-card p-6 text-sm text-[var(--omni-text-muted)]">
          An active subscription is required to use Video Search.
        </div>
      ) : !ageConfirmed ? (
        <div className="omni-card max-w-lg space-y-3 p-6">
          <div className="flex items-center gap-2 text-amber-400">
            <ShieldAlert className="h-5 w-5" aria-hidden="true" />
            <p className="text-sm font-semibold text-[var(--omni-text)]">18+ Age Verification Required</p>
          </div>
          <p className="text-xs leading-relaxed text-[var(--omni-text-muted)]">
            You must confirm that you are 18 years of age or older before accessing adult video search and playback.
          </p>
          <button
            type="button"
            className="omni-btn-primary text-xs"
            disabled={pendingAge}
            onClick={confirmAge}
          >
            {pendingAge ? 'Confirming…' : 'Confirm I am 18 or older'}
          </button>
          {ageError && (
            <p role="alert" className="text-xs text-rose-400">
              {ageError}
            </p>
          )}
        </div>
      ) : (
        <>
          {/* Search & Filter Panel */}
          <div className="relative overflow-hidden rounded-3xl border border-rose-500/25 bg-gradient-to-br from-[#160a12]/95 via-[#0b0a10]/95 to-fuchsia-950/30 p-4 sm:p-5 shadow-[0_24px_70px_-24px_rgba(244,63,94,0.38)] backdrop-blur-2xl">
            <div
              className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-rose-400/60 to-transparent"
              aria-hidden="true"
            />
            <form
              role="search"
              aria-label="18+ videos"
              onSubmit={(event) => {
                event.preventDefault()
                void fetchCatalog(input, 1, sort, false)
              }}
              className="flex flex-wrap items-center gap-2.5"
            >
              <div className="group relative min-w-[220px] flex-1">
                <Search
                  className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-rose-300/70 transition group-focus-within:text-rose-300"
                  aria-hidden="true"
                />
                <input
                  id="adult-video-title"
                  name="q"
                  type="text"
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  placeholder="Search Eporner HD & 4K videos by title, performer, studio, or tag…"
                  maxLength={120}
                  autoComplete="off"
                  className="w-full rounded-2xl border border-white/[0.12] bg-black/50 py-3.5 pl-11 pr-10 text-[15px] text-white shadow-[inset_0_2px_10px_rgba(0,0,0,0.45)] placeholder:text-zinc-500 transition focus:border-rose-400/70 focus:bg-black/70 focus:outline-none focus:ring-4 focus:ring-rose-500/20"
                />
                {input && (
                  <button
                    type="button"
                    onClick={() => setInput('')}
                    aria-label="Clear search"
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-zinc-400 transition hover:bg-white/10 hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <button
                type="submit"
                disabled={!input.trim() || searching}
                className="inline-flex min-h-[48px] shrink-0 items-center gap-2 rounded-2xl bg-gradient-to-r from-rose-500 via-pink-500 to-fuchsia-600 px-6 text-sm font-semibold text-white shadow-lg shadow-rose-500/30 transition hover:-translate-y-0.5 hover:brightness-110 active:translate-y-0 disabled:opacity-45 disabled:hover:translate-y-0"
              >
                {searching ? (
                  <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Flame className="h-4 w-4" aria-hidden="true" />
                )}
                Search
              </button>
            </form>

            {/* Filter Strip */}
            <style>{`
              .omni-adult-filterbar {
                background: linear-gradient(180deg, rgba(255,255,255,.045), rgba(255,255,255,.015));
                border: 1px solid rgba(255,255,255,.08);
                border-radius: 20px;
                padding: 10px 14px;
                margin-top: 12px;
                backdrop-filter: blur(18px);
                box-shadow: inset 0 1px 0 rgba(255,255,255,.07), 0 12px 32px -18px rgba(0,0,0,.85);
              }
              .omni-adult-filterbar select {
                -webkit-appearance: none !important;
                -moz-appearance: none !important;
                appearance: none !important;
                background: rgba(12,8,14,.8) !important;
                border: 1px solid rgba(255,255,255,.12) !important;
                border-radius: 999px !important;
                padding: 6px 30px 6px 13px !important;
                font-weight: 600;
                color: #f4f4f5;
                background-image: linear-gradient(45deg, transparent 50%, #f472b6 50%), linear-gradient(135deg, #f472b6 50%, transparent 50%) !important;
                background-position: calc(100% - 16px) 52%, calc(100% - 11px) 52% !important;
                background-size: 5px 5px, 5px 5px !important;
                background-repeat: no-repeat !important;
                cursor: pointer;
                transition: all .2s ease;
              }
              .omni-adult-filterbar select:hover {
                border-color: rgba(244,63,94,.65) !important;
                box-shadow: 0 0 0 3px rgba(244,63,94,.18);
              }
            `}</style>
            <div className="omni-adult-filterbar flex flex-wrap items-center justify-between gap-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-2.5">
                <select
                  aria-label="Country filter"
                  value={countryFilter}
                  onChange={(event) => applyCatalogFilters({ country: event.target.value })}
                >
                  {COUNTRY_OPTIONS.map((option) => (
                    <option key={option.code} value={option.code}>
                      {option.label}
                    </option>
                  ))}
                </select>
                <div className="inline-flex rounded-full border border-white/[0.12] bg-black/50 p-0.5">
                  {(
                    [
                      ['all', 'Any length'],
                      ['short', '< 10m'],
                      ['medium', '10–30m'],
                      ['long', '30m+'],
                    ] as const
                  ).map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={durationFilter === value}
                      onClick={() => setDurationFilter(value)}
                      className={`rounded-full px-3 py-1 font-medium transition ${
                        durationFilter === value
                          ? 'bg-gradient-to-r from-rose-500 to-fuchsia-600 text-white shadow-sm'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <select
                  aria-label="Resolution filter"
                  value={resolutionFilter}
                  onChange={(event) =>
                    applyCatalogFilters({ resolution: event.target.value as ResolutionFilter })
                  }
                >
                  {RESOLUTION_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                <span className="sr-only" role="status">Duration filtering applies to loaded results only; provider-wide filtered counts are unavailable.</span>
              </div>

              <button
                type="button"
                onClick={() => {
                  const hadRemoteFilters =
                    countryFilter !== 'all' ||
                    resolutionFilter !== 'all'
                  setDurationFilter('all')
                  setCountryFilter('all')
                  setResolutionFilter('all')
                  if (hadRemoteFilters && activeQuery.trim()) {
                    void fetchCatalog(activeQuery, 1, sort, false, {
                      country: 'all',
                      resolution: 'all',
                    })
                  }
                }}
                className="rounded-full border border-white/[0.12] px-3 py-1.5 font-medium text-zinc-300 transition hover:border-rose-400/60 hover:text-white"
              >
                Clear All Filters
              </button>
            </div>

            {/* Recent Searches */}
            {searchHistory.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1 text-xs">
                <span className="inline-flex items-center gap-1 text-[var(--omni-text-muted)]">
                  <Clock className="h-3 w-3" aria-hidden="true" />
                  Recent:
                </span>
                {searchHistory.map((term) => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => {
                      setInput(term)
                      void fetchCatalog(term, 1, sort, false)
                    }}
                    className="rounded-full border border-[var(--omni-border)] bg-[var(--omni-surface)] px-2.5 py-0.5 text-[11px] text-[var(--omni-text)] transition hover:border-[var(--omni-accent)] hover:text-[var(--omni-accent)]"
                  >
                    {term}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setSearchHistory([])
                    writeLocal(SEARCH_HISTORY_KEY, [])
                  }}
                  className="ml-1 inline-flex items-center gap-1 text-[11px] text-[var(--omni-text-muted)] hover:text-rose-400"
                >
                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                  Clear
                </button>
              </div>
            )}
          </div>

          {/* Error Banner */}
          {loadError && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300"
            >
              <span className="inline-flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                {loadError}
              </span>
              {activeQuery && (
                <button
                  type="button"
                  onClick={() => void fetchCatalog(activeQuery, 1, sort, false)}
                  className="omni-btn-secondary px-3 py-1 text-xs"
                >
                  Retry
                </button>
              )}
            </div>
          )}

          {/* Loading Skeleton */}
          {searching && tab === 'discover' && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="Loading videos">
              {Array.from({ length: 9 }).map((_, idx) => (
                <div
                  key={idx}
                  className="overflow-hidden rounded-2xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)]"
                >
                  <div className="aspect-video animate-pulse bg-[var(--omni-surface)]" />
                  <div className="space-y-2 p-3">
                    <div className="h-4 w-4/5 animate-pulse rounded bg-[var(--omni-surface)]" />
                    <div className="h-3 w-1/2 animate-pulse rounded bg-[var(--omni-surface)]" />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Discover Tab */}
          {tab === 'discover' && !searching && (
            <>
              {!activeQuery ? (
                <div className="rounded-2xl border border-dashed border-[var(--omni-border)] bg-[var(--omni-surface-2)]/40 px-6 py-12 text-center">
                  <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--omni-accent-soft)] text-[var(--omni-accent)]">
                    <Flame className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <p className="text-sm font-medium text-[var(--omni-text)]">
                    Search Eporner&apos;s HD &amp; 4K Video Catalog
                  </p>
                  <p className="mt-1 text-xs text-[var(--omni-text-muted)]">
                    Enter a keyword above or explore a category below
                  </p>
                  <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                    {QUICK_CATEGORIES.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => {
                          setInput(tag)
                          void fetchCatalog(tag, 1, sort, false)
                        }}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[var(--omni-border)] bg-[var(--omni-surface-2)] px-3.5 py-1.5 text-xs font-medium text-[var(--omni-text)] transition hover:border-[var(--omni-accent)] hover:text-[var(--omni-accent)]"
                      >
                        <Sparkles className="h-3 w-3" aria-hidden="true" />
                        {tag}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <>
                  <AdultVideoSearch
                    results={results}
                    unavailable={unavailable}
                    loadedPages={page > 1 ? `pages 1–${page}` : 'page 1'}
                    showResults
                    sort={sort}
                    sorting={searching}
                    onSort={(nextSort) => {
                      setSort(nextSort)
                      void fetchCatalog(activeQuery, 1, nextSort, false)
                    }}
                    durationFilter={durationFilter}
                    compactGrid={false}
                    savedKeys={savedKeys}
                    onToggleSave={toggleSaveVideo}
                    onWatch={recordWatch}
                  />

                  {hasMore && (
                    <div ref={sentinelRef} className="flex justify-center pt-3">
                      <button
                        type="button"
                        disabled={loadingMore}
                        onClick={() => void fetchCatalog(activeQuery, page + 1, sort, true)}
                        className="omni-btn-secondary inline-flex items-center gap-2 px-5 py-2 text-xs font-medium disabled:opacity-60"
                      >
                        {loadingMore && <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                        {loadingMore ? 'Loading more Eporner videos…' : 'Load more videos'}
                      </button>
                    </div>
                  )}
                </>
              )}
            </>
          )}

          {/* Saved Videos Tab */}
          {tab === 'saved' && (
            <div className="space-y-4">
              {savedVideos.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[var(--omni-border)] px-6 py-12 text-center text-sm text-[var(--omni-text-muted)]">
                  No saved videos yet. Click the heart icon on any video card to save it here.
                </div>
              ) : (
                <AdultVideoSearch
                  results={savedVideos}
                  unavailable={[]}
                  loadedPages="saved collection"
                  showResults={false}
                  sort={sort}
                  sorting={false}
                  onSort={setSort}
                  durationFilter={durationFilter}
                  compactGrid={false}
                  savedKeys={savedKeys}
                  onToggleSave={toggleSaveVideo}
                  onWatch={recordWatch}
                />
              )}
            </div>
          )}

          {/* Watch History Tab */}
          {tab === 'history' && (
            <div className="space-y-4">
              {watchHistory.length > 0 && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setWatchHistory([])
                      writeLocal(WATCH_HISTORY_KEY, [])
                    }}
                    className="omni-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Clear watch history
                  </button>
                </div>
              )}
              {watchHistory.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[var(--omni-border)] px-6 py-12 text-center text-sm text-[var(--omni-text-muted)]">
                  No watch history yet. Videos you play will appear here.
                </div>
              ) : (
                <AdultVideoSearch
                  results={watchHistory}
                  unavailable={[]}
                  loadedPages="watch history"
                  showResults={false}
                  sort={sort}
                  sorting={false}
                  onSort={setSort}
                  durationFilter={durationFilter}
                  compactGrid={false}
                  savedKeys={savedKeys}
                  onToggleSave={toggleSaveVideo}
                  onWatch={recordWatch}
                />
              )}
            </div>
          )}
        </>
      )}
    </section>
  )
}
