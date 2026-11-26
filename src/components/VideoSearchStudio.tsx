'use client'

import { useState, useRef, useEffect, useCallback, type FormEvent, type ReactNode } from 'react'
import {
  MagnifyingGlassIcon,
  FilmIcon,
  PlayIcon,
  ClockIcon,
  EyeIcon,
  UserCircleIcon,
  CalendarIcon,
  AdjustmentsHorizontalIcon,
  XMarkIcon,
  SparklesIcon,
  ShieldCheckIcon,
  FunnelIcon,
  InformationCircleIcon,
} from '@heroicons/react/24/outline'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { VideoCard } from '@/components/media/VideoCard'
import { VideoPlayer } from '@/components/media/VideoPlayer'
import { WatchHistory } from '@/components/media/WatchHistory'

interface VideoSearchResult {
  id: string
  title: string
  description: string
  thumbnailUrl: string
  channelTitle: string
  channelId: string
  publishedAt: string
  duration: string
  viewCount: number
  provider: 'youtube' | 'vimeo' | 'dailymotion'
  embedUrl: string
  isEmbeddable: boolean
  videoUrl?: string
  quality?: string
  contentRating?: 'general' | 'mature' | 'adult'
  preview?: string
}

interface UnifiedSearchResponse {
  videos: VideoSearchResult[]
  totalResults: number
  providers: string[]
  query: string
  safeSearchUsed: string
}

const PROVIDER_OPTIONS = [
  { key: 'youtube', label: 'YouTube', color: 'text-red-600', bg: 'bg-red-50' },
  { key: 'vimeo', label: 'Vimeo', color: 'text-blue-600', bg: 'bg-blue-50' },
  { key: 'dailymotion', label: 'Dailymotion', color: 'text-green-600', bg: 'bg-green-50' },
]

const DURATION_OPTIONS = [
  { value: '', label: 'Any duration' },
  { value: 'short', label: 'Short (< 4 min)' },
  { value: 'medium', label: 'Medium (4-20 min)' },
  { value: 'long', label: 'Long (> 20 min)' },
]

const SORT_OPTIONS = [
  { value: 'relevance', label: 'Relevance' },
  { value: 'date', label: 'Newest' },
  { value: 'viewCount', label: 'Most Viewed' },
  { value: 'rating', label: 'Highest Rated' },
]

const SAFE_SEARCH_OPTIONS = [
  { value: 'strict', label: 'Strict' },
  { value: 'moderate', label: 'Moderate' },
  { value: 'none', label: 'Off (Admin only)' },
]

const PROVIDER_ICONS: Record<string, React.ReactNode> = {
  youtube: <span className="text-red-600 font-bold text-xs">YT</span>,
  vimeo: <span className="text-blue-600 font-bold text-xs">VM</span>,
  dailymotion: <span className="text-green-600 font-bold text-xs">DM</span>,
}

export function VideoSearchStudio({ isAdmin, children, searchOptions, searchResults, onSearch, onClear, privateSearch }: {
  isAdmin: boolean
  children?: ReactNode
  searchOptions?: ReactNode
  searchResults?: ReactNode
  onSearch?: (query: string) => void
  onClear?: () => void
  privateSearch?: boolean
}) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<VideoSearchResult[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [totalResults, setTotalResults] = useState(0)
  const [searchedProviders, setSearchedProviders] = useState<string[]>([])
  const [safeSearchUsed, setSafeSearchUsed] = useState('moderate')
  const [selectedVideo, setSelectedVideo] = useState<VideoSearchResult | null>(null)
  const [showPlayer, setShowPlayer] = useState(false)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [history, setHistory] = useState<string[]>([])
  const [showHistoryPanel, setShowHistoryPanel] = useState(false)

  // Filters
  const [maxResults, setMaxResults] = useState(20)
  const [orderBy, setOrderBy] = useState<'relevance' | 'date' | 'viewCount' | 'rating'>('relevance')
  const [duration, setDuration] = useState<'short' | 'medium' | 'long' | ''>('')
  const [safeSearch, setSafeSearch] = useState<'strict' | 'moderate' | 'none'>('moderate')
  const [providerFilter, setProviderFilter] = useState<'all' | 'youtube' | 'vimeo' | 'dailymotion'>('all')
  const [qualityFilter, setQualityFilter] = useState<'all' | 'hd' | '4k'>('all')

  const abortControllerRef = useRef<AbortController | null>(null)
  const resultsListRef = useRef<HTMLUListElement>(null)

  // Load history from localStorage
  useEffect(() => {
    try {
      const stored = localStorage.getItem('omniai-video-search-history')
      if (stored) setHistory(JSON.parse(stored))
    } catch {}
  }, [])

  // Save history to localStorage
  useEffect(() => {
    try {
      localStorage.setItem('omniai-video-search-history', JSON.stringify(history.slice(0, 20)))
    } catch {}
  }, [history])

  const addToHistory = (q: string) => {
    setHistory(prev => [q, ...prev.filter(h => h !== q)].slice(0, 20))
  }

  // Sort results based on selected order
  const sortedResults = useCallback((videos: VideoSearchResult[]): VideoSearchResult[] => {
    const sorted = [...videos]
    switch (orderBy) {
      case 'date':
        return sorted.sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime())
      case 'viewCount':
        return sorted.sort((a, b) => b.viewCount - a.viewCount)
      case 'rating':
        return sorted.sort((a, b) => b.viewCount - a.viewCount)
      case 'relevance':
      default:
        return sorted
    }
  }, [orderBy])

  const handleSearch = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    void runSearch(query)
  }

  const runSearch = async (value: string) => {
    const term = value.trim()
    if (!term) return
    onSearch?.(term)
    setSelectedVideo(null)
    setShowPlayer(false)

    if (abortControllerRef.current) {
      abortControllerRef.current.abort()
    }

    const controller = new AbortController()
    abortControllerRef.current = controller

    setLoading(true)
    setError(null)

    try {
      const providers = providerFilter === 'all' ? ['youtube', 'vimeo', 'dailymotion'] : [providerFilter]

      const response = await fetch('/api/video/search', {
        method: 'POST',
        signal: controller.signal,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          query: term,
          maxResults,
          orderBy,
          duration: duration || undefined,
          safeSearch,
          providers,
          quality: qualityFilter === 'all' ? undefined : qualityFilter,
        }),
      })

      if (!response.ok) {
        const err = await response.json().catch(() => ({ error: 'Search failed' }))
        throw new Error(err.error || 'Search request failed')
      }

      const data: UnifiedSearchResponse = await response.json()
      if (controller.signal.aborted) return

      const sorted = sortedResults(data.videos)
      setResults(sorted)
      setTotalResults(data.totalResults)
      setSearchedProviders(data.providers)
      setSafeSearchUsed(data.safeSearchUsed)
      if (!privateSearch) addToHistory(term)

      // Scroll to results
      resultsListRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    } catch (error) {
      if (controller.signal.aborted) return
      setError(error instanceof Error ? error.message : 'Search failed')
      setResults([])
      setTotalResults(0)
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null
        setLoading(false)
      }
    }
  }

  const clearResults = () => {
    abortControllerRef.current?.abort()
    abortControllerRef.current = null
    setLoading(false)
    onClear?.()
    setResults([])
    setTotalResults(0)
    setSearchedProviders([])
    setError(null)
    setSelectedVideo(null)
    setShowPlayer(false)
  }

  const openVideo = (video: VideoSearchResult | any) => {
    // Coerce entry to VideoSearchResult-like
    const v: VideoSearchResult = {
        id: video.id || video.videoId,
        title: video.title,
        description: video.description || '',
        thumbnailUrl: video.thumbnailUrl || video.thumbnail,
        embedUrl: video.embedUrl || video.preview,
        videoUrl: video.videoUrl || video.url,
        provider: video.provider || video.source,
        channelTitle: video.channelTitle || '',
        channelId: video.channelId || '',
        publishedAt: video.publishedAt || '',
        duration: video.duration || '0:00',
        viewCount: video.viewCount || 0,
        isEmbeddable: true,
        quality: video.quality
    }
    setSelectedVideo(v)
    setShowPlayer(true)
  }

  const closePlayer = () => {
    setShowPlayer(false)
    setSelectedVideo(null)
  }

  const handleProgressUpdate = useCallback((progress: { currentTime: number; duration: number; percentage: number }) => {
    if (selectedVideo) {
      // Update watch history with progress
      console.log('Progress update:', progress)
    }
  }, [selectedVideo])

  const handleQualityChange = useCallback((quality: string) => {
    if (selectedVideo) {
      console.log('Quality changed to:', quality)
    }
  }, [selectedVideo])

  const getProviderConfig = (provider: string) => {
    return PROVIDER_OPTIONS.find(p => p.key === provider) || PROVIDER_OPTIONS[0]
  }

  return (
    <div className="flex h-full flex-col bg-background">
      {/* Header */}
      <header className="flex-shrink-0 border-b border-border bg-background/80 backdrop-blur-sm sticky top-0 z-10">
        <div className="mx-auto max-w-7xl px-4 py-3">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-xl bg-primary/10 text-primary">
                <FilmIcon className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-lg font-semibold text-text-primary">Video Search</h1>
                <p className="text-xs text-text-tertiary">Search videos on YouTube, Vimeo & Dailymotion</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={clearResults}
                disabled={results.length === 0 && !loading && !searchResults}
                className="btn-ghost btn-sm h-9 gap-1.5 text-text-tertiary hover:text-primary disabled:opacity-30"
                aria-label="Clear results"
              >
                <XMarkIcon className="h-4 w-4" />
                <span className="hidden sm:inline">Clear</span>
              </button>
              <button
                onClick={() => setFiltersOpen(!filtersOpen)}
                className={`btn-ghost btn-sm h-9 gap-1.5 ${filtersOpen ? 'text-primary' : 'text-text-tertiary'}`}
                aria-label="Toggle filters"
                aria-expanded={filtersOpen}
              >
                <FunnelIcon className="h-4 w-4" />
                <span className="hidden sm:inline">Filters</span>
              </button>
              <button
                onClick={() => setShowHistoryPanel(!showHistoryPanel)}
                className={`btn-ghost btn-sm h-9 gap-1.5 ${showHistoryPanel ? 'text-primary' : 'text-text-tertiary'}`}
                aria-label="Toggle watch history"
                aria-expanded={showHistoryPanel}
              >
                <ClockIcon className="h-4 w-4" />
                <span className="hidden sm:inline">History</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto mx-auto max-w-7xl w-full px-4 py-4">
        <div className={`grid gap-6 ${filtersOpen ? 'lg:grid-cols-[280px_minmax(0,1fr)]' : ''} ${showHistoryPanel ? 'lg:grid-cols-[minmax(0,1fr)_280px]' : ''}`}>

          {/* Filters Panel */}
          <aside className={`lg:sticky lg:top-20 lg:h-[calc(100vh-8rem)] overflow-y-auto transition-all duration-300 ${filtersOpen ? 'block' : 'hidden'}`}>
            <div className="card p-4 rounded-xl border border-card-border bg-card shadow-sm space-y-5">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-text-primary flex items-center gap-2">
                  <AdjustmentsHorizontalIcon className="h-4 w-4" />
                  Search Filters
                </h3>
                <button
                  onClick={() => setFiltersOpen(false)}
                  className="lg:hidden btn-ghost btn-icon h-8 w-8 text-text-tertiary"
                  aria-label="Close filters"
                >
                  <XMarkIcon className="h-4 w-4" />
                </button>
              </div>

              {children}

              {/* Provider Filter */}
              <div>
                <label className="block text-sm font-medium text-text-primary mb-2">Provider</label>
                <Select value={providerFilter} onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setProviderFilter(e.target.value as any)} className="w-full">
                  <option value="all">All Providers</option>
                  <option value="youtube">YouTube</option>
                  <option value="vimeo">Vimeo</option>
                  <option value="dailymotion">Dailymotion</option>
                </Select>
              </div>

              {/* Quality Filter */}
              <div>
                <label className="block text-sm font-medium text-text-primary mb-2">Quality</label>
                <Select value={qualityFilter} onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setQualityFilter(e.target.value as any)} className="w-full">
                  <option value="all">Any Quality</option>
                  <option value="4k">4K</option>
                  <option value="hd">HD (1080p)</option>
                </Select>
              </div>

              {/* Safe Search */}
              <div>
                <label className="block text-sm font-medium text-text-primary mb-2 flex items-center gap-1">
                  SafeSearch
                  {!isAdmin && (
                    <span className="text-xs px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">Locked</span>
                  )}
                </label>
                <Select
                  value={safeSearch}
                  onChange={isAdmin ? (e: React.ChangeEvent<HTMLSelectElement>) => setSafeSearch(e.target.value as any) : undefined}
                  disabled={!isAdmin}
                  className="w-full"
                >
                  {SAFE_SEARCH_OPTIONS.map(opt => (
                    <option key={opt.value} value={opt.value} disabled={!isAdmin && opt.value === 'none'}>
                      {opt.label}
                    </option>
                  ))}
                </Select>
                <p className="mt-1 text-xs text-text-tertiary">
                  {isAdmin ? 'Admins can disable SafeSearch for research.' : 'SafeSearch is locked to Moderate for all users.'}
                </p>
              </div>

              {/* Duration Filter */}
              <div>
                <label className="block text-sm font-medium text-text-primary mb-2">Duration</label>
                <Select value={duration} onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setDuration(e.target.value as any)} className="w-full">
                  {DURATION_OPTIONS.map(opt => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </Select>
              </div>

              {/* Sort Order */}
              <div>
                <label className="block text-sm font-medium text-text-primary mb-2">Sort By</label>
                <Select value={orderBy} onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setOrderBy(e.target.value as any)} className="w-full">
                  {SORT_OPTIONS.map(opt => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </Select>
              </div>

              {/* Max Results */}
              <div>
                <label className="block text-sm font-medium text-text-primary mb-2 flex items-center justify-between">
                  Max Results <span className="text-xs text-text-tertiary">{maxResults}</span>
                </label>
                <input
                  type="range"
                  min="5"
                  max="50"
                  step="5"
                  value={maxResults}
                  onChange={(e) => setMaxResults(Number(e.target.value))}
                  className="w-full h-2 bg-background rounded-lg appearance-none accent-primary"
                />
              </div>

              {/* Search History */}
              {history.length > 0 && (
                <div className="pt-4 border-t border-border">
                  <h4 className="text-sm font-medium text-text-primary mb-2 flex items-center gap-1.5">
                    <ClockIcon className="h-3.5 w-3.5" />
                    Recent Searches
                  </h4>
                  <div className="space-y-1 max-h-40 overflow-y-auto">
                    {history.slice(0, 10).map((h, i) => (
                      <button
                        key={i}
                        onClick={() => { setQuery(h); void runSearch(h) }}
                        className="w-full text-left p-2 rounded-lg text-sm text-text-secondary hover:bg-sidebar-hover hover:text-text-primary transition-colors truncate"
                        title={h}
                      >
                        {h}
                      </button>
                    ))}
                  </div>
                  <button
                    onClick={() => { setHistory([]); localStorage.removeItem('omniai-video-search-history') }}
                    className="w-full mt-2 text-xs text-text-tertiary hover:text-red-600"
                  >
                    Clear history
                  </button>
                </div>
              )}
            </div>
          </aside>

          {/* Results Panel */}
          <main className="flex-1 flex flex-col min-w-0 lg:order-1">
            {/* Search Bar */}
            <form onSubmit={handleSearch} className="mb-4 flex items-start gap-2">
              <div className="relative min-w-0 flex-1">
                <MagnifyingGlassIcon className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-text-tertiary" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search videos on YouTube, Vimeo, Dailymotion…"
                  className="w-full pl-12 pr-10 py-3.5 text-base bg-background border border-border rounded-xl outline-none placeholder:text-text-tertiary transition-colors focus:border-primary focus:ring-2 focus:ring-primary-light"
                  aria-label="Video search query"
                  autoFocus
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => { setQuery(''); clearResults() }}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-text-tertiary hover:text-text-primary"
                    aria-label="Clear search"
                  >
                    <XMarkIcon className="h-5 w-5" />
                  </button>
                )}
                {loading && (
                  <div className="absolute right-12 top-1/2 -translate-y-1/2">
                    <div className="h-5 w-5 animate-spin border-2 border-primary border-t-transparent rounded-full" />
                  </div>
                )}
              </div>
              <button type="submit" className="btn-primary self-stretch" disabled={!query.trim() || loading}>Search</button>
            </form>
            {searchOptions}
            {searchResults}

            {/* Search Info */}
            {(totalResults > 0 || loading || error) && (
              <div className="mb-4 flex flex-wrap items-center gap-4 text-sm text-text-tertiary">
                {loading ? (
                  <span className="flex items-center gap-1.5">
                    <div className="h-4 w-4 animate-spin border-2 border-primary border-t-transparent rounded-full" />
                    Searching...
                  </span>
                ) : error ? (
                  <span className="text-red-600 flex items-center gap-1.5">
                    <InformationCircleIcon className="h-4 w-4" />
                    {error}
                  </span>
                ) : (
                  <>
                    <span>{totalResults.toLocaleString()} result(s) for <strong className="text-text-primary">&ldquo;{query}&rdquo;</strong></span>
                    <span className="flex items-center gap-1">
                      <ShieldCheckIcon className="h-3.5 w-3.5" />
                      SafeSearch: <span className="capitalize">{safeSearchUsed}</span>
                    </span>
                    {searchedProviders.length > 0 && (
                      <span className="flex items-center gap-1.5">
                        <SparklesIcon className="h-3.5 w-3.5" />
                        Sources: {searchedProviders.map(p => getProviderConfig(p).label).join(', ')}
                      </span>
                    )}
                  </>
                )}
              </div>
            )}

            {/* Results Grid */}
            <div className="flex-1 overflow-y-auto">
              {results.length === 0 && !loading && !error && (
                <div className="flex flex-col items-center justify-center h-[50vh] text-center text-text-tertiary px-8">
                  <div className="p-4 rounded-full bg-primary/10 text-primary mb-6">
                    <FilmIcon className="h-12 w-12" aria-hidden="true" />
                  </div>
                  <h3 className="text-xl font-medium text-text-secondary mb-2">Discover Videos</h3>
                  <p className="text-base max-w-md mb-8">
                    Enter a search query above to find videos on YouTube, Vimeo & Dailymotion.
                    Use filters to refine by provider, quality, duration and sort order.
                  </p>
                </div>
              )}

              {results.length > 0 && (
                <ul
                  ref={resultsListRef}
                  className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
                  role="list"
                  aria-label="Video search results"
                >
                  {results.map((video, index) => (
                    <li key={`${video.provider}-${video.id}`}>
                      <VideoCard
                        video={{
                          id: video.id,
                          title: video.title,
                          thumbnail: video.thumbnailUrl,
                          preview: video.embedUrl,
                          url: video.videoUrl,
                          source: video.provider,
                          quality: video.quality,
                          duration: video.duration,
                          publishedAt: video.publishedAt,
                          views: video.viewCount,
                        }}
                        onClick={openVideo}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </main>

          {/* Watch History Panel */}
          <aside className={`lg:sticky lg:top-20 lg:h-[calc(100vh-8rem)] overflow-y-auto transition-all duration-300 ${showHistoryPanel ? 'block' : 'hidden'} lg:order-2`}>
            <WatchHistory
              historyKey="omniai-video-watch-history"
              onPlayVideo={(video) => openVideo({
                id: video.videoId,
                title: video.title,
                description: '',
                thumbnailUrl: video.thumbnail || '',
                embedUrl: video.preview || '',
                videoUrl: video.url || '',
                provider: video.source as any,
                channelTitle: '',
                channelId: '',
                publishedAt: '',
                duration: video.duration || '0:00',
                viewCount: 0,
                isEmbeddable: true,
              })}
              onRemoveEntry={() => {}}
              onClearHistory={() => {}}
            />
          </aside>
        </div>
      </div>

      {/* Video Player Modal */}
      {showPlayer && selectedVideo && (
        <VideoPlayer
          video={{
            id: selectedVideo.id,
            title: selectedVideo.title,
            preview: selectedVideo.embedUrl,
            url: selectedVideo.videoUrl,
            source: selectedVideo.provider,
            quality: selectedVideo.quality,
            duration: selectedVideo.duration,
          }}
          onClose={closePlayer}
          onQualityChange={handleQualityChange}
          onProgressUpdate={handleProgressUpdate}
        />
      )}
    </div>
  )
}