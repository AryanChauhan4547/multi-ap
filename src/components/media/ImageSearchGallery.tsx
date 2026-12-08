'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Columns3,
  Copy,
  Download,
  ExternalLink,
  Flame,
  Heart,
  ImageIcon,
  LayoutGrid,
  LoaderCircle,
  RotateCcw,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import Link from 'next/link'
import {
  SOURCE_CATEGORY_LABELS,
  type SourceCategoryKey,
} from '@/lib/image-source-registry'
import type {
  FreshnessOption,
  ImageSearchItem,
  OrientationOption,
} from '@/app/api/media/image-search/route'

type ViewMode = 'grid' | 'masonry'
type GalleryTab = 'results' | 'trending' | 'saved'
type TrendingSectionKey =
  | 'trending_now'
  | 'today'
  | 'yesterday'
  | 'last_7_days'
  | 'last_30_days'
  | 'latest_uploads'
  | 'high_res_trending'
type QualityOption = 'all' | '720p' | '1080p' | '2k' | '4k' | '8k' | 'original' | 'large' | 'wallpaper'
type GallerySortOption = 'relevance' | 'resolution' | 'newest' | 'oldest' | 'dimensions' | 'trusted'

const TRENDING_SECTIONS: ReadonlyArray<{ key: TrendingSectionKey; label: string }> = [
  { key: 'trending_now', label: '🔥 Trending Now' },
  { key: 'today', label: '📅 Today' },
  { key: 'yesterday', label: '🕒 Yesterday' },
  { key: 'last_7_days', label: '📈 Last 7 Days' },
  { key: 'last_30_days', label: '🗓️ Last 30 Days' },
  { key: 'latest_uploads', label: '✨ Latest Uploads' },
  { key: 'high_res_trending', label: '🖼️ High-Res Trending' },
]

interface LiveSourceMetrics {
  configuredSources: number
  activeSources: number
  failingSources: number
  totalUniqueIndexedImages: number
  catalogDomainsCount: number
}

function resolutionTierLabel(width: number, height: number): string | null {
  if (!width || !height) return null
  const maxDim = Math.max(width, height)
  const minDim = Math.min(width, height)
  if (maxDim >= 7680) return '8K'
  if (maxDim >= 3840) return '4K'
  if (maxDim >= 2560) return '2K'
  if (maxDim >= 1920 && minDim >= 1080) return '1080p'
  if (maxDim >= 1280 && minDim >= 720) return 'HD'
  return null
}

function formatPublishedDate(iso?: string | null): string | null {
  if (!iso) return null
  try {
    return new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
  } catch {
    return null
  }
}

const MIN_ZOOM = 0.5
const MAX_ZOOM = 4
const ZOOM_STEP = 0.25

function buildPaginationItems(currentPage: number, totalPages: number): Array<number | 'ellipsis'> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1)
  }
  const items: Array<number | 'ellipsis'> = [1]
  const start = Math.max(2, currentPage - 1)
  const end = Math.min(totalPages - 1, currentPage + 1)
  if (start > 2) items.push('ellipsis')
  for (let p = start; p <= end; p++) {
    items.push(p)
  }
  if (end < totalPages - 1) items.push('ellipsis')
  items.push(totalPages)
  return items
}

interface GalleryPhoto extends ImageSearchItem {
  rank: number
  useProxy?: boolean
  badgeLabel?: string
}

interface GalleryProps {
  initialQuery?: string
  compact?: boolean
  hideSearchBox?: boolean
}

const HISTORY_STORAGE_KEY = 'omni_image_search_history_v2'
const SAVED_STORAGE_KEY = 'omni_image_search_saved_v2'

const QUICK_SUGGESTIONS = [
  'Mountain landscape',
  'Minimalist architecture',
  'Cinematic night city',
  'Luxury sports car',
  'Space nebula',
] as const

function downloadName(title: string, mime?: string): string {
  const base =
    title
      .normalize('NFKC')
      .replace(/[^\p{L}\p{N}]+/gu, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 72) || 'photo'
  const ext = mime?.toLowerCase().includes('png')
    ? 'png'
    : mime?.toLowerCase().includes('webp')
      ? 'webp'
      : 'jpg'
  return `${base}.${ext}`
}

function readStorageJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback
  try {
    const raw = window.localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

function writeStorageJson<T>(key: string, value: T) {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // ignore quota errors
  }
}

function HDPhoto({
  photo,
  fullSize = false,
  zoom = 1,
  masonry = false,
  priority = false,
  onBroken,
  onLoadedMeta,
}: {
  photo: GalleryPhoto
  fullSize?: boolean
  zoom?: number
  masonry?: boolean
  priority?: boolean
  onBroken?: (id: string) => void
  onLoadedMeta?: (id: string, width: number, height: number, usedProxy: boolean) => void
}) {
  const [useProxy, setUseProxy] = useState(Boolean(photo.useProxy))
  const [loaded, setLoaded] = useState(false)
  const [failed, setFailed] = useState(false)
  const [thumbOk, setThumbOk] = useState(true)
  const imgRef = useRef<HTMLImageElement>(null)
  const usingThumb = !fullSize && thumbOk && Boolean(photo.thumbUrl) && photo.thumbUrl !== photo.fullUrl

  const fullSrc = useProxy
    ? `/api/media/image-proxy?${new URLSearchParams({ url: photo.fullUrl })}`
    : photo.fullUrl
  // Grid cards use the fast server-resized thumbnail; the lightbox always loads the original HD file.
  const src = usingThumb ? photo.thumbUrl : fullSrc

  useEffect(() => {
    const img = imgRef.current
    if (!fullSize && img && img.complete && img.naturalWidth > 0 && img.naturalHeight > 0) {
      setLoaded(true)
    }
  }, [src, fullSize])

  const handleFailure = () => {
    if (usingThumb) {
      setThumbOk(false)
      return
    }
    if (!useProxy) {
      setUseProxy(true)
      return
    }
    setFailed(true)
    if (!fullSize) onBroken?.(photo.id)
  }

  if (failed) {
    return (
      <div className="flex h-full min-h-40 w-full items-center justify-center p-4 text-center text-xs text-[var(--omni-text-muted)]">
        {fullSize ? 'Full-size image could not be loaded from this host.' : 'Unavailable'}
      </div>
    )
  }

  if (fullSize) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={photo.title}
        decoding="async"
        loading="eager"
        referrerPolicy="no-referrer"
        onLoad={({ currentTarget: img }) => {
          if (img.naturalWidth === 0 || img.naturalHeight === 0) handleFailure()
        }}
        onError={handleFailure}
        style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }}
        className="max-h-full max-w-full object-contain transition-transform duration-150 ease-out select-none"
      />
    )
  }

  if (masonry) {
    return (
      <span className="relative block w-full bg-[var(--omni-surface)]">
        {!loaded && <span className="block aspect-[3/4] w-full animate-pulse bg-[var(--omni-surface)]" aria-hidden="true" />}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          ref={imgRef}
          src={src}
          alt={photo.title}
          decoding="async"
          loading={priority ? 'eager' : 'lazy'}
          fetchPriority={priority ? 'high' : 'auto'}
          referrerPolicy="no-referrer"
          onLoad={({ currentTarget: img }) => {
            const w = img.naturalWidth
            const h = img.naturalHeight
            if (w === 0 || h === 0 || (!usingThumb && (Math.max(w, h) < 350 || Math.min(w, h) < 220))) {
              setFailed(true)
              onBroken?.(photo.id)
              return
            }
            setLoaded(true)
            if (!usingThumb) onLoadedMeta?.(photo.id, w, h, useProxy)
          }}
          onError={handleFailure}
          className={`block w-full object-cover transition-all duration-300 group-hover:scale-[1.03] ${
            loaded ? 'h-auto opacity-100' : 'absolute inset-0 h-full opacity-0'
          }`}
        />
      </span>
    )
  }

  return (
    <span className="relative block h-full w-full">
      {!loaded && <span className="absolute inset-0 animate-pulse bg-[var(--omni-surface)]" aria-hidden="true" />}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        ref={imgRef}
        src={src}
        alt={photo.title}
        decoding="async"
        loading="lazy"
        referrerPolicy="no-referrer"
        onLoad={({ currentTarget: img }) => {
          const w = img.naturalWidth
          const h = img.naturalHeight
          if (w === 0 || h === 0 || (!usingThumb && (Math.max(w, h) < 350 || Math.min(w, h) < 220))) {
            setFailed(true)
            onBroken?.(photo.id)
            return
          }
          setLoaded(true)
          if (!usingThumb) onLoadedMeta?.(photo.id, w, h, useProxy)
        }}
        onError={handleFailure}
        className={`absolute inset-0 h-full w-full object-cover object-top transition-all duration-300 group-hover:scale-105 ${
          loaded ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </span>
  )
}

export function ImageSearchGallery({
  initialQuery = '',
  compact = false,
  hideSearchBox = false,
}: GalleryProps = {}) {
  const [input, setInput] = useState(initialQuery)
  const [activeQuery, setActiveQuery] = useState('')
  const [photos, setPhotos] = useState<GalleryPhoto[]>([])
  const [savedPhotos, setSavedPhotos] = useState<GalleryPhoto[]>([])
  const [history, setHistory] = useState<string[]>([])
  const [tab, setTab] = useState<GalleryTab>('results')

  useEffect(() => {
    queueMicrotask(() => {
      setSavedPhotos(readStorageJson<GalleryPhoto[]>(SAVED_STORAGE_KEY, []))
      setHistory(readStorageJson<string[]>(HISTORY_STORAGE_KEY, []))
    })
  }, [])

  // Server & client filter controls
  const [freshness, setFreshness] = useState<FreshnessOption>('year')
  const [size, setSize] = useState<QualityOption>('720p')
  const [orientation, setOrientation] = useState<OrientationOption>('all')
  const [category, setCategory] = useState<SourceCategoryKey>('all')
  const [selectedSite, setSelectedSite] = useState('')
  const [sourceMetrics, setSourceMetrics] = useState<LiveSourceMetrics | null>(null)
  const [trendingSection, setTrendingSection] = useState<TrendingSectionKey>('trending_now')
  const [trendingQuality, setTrendingQuality] = useState<'all' | '720p' | '1080p' | '2k' | '4k' | '8k'>('all')
  const [trendingCategory, setTrendingCategory] = useState<SourceCategoryKey>('all')
  const [trendingPhotos, setTrendingPhotos] = useState<GalleryPhoto[]>([])
  const [trendingPage, setTrendingPage] = useState(1)
  const [trendingTotalAvailable, setTrendingTotalAvailable] = useState(0)
  const [trendingTotalPages, setTrendingTotalPages] = useState(1)
  const [trendingHasMore, setTrendingHasMore] = useState(false)
  const [trendingLoading, setTrendingLoading] = useState(false)
  const [trendingFallbackNotice, setTrendingFallbackNotice] = useState(false)
  const [trendingSectionLabel, setTrendingSectionLabel] = useState('Trending Now')
  const [cleanOnly, setCleanOnly] = useState(true)

  useEffect(() => {
    let active = true
    fetch('/api/media/image-sources?limit=20')
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { configuredSources?: number; activeSources?: number; failingSources?: number; totalUniqueIndexedImages?: number; catalogDomainsCount?: number } | null) => {
        if (!active || !json) return
        setSourceMetrics({
          configuredSources: json.configuredSources ?? 0,
          activeSources: json.activeSources ?? 0,
          failingSources: json.failingSources ?? 0,
          totalUniqueIndexedImages: json.totalUniqueIndexedImages ?? 0,
          catalogDomainsCount: json.catalogDomainsCount ?? 0,
        })
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])
  const [adultMode, setAdultMode] = useState(false)
  const [strictSubject, setStrictSubject] = useState(true)
  const [sort, setSort] = useState<GallerySortOption>('relevance')
  const [viewMode, setViewMode] = useState<ViewMode>('grid')
  const cleanOnlyRef = useRef(true)
  const adultModeRef = useRef(false)
  const selectedSiteRef = useRef('')
  useEffect(() => {
    cleanOnlyRef.current = cleanOnly
  }, [cleanOnly])
  useEffect(() => {
    adultModeRef.current = adultMode
  }, [adultMode])
  useEffect(() => {
    selectedSiteRef.current = selectedSite
  }, [selectedSite])

  // Request & pagination states
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(50)
  const [totalAvailable, setTotalAvailable] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(false)
  const [elapsedMs, setElapsedMs] = useState<number | null>(null)
  const [errorMessage, setErrorMessage] = useState('')

  // Card / Lightbox actions
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null)
  const [zoom, setZoom] = useState(1)
  const [downloadingId, setDownloadingId] = useState<string | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [downloadError, setDownloadError] = useState('')

  const abortRef = useRef<AbortController | null>(null)
  const searchModeRef = useRef<'standard' | 'glamour'>('standard')
  const dialogRef = useRef<HTMLDialogElement>(null)
  const galleryTopRef = useRef<HTMLDivElement>(null)

  const savedIdSet = useMemo(() => new Set(savedPhotos.map((p) => p.id)), [savedPhotos])

  const recordHistory = useCallback((term: string) => {
    setHistory((prev) => {
      const next = [term, ...prev.filter((item) => item.toLowerCase() !== term.toLowerCase())].slice(0, 8)
      writeStorageJson(HISTORY_STORAGE_KEY, next)
      return next
    })
  }, [])

  const fetchPage = useCallback(
    async (
      queryToRun: string,
      targetPage: number,
      opts: {
        freshness: FreshnessOption
        size: QualityOption
        orientation: OrientationOption
        category: SourceCategoryKey
        sort: GallerySortOption
        cleanOnly?: boolean
        adultMode?: boolean
        site?: string
        mode?: 'standard' | 'glamour'
        scrollToTop?: boolean
      },
    ) => {
      const clean = queryToRun.trim().slice(0, 140)
      if (!clean) return

      abortRef.current?.abort()
      const controller = new AbortController()
      abortRef.current = controller

      setLoading(true)
      setErrorMessage('')
      setDownloadError('')
      setSelectedIndex(null)
      setZoom(1)
      setElapsedMs(null)
      setActiveQuery(clean)
      if ((opts.mode ?? searchModeRef.current) !== 'glamour') {
        setTab('results')
      }
      if (targetPage === 1) {
        recordHistory(clean)
      }

      try {
        const useClean = opts.cleanOnly ?? cleanOnlyRef.current
        const useAdult = opts.adultMode ?? adultModeRef.current
        const useSite = opts.site !== undefined ? opts.site : selectedSiteRef.current
        const useMode = opts.mode ?? searchModeRef.current
        const params = new URLSearchParams({
          q: clean,
          page: String(targetPage),
          freshness: opts.freshness,
          size: opts.size,
          orientation: opts.orientation,
          category: opts.category,
          sort: opts.sort,
          cleanOnly: useClean ? '1' : '0',
          safeSearch: useAdult ? 'off' : 'moderate',
          mode: useMode,
        })
        if (useSite) params.set('site', useSite)
        const response = await fetch(`/api/media/image-search?${params.toString()}`, {
          signal: controller.signal,
        })
        const data = (await response.json()) as {
          images?: ImageSearchItem[]
          page?: number
          pageSize?: number
          totalAvailable?: number
          totalPages?: number
          hasMore?: boolean
          elapsedMs?: number
          sourceMetrics?: LiveSourceMetrics | null
          error?: string
        }

        if (!response.ok) {
          throw new Error(data.error || 'Image search request failed.')
        }

        if (data.sourceMetrics) {
          setSourceMetrics(data.sourceMetrics)
        }

        const incoming = data.images ?? []
        const seen = new Set<string>()
        const pageItems: GalleryPhoto[] = []
        for (const item of incoming) {
          if (seen.has(item.id)) continue
          seen.add(item.id)
          pageItems.push({ ...item, rank: pageItems.length })
        }

        const resolvedPageSize = typeof data.pageSize === 'number' && data.pageSize > 0 ? data.pageSize : 50
        const resolvedPage = typeof data.page === 'number' && data.page >= 1 ? data.page : targetPage
        const resolvedHasMore = Boolean(data.hasMore)
        const resolvedTotalAvailable =
          typeof data.totalAvailable === 'number'
            ? data.totalAvailable
            : (resolvedPage - 1) * resolvedPageSize + pageItems.length
        const resolvedTotalPages =
          typeof data.totalPages === 'number' && data.totalPages >= 1
            ? data.totalPages
            : Math.max(
                1,
                resolvedHasMore
                  ? Math.max(resolvedPage + 1, Math.ceil(resolvedTotalAvailable / resolvedPageSize))
                  : Math.max(resolvedPage, Math.ceil(resolvedTotalAvailable / resolvedPageSize)),
              )

        setPhotos(pageItems)
        setPage(resolvedPage)
        setPageSize(resolvedPageSize)
        setTotalAvailable(resolvedTotalAvailable)
        setTotalPages(resolvedTotalPages)
        setHasMore(resolvedHasMore)
        if (typeof data.elapsedMs === 'number') {
          setElapsedMs(data.elapsedMs)
        }
        if (opts.scrollToTop) {
          galleryTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
        }
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return
        setErrorMessage(err instanceof Error ? err.message : 'Unable to load images right now.')
      } finally {
        if (abortRef.current === controller) {
          setLoading(false)
        }
      }
    },
    [recordHistory],
  )

  // Initial query support (e.g. when embedded in assistant messages)
  useEffect(() => {
    const clean = initialQuery.trim()
    if (!clean) return
    queueMicrotask(() => {
      setInput(clean)
      void fetchPage(clean, 1, { freshness, size, orientation, category, sort })
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuery])

  // Re-fetch when server-side filters or sort change during an active search
  const triggerFilterRefresh = useCallback(
    (
      nextFreshness: FreshnessOption,
      nextSize: QualityOption,
      nextOrientation: OrientationOption,
      nextCategory: SourceCategoryKey,
      nextSort: GallerySortOption = sort,
    ) => {
      if (!activeQuery) return
      void fetchPage(activeQuery, 1, {
        freshness: nextFreshness,
        size: nextSize,
        orientation: nextOrientation,
        category: nextCategory,
        sort: nextSort,
      })
    },
    [activeQuery, fetchPage, sort],
  )

  const goToPage = useCallback(
    (targetPage: number) => {
      const maxReachablePage = hasMore ? Math.max(totalPages, page + 1) : totalPages
      if (!activeQuery || loading || targetPage === page || targetPage < 1 || targetPage > maxReachablePage) return
      void fetchPage(activeQuery, targetPage, {
        freshness,
        size,
        orientation,
        category,
        sort,
        cleanOnly,
        adultMode,
        scrollToTop: true,
      })
    },
    [activeQuery, loading, page, totalPages, hasMore, fetchPage, freshness, size, orientation, category, sort, cleanOnly, adultMode],
  )

  const fetchTrendingFeed = useCallback(
    async (
      sectionToLoad: TrendingSectionKey,
      targetPage = 1,
      opts?: {
        quality?: 'all' | '720p' | '1080p' | '2k' | '4k' | '8k'
        category?: SourceCategoryKey
        scrollToTop?: boolean
      },
    ) => {
      setTrendingLoading(true)
      setErrorMessage('')
      setSelectedIndex(null)
      const qFilter = opts?.quality ?? trendingQuality
      const cFilter = opts?.category ?? trendingCategory
      try {
        const tzOffset = new Date().getTimezoneOffset()
        const params = new URLSearchParams({
          section: sectionToLoad,
          page: String(targetPage),
          pageSize: '50',
          tzOffset: String(tzOffset),
          quality: qFilter,
          category: cFilter,
        })
        const res = await fetch(`/api/media/image-trending?${params.toString()}`)
        const data = (await res.json()) as {
          items?: Array<ImageSearchItem & { badgeLabel?: string }>
          sectionLabel?: string
          fallbackToRecentlyPublished?: boolean
          page?: number
          totalAvailable?: number
          totalPages?: number
          hasMore?: boolean
          sourceMetrics?: LiveSourceMetrics | null
          error?: string
        }
        if (!res.ok) throw new Error(data.error || 'Failed to load trending feed.')
        if (data.sourceMetrics) setSourceMetrics(data.sourceMetrics)
        const items = (data.items ?? []).map((item, idx) => ({ ...item, rank: idx }))
        setTrendingPhotos(items)
        setTrendingSection(sectionToLoad)
        setTrendingSectionLabel(data.sectionLabel ?? 'Trending Now')
        setTrendingFallbackNotice(Boolean(data.fallbackToRecentlyPublished))
        setTrendingPage(data.page ?? targetPage)
        setTrendingTotalAvailable(data.totalAvailable ?? items.length)
        setTrendingTotalPages(data.totalPages ?? 1)
        setTrendingHasMore(Boolean(data.hasMore))
        if (opts?.scrollToTop) {
          galleryTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
        }
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Unable to load trending images.')
      } finally {
        setTrendingLoading(false)
      }
    },
    [trendingQuality, trendingCategory],
  )

  useEffect(() => {
    if (tab !== 'trending') return
    let cancelled = false
    queueMicrotask(() => {
      if (!cancelled) void fetchTrendingFeed(trendingSection, 1)
    })
    return () => {
      cancelled = true
    }
  }, [tab, trendingSection, fetchTrendingFeed])

  const displayedPhotos = useMemo(() => {
    if (tab === 'saved') return savedPhotos
    if (tab === 'trending') return trendingPhotos
    const filtered = strictSubject ? photos.filter((p) => p.matchesSubject) : photos
    return [...filtered].sort((a, b) => a.rank - b.rank)
  }, [tab, savedPhotos, trendingPhotos, photos, strictSubject])

  const selectedPhoto = selectedIndex !== null ? displayedPhotos[selectedIndex] : undefined

  const zoomIn = useCallback(() => {
    setZoom((z) => Math.min(MAX_ZOOM, Number((z + ZOOM_STEP).toFixed(2))))
  }, [])

  const zoomOut = useCallback(() => {
    setZoom((z) => Math.max(MIN_ZOOM, Number((z - ZOOM_STEP).toFixed(2))))
  }, [])

  const resetZoom = useCallback(() => {
    setZoom(1)
  }, [])

  // Keyboard navigation & zoom shortcuts in Lightbox
  useEffect(() => {
    if (selectedIndex === null) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'ArrowLeft') {
        event.preventDefault()
        setZoom(1)
        setSelectedIndex((idx) => (idx !== null && idx > 0 ? idx - 1 : idx))
      } else if (event.key === 'ArrowRight') {
        event.preventDefault()
        setZoom(1)
        setSelectedIndex((idx) => (idx !== null && idx < displayedPhotos.length - 1 ? idx + 1 : idx))
      } else if (event.key === '+' || event.key === '=') {
        event.preventDefault()
        zoomIn()
      } else if (event.key === '-' || event.key === '_') {
        event.preventDefault()
        zoomOut()
      } else if (event.key === '0') {
        event.preventDefault()
        resetZoom()
      } else if (event.key === 'Escape') {
        setZoom(1)
        dialogRef.current?.close()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [selectedIndex, displayedPhotos.length, zoomIn, zoomOut, resetZoom])

  const removeBrokenPhoto = useCallback((id: string) => {
    setPhotos((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const removeBrokenTrendingPhoto = useCallback((id: string) => {
    setTrendingPhotos((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const updatePhotoMeta = useCallback((id: string, width: number, height: number, usedProxy: boolean) => {
    setPhotos((prev) =>
      prev.map((item) =>
        item.id === id && (item.width !== width || item.height !== height || Boolean(item.useProxy) !== usedProxy)
          ? { ...item, width, height, useProxy: usedProxy }
          : item,
      ),
    )
  }, [])

  const toggleSavePhoto = useCallback((photo: GalleryPhoto) => {
    setSavedPhotos((prev) => {
      const exists = prev.some((item) => item.id === photo.id)
      const next = exists ? prev.filter((item) => item.id !== photo.id) : [photo, ...prev]
      writeStorageJson(SAVED_STORAGE_KEY, next)
      return next
    })
  }, [])

  const copyPhotoUrl = useCallback(async (photo: GalleryPhoto) => {
    try {
      await navigator.clipboard.writeText(photo.fullUrl)
      setCopiedId(photo.id)
      window.setTimeout(() => {
        setCopiedId((cur) => (cur === photo.id ? null : cur))
      }, 1500)
    } catch {
      // clipboard blocked
    }
  }, [])

  const downloadPhoto = useCallback(async (photo: GalleryPhoto) => {
    setDownloadingId(photo.id)
    setDownloadError('')
    try {
      const params = new URLSearchParams({
        url: photo.fullUrl,
        download: '1',
        filename: photo.title,
      })
      const response = await fetch(`/api/media/image-proxy?${params.toString()}`)
      if (!response.ok) {
        throw new Error('Could not download directly from this host. Use "Open original" to save it.')
      }
      const blob = await response.blob()
      const objectUrl = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = objectUrl
      anchor.download = downloadName(photo.title, blob.type)
      document.body.append(anchor)
      anchor.click()
      anchor.remove()
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500)
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : 'Download failed.')
    } finally {
      setDownloadingId(null)
    }
  }, [])

  const openLightbox = (index: number) => {
    setDownloadError('')
    setZoom(1)
    setSelectedIndex(index)
    dialogRef.current?.showModal()
  }

  return (
    <section
      className={compact ? 'w-full space-y-4' : 'mx-auto w-full max-w-7xl space-y-5 px-4 py-6 sm:px-6'}
      aria-label="Image Search"
    >
      {/* Premium Ambient Studio Header */}
      {!compact && (
        <div
          className={`relative overflow-hidden rounded-3xl border border-white/[0.08] p-5 sm:p-6 shadow-[0_20px_60px_-24px_rgba(0,0,0,0.75)] ${
            adultMode
              ? 'bg-[radial-gradient(ellipse_at_top_left,rgba(244,63,94,0.16),transparent_60%),var(--omni-surface-2)]'
              : 'bg-[radial-gradient(ellipse_at_top_left,rgba(99,102,241,0.16),transparent_60%),var(--omni-surface-2)]'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-[var(--omni-accent)]">
                  Visual Discovery Studio
                </span>
                {adultMode && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/40 bg-rose-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-rose-300">
                    18+ Unrestricted
                  </span>
                )}
              </div>
              <h2 className="text-2xl font-semibold tracking-tight text-[var(--omni-text)]">Image Search</h2>
              <p className="text-xs text-[var(--omni-text-muted)]">
                {sourceMetrics
                  ? `${sourceMetrics.activeSources} verified active sources · ${sourceMetrics.totalUniqueIndexedImages.toLocaleString()} indexed images · Multi-engine HD · 1-click HD downloads`
                  : 'Verified multi-engine HD image search · Instant 1-click HD downloads'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex flex-wrap rounded-2xl border border-white/[0.08] bg-black/25 p-1 text-xs backdrop-blur-md">
                <button
                  type="button"
                  onClick={() => {
                    searchModeRef.current = 'standard'
                    setTab('results')
                  }}
                  className={`rounded-xl px-3.5 py-1.5 font-medium transition ${
                    tab === 'results'
                      ? 'bg-[var(--omni-accent)] text-white shadow-sm'
                      : 'text-[var(--omni-text-muted)] hover:text-[var(--omni-text)]'
                  }`}
                >
                  Search {photos.length > 0 ? `(${displayedPhotos.length})` : ''}
                </button>
                <button
                  type="button"
                  onClick={() => setTab('trending')}
                  aria-pressed={tab === 'trending'}
                  className={`rounded-xl px-3.5 py-1.5 font-medium transition ${
                    tab === 'trending'
                      ? 'bg-[var(--omni-accent)] text-white shadow-sm'
                      : 'text-[var(--omni-text-muted)] hover:text-[var(--omni-text)]'
                  }`}
                >
                  Trending &amp; Fresh
                </button>
                <button
                  type="button"
                  onClick={() => setTab('saved')}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 font-medium transition ${
                    tab === 'saved'
                      ? 'bg-[var(--omni-accent)] text-white shadow-sm'
                      : 'text-[var(--omni-text-muted)] hover:text-[var(--omni-text)]'
                  }`}
                >
                  <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                  Saved ({savedPhotos.length})
                </button>
              </div>
              <Link
                href="/admin/image-sources"
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.1] bg-black/25 px-3 py-1.5 text-[11px] font-medium text-[var(--omni-text-muted)] transition hover:border-[var(--omni-accent)] hover:text-[var(--omni-text)]"
                title="Private Admin Source Monitoring Dashboard"
              >
                <Activity className="h-3.5 w-3.5" aria-hidden="true" />
                Sources
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Search Form & Filters (shown on Results & Saved tabs) */}
      {!hideSearchBox && (tab === 'results' || tab === 'saved') && (
        <div
          className={`relative overflow-hidden rounded-3xl border p-4 sm:p-5 backdrop-blur-2xl transition-all duration-300 ${
            adultMode
              ? 'border-rose-500/30 bg-gradient-to-br from-[#140a10]/95 via-[#0b0b10]/95 to-rose-950/30 shadow-[0_24px_70px_-24px_rgba(244,63,94,0.38)]'
              : 'border-white/[0.11] bg-gradient-to-br from-[#0e101c]/95 via-[#090b12]/95 to-indigo-950/35 shadow-[0_24px_70px_-24px_rgba(99,102,241,0.4)]'
          }`}
        >
          <div
            className={`pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent ${
              adultMode ? 'via-rose-400/60' : 'via-indigo-400/60'
            } to-transparent`}
            aria-hidden="true"
          />
          <form
            onSubmit={(event) => {
              event.preventDefault()
              void fetchPage(input, 1, { freshness, size, orientation, category, sort })
            }}
            className="flex flex-wrap items-center gap-2.5"
          >
            <div className="group relative min-w-[220px] flex-1">
              <Search
                className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-indigo-300/70 transition group-focus-within:text-indigo-300"
                aria-hidden="true"
              />
              <input
                type="text"
                value={input}
                onChange={(event) => setInput(event.target.value)}
                placeholder="Search any person, place, wallpaper, or subject..."
                className="w-full rounded-2xl border border-white/[0.12] bg-black/50 py-3.5 pl-11 pr-10 text-[15px] text-white shadow-[inset_0_2px_10px_rgba(0,0,0,0.45)] placeholder:text-zinc-500 transition focus:border-indigo-400/70 focus:bg-black/70 focus:outline-none focus:ring-4 focus:ring-indigo-500/20"
                aria-label="Search images"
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
              disabled={!input.trim() || loading}
              className={`inline-flex min-h-[48px] shrink-0 items-center gap-2 rounded-2xl px-6 text-sm font-semibold text-white shadow-lg transition hover:-translate-y-0.5 hover:brightness-110 active:translate-y-0 disabled:opacity-45 disabled:hover:translate-y-0 ${
                adultMode
                  ? 'bg-gradient-to-r from-rose-500 via-pink-500 to-fuchsia-600 shadow-rose-500/30'
                  : 'bg-gradient-to-r from-indigo-500 via-violet-500 to-fuchsia-500 shadow-indigo-500/30'
              }`}
            >
              {loading ? (
                <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles className="h-4 w-4" aria-hidden="true" />
              )}
              Search
            </button>
          </form>

          {/* Filter Strip */}
          <style>{`
            .omni-filterbar {
              background: linear-gradient(180deg, rgba(255,255,255,.045), rgba(255,255,255,.015));
              border: 1px solid rgba(255,255,255,.08);
              border-radius: 20px;
              padding: 12px 14px;
              margin-top: 12px;
              backdrop-filter: blur(18px);
              box-shadow: inset 0 1px 0 rgba(255,255,255,.07), 0 12px 32px -18px rgba(0,0,0,.85);
            }
            .omni-filterbar select {
              -webkit-appearance: none !important;
              -moz-appearance: none !important;
              appearance: none !important;
              background: rgba(8,10,18,.78) !important;
              border: 1px solid rgba(255,255,255,.12) !important;
              border-radius: 999px !important;
              padding: 6px 30px 6px 13px !important;
              font-weight: 600;
              color: #f4f4f5;
              background-image: linear-gradient(45deg, transparent 50%, #a1a1aa 50%), linear-gradient(135deg, #a1a1aa 50%, transparent 50%) !important;
              background-position: calc(100% - 16px) 52%, calc(100% - 11px) 52% !important;
              background-size: 5px 5px, 5px 5px !important;
              background-repeat: no-repeat !important;
              cursor: pointer;
              transition: all .2s ease;
            }
            .omni-filterbar select:hover {
              border-color: rgba(129,140,248,.65) !important;
              box-shadow: 0 0 0 3px rgba(99,102,241,.18);
            }
            .omni-filterbar > button, .omni-filterbar > div > button {
              border-radius: 999px !important;
              transition: all .2s ease;
            }
            .omni-filterbar > button:hover {
              transform: translateY(-1px);
            }
            .omni-filterbar > div {
              border-radius: 999px !important;
              background: rgba(8,10,18,.78) !important;
              border-color: rgba(255,255,255,.12) !important;
            }
            .omni-filterbar > label > span {
              text-transform: uppercase;
              letter-spacing: .1em;
              font-size: 9px;
              font-weight: 700;
              color: rgba(161,161,170,.78);
            }
          `}</style>
          <div className="omni-filterbar flex flex-wrap items-center gap-2.5 text-xs">
            <label className="inline-flex items-center gap-1.5 text-[var(--omni-text-muted)]">
              <span>Sources</span>
              <select
                value={category}
                onChange={(event) => {
                  const next = event.target.value as SourceCategoryKey
                  setCategory(next)
                  triggerFilterRefresh(freshness, size, orientation, next)
                }}
                className="omni-input py-1 text-xs"
              >
                {(Object.keys(SOURCE_CATEGORY_LABELS) as SourceCategoryKey[]).map((key) => (
                  <option key={key} value={key}>
                    {SOURCE_CATEGORY_LABELS[key]}
                  </option>
                ))}
              </select>
            </label>

            <label className="inline-flex items-center gap-1.5 text-[var(--omni-text-muted)]">
              <span>Freshness</span>
              <select
                value={freshness}
                onChange={(event) => {
                  const next = event.target.value as FreshnessOption
                  setFreshness(next)
                  triggerFilterRefresh(next, size, orientation, category)
                }}
                className="omni-input py-1 text-xs"
              >
                <option value="year">Recent only (Past year)</option>
                <option value="month">Past month</option>
                <option value="week">Past week</option>
                <option value="all">Any time</option>
              </select>
            </label>

            <label className="inline-flex items-center gap-1.5 text-[var(--omni-text-muted)]">
              <span>Quality</span>
              <select
                value={size}
                onChange={(event) => {
                  const next = event.target.value as QualityOption
                  setSize(next)
                  triggerFilterRefresh(freshness, next, orientation, category, sort)
                }}
                className="omni-input py-1 text-xs"
              >
                <option value="720p">720p+ (HD)</option>
                <option value="1080p">1080p+ (Full HD)</option>
                <option value="2k">2K+ (QHD)</option>
                <option value="4k">4K+ (Ultra HD)</option>
                <option value="8k">8K+</option>
                <option value="original">Original / Highest</option>
                <option value="all">All Resolutions</option>
              </select>
            </label>

            <div className="inline-flex rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface)] p-0.5">
              {(['all', 'landscape', 'portrait', 'square'] as const).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  aria-pressed={orientation === opt}
                  onClick={() => {
                    setOrientation(opt)
                    triggerFilterRefresh(freshness, size, opt, category)
                  }}
                  className={`rounded-lg px-2.5 py-1 capitalize transition ${
                    orientation === opt
                      ? 'bg-[var(--omni-accent)] font-medium text-white'
                      : 'text-[var(--omni-text-muted)] hover:text-[var(--omni-text)]'
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>

            <button
              type="button"
              aria-pressed={cleanOnly}
              onClick={() => {
                const next = !cleanOnly
                setCleanOnly(next)
                cleanOnlyRef.current = next
                if (activeQuery) {
                  void fetchPage(activeQuery, 1, {
                    freshness,
                    size,
                    orientation,
                    category,
                    sort,
                    cleanOnly: next,
                  })
                }
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 font-medium transition ${
                cleanOnly
                  ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                  : 'border-[var(--omni-border)] bg-[var(--omni-surface)] text-[var(--omni-text-muted)] hover:text-[var(--omni-text)]'
              }`}
            >
              {cleanOnly && <Check className="h-3 w-3" aria-hidden="true" />}
              Real photos only (No AI / News)
            </button>

            <button
              type="button"
              aria-pressed={strictSubject}
              onClick={() => setStrictSubject((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 font-medium transition ${
                strictSubject
                  ? 'border-[var(--omni-accent)] bg-[var(--omni-accent-soft)] text-[var(--omni-accent)]'
                  : 'border-[var(--omni-border)] bg-[var(--omni-surface)] text-[var(--omni-text-muted)] hover:text-[var(--omni-text)]'
              }`}
            >
              {strictSubject && <Check className="h-3 w-3" aria-hidden="true" />}
              Exact subject only
            </button>

            <button
              type="button"
              aria-pressed={adultMode}
              onClick={() => {
                const next = !adultMode
                setAdultMode(next)
                adultModeRef.current = next
                if (activeQuery) {
                  void fetchPage(activeQuery, 1, {
                    freshness,
                    size,
                    orientation,
                    category,
                    sort,
                    adultMode: next,
                  })
                }
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 font-semibold transition ${
                adultMode
                  ? 'border-rose-500/60 bg-rose-500/20 text-rose-300 shadow-[0_0_20px_-6px_rgba(244,63,94,0.6)]'
                  : 'border-[var(--omni-border)] bg-[var(--omni-surface)] text-[var(--omni-text-muted)] hover:border-rose-500/40 hover:text-rose-300'
              }`}
            >
              <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
              18+ Mode: {adultMode ? 'ON' : 'OFF'}
            </button>

            {selectedSite && (
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--omni-accent)] bg-[var(--omni-accent-soft)] px-2.5 py-1 font-mono text-[11px] text-[var(--omni-accent)]">
                site:{selectedSite}
                <button
                  type="button"
                  aria-label={`Remove site filter ${selectedSite}`}
                  onClick={() => {
                    setSelectedSite('')
                    selectedSiteRef.current = ''
                    if (activeQuery) {
                      void fetchPage(activeQuery, 1, { freshness, size, orientation, category, sort, site: '' })
                    }
                  }}
                  className="hover:text-white"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}
          </div>

          {/* Recent Search History Chips */}
          {history.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1 text-xs">
              <span className="inline-flex items-center gap-1 text-[var(--omni-text-muted)]">
                <Clock className="h-3 w-3" aria-hidden="true" />
                Recent:
              </span>
              {history.map((term) => (
                <button
                  key={term}
                  type="button"
                  onClick={() => {
                    setInput(term)
                    void fetchPage(term, 1, { freshness, size, orientation, category, sort })
                  }}
                  className="rounded-full border border-[var(--omni-border)] bg-[var(--omni-surface)] px-2.5 py-0.5 text-[11px] text-[var(--omni-text)] transition hover:border-[var(--omni-accent)] hover:text-[var(--omni-accent)]"
                >
                  {term}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setHistory([])
                  writeStorageJson(HISTORY_STORAGE_KEY, [])
                }}
                aria-label="Clear search history"
                className="ml-1 inline-flex items-center gap-1 text-[11px] text-[var(--omni-text-muted)] hover:text-rose-400"
              >
                <Trash2 className="h-3 w-3" aria-hidden="true" />
                Clear
              </button>
            </div>
          )}
        </div>
      )}

      {/* Error Banner */}
      {errorMessage && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300"
        >
          <span className="inline-flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            {errorMessage}
          </span>
          {activeQuery && (
            <button
              type="button"
              onClick={() => void fetchPage(activeQuery, page, { freshness, size, orientation, category, sort })}
              className="omni-btn-secondary px-3 py-1 text-xs"
            >
              Retry
            </button>
          )}
        </div>
      )}

      {/* Trending & Fresh Discovery Section Bar */}
      {tab === 'trending' && (
        <div className="space-y-2.5 rounded-3xl border border-white/[0.1] bg-gradient-to-br from-[#0e101c]/90 via-[#090b12]/90 to-indigo-950/30 p-4 backdrop-blur-xl">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {TRENDING_SECTIONS.map((sec) => (
                <button
                  key={sec.key}
                  type="button"
                  onClick={() => setTrendingSection(sec.key)}
                  className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                    trendingSection === sec.key
                      ? 'border-indigo-400/70 bg-gradient-to-r from-indigo-500 via-violet-500 to-fuchsia-500 text-white shadow-sm'
                      : 'border-white/[0.1] bg-black/40 text-[var(--omni-text-muted)] hover:border-indigo-400/40 hover:text-white'
                  }`}
                >
                  {sec.label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <label className="inline-flex items-center gap-1.5 text-[var(--omni-text-muted)]">
                <span>Quality</span>
                <select
                  aria-label="Trending quality filter"
                  value={trendingQuality}
                  onChange={(e) => {
                    const nextQ = e.target.value as 'all' | '720p' | '1080p' | '2k' | '4k' | '8k'
                    setTrendingQuality(nextQ)
                    void fetchTrendingFeed(trendingSection, 1, { quality: nextQ })
                  }}
                  className="rounded-full border border-white/[0.12] bg-black/50 px-2.5 py-1 text-[11px] font-medium text-white"
                >
                  <option value="all">All Resolutions</option>
                  <option value="720p">720p+ (HD)</option>
                  <option value="1080p">1080p+ (Full HD)</option>
                  <option value="2k">2K+ (QHD)</option>
                  <option value="4k">4K+ (Ultra HD)</option>
                  <option value="8k">8K+</option>
                </select>
              </label>
              <label className="inline-flex items-center gap-1.5 text-[var(--omni-text-muted)]">
                <span>Category</span>
                <select
                  aria-label="Trending category filter"
                  value={trendingCategory}
                  onChange={(e) => {
                    const nextC = e.target.value as SourceCategoryKey
                    setTrendingCategory(nextC)
                    void fetchTrendingFeed(trendingSection, 1, { category: nextC })
                  }}
                  className="rounded-full border border-white/[0.12] bg-black/50 px-2.5 py-1 text-[11px] font-medium text-white"
                >
                  {(Object.keys(SOURCE_CATEGORY_LABELS) as SourceCategoryKey[]).map((key) => (
                    <option key={key} value={key}>
                      {SOURCE_CATEGORY_LABELS[key]}
                    </option>
                  ))}
                </select>
              </label>
              <span className="text-[var(--omni-text-muted)]">
                Timezone: {typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone : 'UTC'}
              </span>
            </div>
          </div>
          {trendingFallbackNotice && (
            <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-[11px] text-amber-200">
              Showing <strong>Recently Published</strong> — no images in this window have verified trending engagement signals yet.
            </p>
          )}
        </div>
      )}

      {/* Initial Loading Skeleton */}
      {((loading && tab === 'results') || (trendingLoading && tab === 'trending')) && (
        <div className="space-y-3" aria-label="Loading image results">
          <div className="flex items-center gap-2 text-xs text-[var(--omni-text-muted)]">
            <LoaderCircle className="h-4 w-4 animate-spin text-[var(--omni-accent)]" aria-hidden="true" />
            <span>
              {tab === 'trending'
                ? `Loading ${trendingSectionLabel}…`
                : `Searching HD images for “${activeQuery}”…`}
            </span>
          </div>
          <div
            className={
              compact
                ? 'grid grid-cols-2 gap-3 sm:grid-cols-3'
                : 'grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5'
            }
          >
            {Array.from({ length: 10 }).map((_, idx) => (
              <div
                key={idx}
                className="overflow-hidden rounded-2xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)]"
              >
                <div className="aspect-[4/3] animate-pulse bg-[var(--omni-surface)]" />
                <div className="space-y-2 p-2.5">
                  <div className="h-3 w-3/4 animate-pulse rounded bg-[var(--omni-surface)]" />
                  <div className="h-7 w-full animate-pulse rounded-lg bg-[var(--omni-surface)]" />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Results / Trending / Saved Toolbar + Gallery */}
      {((!loading && tab === 'results' && activeQuery) || (!trendingLoading && tab === 'trending') || tab === 'saved') && (
        <div ref={galleryTopRef} className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--omni-border)] pb-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-[var(--omni-border)] bg-[var(--omni-surface-2)] px-3 py-1 text-xs font-medium text-[var(--omni-text)]">
                {tab === 'saved' ? (
                  <>
                    {displayedPhotos.length.toLocaleString()}{' '}
                    {displayedPhotos.length === 1 ? 'saved photo' : 'saved photos'}
                  </>
                ) : tab === 'trending' ? (
                  <>
                    {trendingSectionLabel} · {trendingTotalAvailable.toLocaleString()} indexed{' '}
                    {trendingTotalAvailable === 1 ? 'image' : 'images'}
                  </>
                ) : displayedPhotos.length > 0 ? (
                  <>
                    Showing {((page - 1) * pageSize + 1).toLocaleString()}–
                    {((page - 1) * pageSize + displayedPhotos.length).toLocaleString()} of{' '}
                    {Math.max(totalAvailable, (page - 1) * pageSize + displayedPhotos.length).toLocaleString()}{' '}
                    verified results
                    {elapsedMs !== null ? ` (${(elapsedMs / 1000).toFixed(2)}s)` : ''}
                  </>
                ) : (
                  <>
                    0 results
                    {elapsedMs !== null ? ` (${(elapsedMs / 1000).toFixed(2)}s)` : ''}
                  </>
                )}
              </span>
              {tab === 'results' && freshness !== 'all' && (
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-300">
                  <Check className="h-3 w-3" aria-hidden="true" />
                  No old pics
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {/* Layout Toggle */}
              <div className="inline-flex rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)] p-0.5 text-xs">
                <button
                  type="button"
                  aria-label="Grid layout"
                  aria-pressed={viewMode === 'grid'}
                  onClick={() => setViewMode('grid')}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 transition ${
                    viewMode === 'grid'
                      ? 'bg-[var(--omni-accent)] font-medium text-white'
                      : 'text-[var(--omni-text-muted)] hover:text-[var(--omni-text)]'
                  }`}
                >
                  <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                  Grid
                </button>
                <button
                  type="button"
                  aria-label="Masonry layout"
                  aria-pressed={viewMode === 'masonry'}
                  onClick={() => setViewMode('masonry')}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 transition ${
                    viewMode === 'masonry'
                      ? 'bg-[var(--omni-accent)] font-medium text-white'
                      : 'text-[var(--omni-text-muted)] hover:text-[var(--omni-text)]'
                  }`}
                >
                  <Columns3 className="h-3.5 w-3.5" aria-hidden="true" />
                  Masonry
                </button>
              </div>

              {tab === 'results' && (
                <label className="flex items-center gap-2 text-xs text-[var(--omni-text-muted)]">
                  <span>Sort</span>
                  <select
                    value={sort}
                    onChange={(event) => {
                      const nextSort = event.target.value as GallerySortOption
                      setSort(nextSort)
                      triggerFilterRefresh(freshness, size, orientation, category, nextSort)
                    }}
                    className="omni-input py-1.5 text-xs"
                  >
                    <option value="relevance">Most Relevant</option>
                    <option value="resolution">Highest Resolution</option>
                    <option value="newest">Newest Discovered</option>
                    <option value="oldest">Oldest Discovered</option>
                    <option value="dimensions">Largest Dimensions</option>
                    <option value="trusted">Most Trusted Sources</option>
                  </select>
                </label>
              )}
            </div>
          </div>

          {downloadError && <p role="status" className="text-xs text-rose-400">{downloadError}</p>}

          {displayedPhotos.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--omni-border)] px-6 py-12 text-center text-sm text-[var(--omni-text-muted)]">
              {tab === 'saved' ? (
                <p>No saved photos yet. Click the heart icon on any image to bookmark it here.</p>
              ) : tab === 'trending' ? (
                <div>
                  <p>No indexed images matched {trendingSectionLabel} with the current quality/category filters.</p>
                  {(trendingQuality !== 'all' || trendingCategory !== 'all') && (
                    <button
                      type="button"
                      onClick={() => {
                        setTrendingQuality('all')
                        setTrendingCategory('all')
                        void fetchTrendingFeed(trendingSection, 1, { quality: 'all', category: 'all' })
                      }}
                      className="omni-btn-secondary mt-3 px-4 py-1.5 text-xs"
                    >
                      Reset Trending filters
                    </button>
                  )}
                </div>
              ) : photos.length > 0 && strictSubject ? (
                <div>
                  <p>No photos matched &ldquo;Exact subject only&rdquo; ({photos.length} results available).</p>
                  <button
                    type="button"
                    onClick={() => setStrictSubject(false)}
                    className="omni-btn-secondary mt-3 px-4 py-1.5 text-xs"
                  >
                    Show all {photos.length} results
                  </button>
                </div>
              ) : (
                <div>
                  <p>No HD photos found with the current filters.</p>
                  {freshness !== 'all' && (
                    <button
                      type="button"
                      onClick={() => {
                        setFreshness('all')
                        setSize('all')
                        setCategory('all')
                        triggerFilterRefresh('all', 'all', orientation, 'all')
                      }}
                      className="omni-btn-secondary mt-3 px-4 py-1.5 text-xs"
                    >
                      Broaden filters &amp; search again
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div
              aria-label="Image results"
              className={
                viewMode === 'masonry'
                  ? compact
                    ? 'columns-2 gap-3 space-y-3 sm:columns-3'
                    : 'columns-2 gap-3.5 space-y-3.5 sm:columns-3 md:columns-4 lg:columns-5'
                  : compact
                    ? 'grid grid-cols-2 gap-3 sm:grid-cols-3'
                    : 'grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5'
              }
            >
              {displayedPhotos.map((photo, index) => {
                const isSaved = savedIdSet.has(photo.id)
                return (
                  <article
                    key={photo.id}
                    className={`group relative flex min-w-0 flex-col overflow-hidden rounded-2xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)] transition-all hover:border-[var(--omni-accent)]/60 hover:shadow-lg ${
                      viewMode === 'masonry' ? 'break-inside-avoid' : ''
                    }`}
                  >
                    <div className={viewMode === 'masonry' ? 'relative overflow-hidden bg-black/30' : 'relative aspect-[4/3] overflow-hidden bg-black/30'}>
                      <button
                        type="button"
                        aria-label={`View ${photo.title} full size`}
                        onClick={() => openLightbox(index)}
                        className="block h-full w-full text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--omni-accent)]"
                      >
                        <HDPhoto
                          photo={photo}
                          masonry={viewMode === 'masonry'}
                          priority={index < 10}
                          onBroken={
                            tab === 'results'
                              ? removeBrokenPhoto
                              : tab === 'trending'
                                ? removeBrokenTrendingPhoto
                                : undefined
                          }
                          onLoadedMeta={tab === 'results' ? updatePhotoMeta : undefined}
                        />
                      </button>

                      {/* Resolution & genuine tier pill */}
                      {photo.width > 0 && photo.height > 0 && (
                        <span className="pointer-events-none absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-full bg-black/75 px-2 py-0.5 font-mono text-[10px] text-white backdrop-blur-sm">
                          {resolutionTierLabel(photo.width, photo.height) && (
                            <span className="font-bold text-indigo-300">{resolutionTierLabel(photo.width, photo.height)}</span>
                          )}
                          <span>{photo.width}×{photo.height}</span>
                        </span>
                      )}

                      {/* Truthful Trending / Recently Published badge on Trending tab */}
                      {tab === 'trending' && photo.badgeLabel && (
                        <span
                          className={`pointer-events-none absolute left-2 top-2 rounded-full px-2 py-0.5 text-[10px] font-semibold backdrop-blur-sm ${
                            photo.hasTrendingSignals
                              ? 'bg-amber-500/85 text-black'
                              : 'bg-black/70 text-zinc-200'
                          }`}
                        >
                          {photo.badgeLabel}
                        </span>
                      )}

                      {/* Top-right Save & Copy quick actions */}
                      <div className="absolute right-2 top-2 flex items-center gap-1.5">
                        <button
                          type="button"
                          aria-label={isSaved ? `Remove ${photo.title} from saved` : `Save ${photo.title}`}
                          onClick={() => toggleSavePhoto(photo)}
                          className={`inline-flex h-7 w-7 items-center justify-center rounded-full backdrop-blur-sm transition ${
                            isSaved
                              ? 'bg-rose-500 text-white'
                              : 'bg-black/65 text-white/90 hover:bg-black/85'
                          }`}
                        >
                          <Heart className={`h-3.5 w-3.5 ${isSaved ? 'fill-current' : ''}`} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Copy image link for ${photo.title}`}
                          onClick={() => void copyPhotoUrl(photo)}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-black/65 text-white/90 backdrop-blur-sm transition hover:bg-black/85"
                        >
                          {copiedId === photo.id ? (
                            <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Footer with title, domain & always-visible Download button */}
                    <div className="flex flex-1 flex-col justify-between gap-2 p-2.5">
                      <button
                        type="button"
                        onClick={() => openLightbox(index)}
                        className="block w-full space-y-0.5 text-left"
                      >
                        <p className="truncate text-xs font-medium text-[var(--omni-text)]">{photo.title}</p>
                        <p className="truncate text-[11px] text-[var(--omni-text-muted)]">
                          {photo.domain}
                          {formatPublishedDate(photo.publishedAt) ? ` · ${formatPublishedDate(photo.publishedAt)}` : ''}
                        </p>
                      </button>

                      <button
                        type="button"
                        aria-label={`Download ${photo.title}`}
                        disabled={downloadingId === photo.id}
                        onClick={() => void downloadPhoto(photo)}
                        className="omni-btn-secondary inline-flex min-h-8 w-full items-center justify-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium disabled:opacity-50"
                      >
                        {downloadingId === photo.id ? (
                          <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        {downloadingId === photo.id ? 'Downloading…' : 'Download'}
                      </button>
                    </div>
                  </article>
                )
              })}
            </div>
          )}

          {/* Trending Pagination Bar (50 per page) */}
          {tab === 'trending' && displayedPhotos.length > 0 && (trendingTotalPages > 1 || trendingHasMore) && (
            <nav
              aria-label="Trending images pagination"
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-gradient-to-br from-[#0e101c]/90 via-[#090b12]/90 to-indigo-950/25 px-4 py-3 text-xs backdrop-blur-xl"
            >
              <p className="text-[var(--omni-text-muted)]">
                Page <span className="font-semibold text-[var(--omni-text)]">{trendingPage}</span> of{' '}
                <span className="font-semibold text-[var(--omni-text)]">{trendingTotalPages}</span> ·{' '}
                {trendingTotalAvailable.toLocaleString()} indexed images
              </p>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={trendingPage <= 1 || trendingLoading}
                  onClick={() => void fetchTrendingFeed(trendingSection, trendingPage - 1, { scrollToTop: true })}
                  className="inline-flex items-center gap-1 rounded-xl border border-white/[0.1] bg-black/40 px-3 py-1.5 font-medium text-[var(--omni-text)] transition hover:border-indigo-400/60 disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  Previous
                </button>
                {buildPaginationItems(trendingPage, trendingTotalPages).map((item, idx) =>
                  item === 'ellipsis' ? (
                    <span key={`t-el-${idx}`} className="px-2 py-1 text-[var(--omni-text-muted)] select-none" aria-hidden="true">
                      …
                    </span>
                  ) : (
                    <button
                      key={item}
                      type="button"
                      aria-label={`Trending page ${item}`}
                      aria-current={item === trendingPage ? 'page' : undefined}
                      disabled={trendingLoading}
                      onClick={() => void fetchTrendingFeed(trendingSection, item, { scrollToTop: true })}
                      className={`min-w-[34px] rounded-xl border px-2.5 py-1.5 font-mono text-xs font-semibold transition ${
                        item === trendingPage
                          ? 'border-indigo-400/70 bg-gradient-to-r from-indigo-500 via-violet-500 to-fuchsia-500 text-white'
                          : 'border-white/[0.08] bg-black/40 text-[var(--omni-text-muted)] hover:border-indigo-400/50 hover:text-white'
                      }`}
                    >
                      {item}
                    </button>
                  ),
                )}
                <button
                  type="button"
                  disabled={!trendingHasMore || trendingLoading}
                  onClick={() => void fetchTrendingFeed(trendingSection, trendingPage + 1, { scrollToTop: true })}
                  className="inline-flex items-center gap-1 rounded-xl border border-white/[0.1] bg-black/40 px-3 py-1.5 font-medium text-[var(--omni-text)] transition hover:border-indigo-400/60 disabled:opacity-40"
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </nav>
          )}

          {/* Numbered Pagination Bar (50 per page) */}
          {tab === 'results' && photos.length > 0 && (totalPages > 1 || hasMore) && (
            <nav
              aria-label="Image search pagination"
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-gradient-to-br from-[#0e101c]/90 via-[#090b12]/90 to-indigo-950/25 px-4 py-3 text-xs backdrop-blur-xl shadow-[0_12px_36px_-18px_rgba(0,0,0,0.8)]"
            >
              <p className="text-[var(--omni-text-muted)]">
                Showing{' '}
                <span className="font-semibold text-[var(--omni-text)]">
                  {((page - 1) * pageSize + 1).toLocaleString()}–
                  {((page - 1) * pageSize + (displayedPhotos.length || photos.length)).toLocaleString()}
                </span>{' '}
                of{' '}
                <span className="font-semibold text-[var(--omni-text)]">
                  {Math.max(totalAvailable, (page - 1) * pageSize + (displayedPhotos.length || photos.length)).toLocaleString()}
                </span>{' '}
                verified results
              </p>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={page <= 1 || loading}
                  onClick={() => goToPage(page - 1)}
                  className="inline-flex items-center gap-1 rounded-xl border border-white/[0.1] bg-black/40 px-3 py-1.5 font-medium text-[var(--omni-text)] transition hover:border-indigo-400/60 hover:bg-white/[0.06] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  Previous
                </button>

                {buildPaginationItems(page, hasMore ? Math.max(totalPages, page + 1) : totalPages).map((item, idx) =>
                  item === 'ellipsis' ? (
                    <span
                      key={`ellipsis-${idx}`}
                      className="px-2 py-1 text-[var(--omni-text-muted)] select-none"
                      aria-hidden="true"
                    >
                      …
                    </span>
                  ) : (
                    <button
                      key={item}
                      type="button"
                      aria-label={`Page ${item}`}
                      aria-current={item === page ? 'page' : undefined}
                      disabled={loading}
                      onClick={() => goToPage(item)}
                      className={`min-w-[34px] rounded-xl border px-2.5 py-1.5 font-mono text-xs font-semibold transition ${
                        item === page
                          ? 'border-indigo-400/70 bg-gradient-to-r from-indigo-500 via-violet-500 to-fuchsia-500 text-white shadow-[0_0_20px_-6px_rgba(99,102,241,0.7)]'
                          : 'border-white/[0.08] bg-black/40 text-[var(--omni-text-muted)] hover:border-indigo-400/50 hover:text-white'
                      }`}
                    >
                      {item}
                    </button>
                  ),
                )}

                {hasMore && (
                  <span
                    className="px-1.5 py-1 text-[11px] text-[var(--omni-text-muted)] select-none"
                    aria-label="More pages available"
                    title="More pages available"
                  >
                    …
                  </span>
                )}

                <button
                  type="button"
                  disabled={(page >= totalPages && !hasMore) || loading}
                  onClick={() => goToPage(page + 1)}
                  className="inline-flex items-center gap-1 rounded-xl border border-white/[0.1] bg-black/40 px-3 py-1.5 font-medium text-[var(--omni-text)] transition hover:border-indigo-400/60 hover:bg-white/[0.06] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </nav>
          )}
        </div>
      )}

      {/* Idle State */}
      {!loading && !activeQuery && tab === 'results' && (
        <div className="rounded-2xl border border-dashed border-[var(--omni-border)] bg-[var(--omni-surface-2)]/40 px-6 py-12 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--omni-accent-soft)] text-[var(--omni-accent)]">
            <ImageIcon className="h-5 w-5" aria-hidden="true" />
          </div>
          <p className="text-sm font-medium text-[var(--omni-text)]">Search crisp, recent HD photos</p>
          <p className="mt-1 text-xs text-[var(--omni-text-muted)]">
            Filter by freshness, resolution, or orientation · Switch between Grid &amp; Masonry · One-click HD downloads
          </p>
          {!hideSearchBox && (
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
              {QUICK_SUGGESTIONS.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => {
                    setInput(suggestion)
                    void fetchPage(suggestion, 1, { freshness, size, orientation, category, sort })
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--omni-border)] bg-[var(--omni-surface-2)] px-3.5 py-1.5 text-xs font-medium text-[var(--omni-text)] transition hover:border-[var(--omni-accent)] hover:text-[var(--omni-accent)]"
                >
                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                  {suggestion}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Fullscreen Lightbox */}
      <dialog
        ref={dialogRef}
        onClose={() => {
          setSelectedIndex(null)
          setZoom(1)
        }}
        aria-label={selectedPhoto?.title ?? 'Full-size image'}
        className="fixed inset-0 m-0 hidden h-dvh w-screen max-h-none max-w-none flex-col overflow-hidden rounded-none bg-black/95 p-4 text-white open:flex backdrop:bg-black/85"
      >
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-white">{selectedPhoto?.title}</p>
            {selectedPhoto && selectedIndex !== null && (
              <p className="text-xs text-white/60">
                {selectedIndex + 1} / {displayedPhotos.length}
                {selectedPhoto.width > 0 && selectedPhoto.height > 0
                  ? ` · ${selectedPhoto.width} × ${selectedPhoto.height}`
                  : ''}{' '}
                · {selectedPhoto.domain}
                {formatPublishedDate(selectedPhoto.publishedAt)
                  ? ` · Published ${formatPublishedDate(selectedPhoto.publishedAt)}`
                  : ''}
                {selectedPhoto.license ? ` · ${selectedPhoto.license}` : ''}
              </p>
            )}
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {selectedPhoto && (
              <>
                {/* Zoom Controls */}
                <div
                  className="inline-flex items-center gap-0.5 rounded-lg border border-white/15 bg-white/10 p-0.5 text-xs"
                  aria-label="Zoom controls"
                >
                  <button
                    type="button"
                    aria-label="Zoom out"
                    disabled={zoom <= MIN_ZOOM}
                    onClick={zoomOut}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-md text-white transition hover:bg-white/15 disabled:opacity-35"
                  >
                    <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <span className="min-w-[44px] text-center font-mono text-[11px] font-semibold text-white">
                    {Math.round(zoom * 100)}%
                  </span>
                  <button
                    type="button"
                    aria-label="Zoom in"
                    disabled={zoom >= MAX_ZOOM}
                    onClick={zoomIn}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-md text-white transition hover:bg-white/15 disabled:opacity-35"
                  >
                    <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label="Reset zoom"
                    disabled={zoom === 1}
                    onClick={resetZoom}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-white/85 transition hover:bg-white/15 hover:text-white disabled:opacity-35"
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    Reset
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => toggleSavePhoto(selectedPhoto)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                    savedIdSet.has(selectedPhoto.id)
                      ? 'border-rose-500 bg-rose-500 text-white'
                      : 'border-white/15 bg-white/10 text-white hover:bg-white/20'
                  }`}
                >
                  <Heart
                    className={`h-3.5 w-3.5 ${savedIdSet.has(selectedPhoto.id) ? 'fill-current' : ''}`}
                    aria-hidden="true"
                  />
                  {savedIdSet.has(selectedPhoto.id) ? 'Saved' : 'Save'}
                </button>

                <button
                  type="button"
                  onClick={() => void copyPhotoUrl(selectedPhoto)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-white/20"
                >
                  {copiedId === selectedPhoto.id ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {copiedId === selectedPhoto.id ? 'Copied' : 'Copy link'}
                </button>

                <button
                  type="button"
                  disabled={downloadingId === selectedPhoto.id}
                  onClick={() => void downloadPhoto(selectedPhoto)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--omni-accent)] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
                >
                  {downloadingId === selectedPhoto.id ? (
                    <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {downloadingId === selectedPhoto.id ? 'Downloading…' : 'Download HD'}
                </button>

                <a
                  href={selectedPhoto.fullUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-white/20"
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  Open original
                </a>
              </>
            )}

            <button
              type="button"
              aria-label="Close image"
              onClick={() => dialogRef.current?.close()}
              className="rounded-lg p-2 text-white/80 transition hover:bg-white/10 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {downloadError && (
          <p
            role="status"
            className="mt-2 rounded-lg border border-rose-500/30 bg-rose-500/15 px-3 py-1.5 text-xs text-rose-200"
          >
            {downloadError}
          </p>
        )}

        <div className="relative flex min-h-0 flex-1 items-center justify-center py-4">
          {selectedIndex !== null && selectedIndex > 0 && (
            <button
              type="button"
              aria-label="Previous image"
              onClick={() => {
                setZoom(1)
                setSelectedIndex((idx) => (idx !== null && idx > 0 ? idx - 1 : idx))
              }}
              className="absolute left-2 z-10 flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-black/60 text-white backdrop-blur-sm transition hover:bg-white/20"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
          )}

          <div className="flex h-full w-full items-center justify-center overflow-auto px-2 sm:px-14">
            {selectedPhoto && <HDPhoto key={selectedPhoto.id} photo={selectedPhoto} fullSize zoom={zoom} />}
          </div>

          {selectedIndex !== null && selectedIndex < displayedPhotos.length - 1 && (
            <button
              type="button"
              aria-label="Next image"
              onClick={() => {
                setZoom(1)
                setSelectedIndex((idx) => (idx !== null && idx < displayedPhotos.length - 1 ? idx + 1 : idx))
              }}
              className="absolute right-2 z-10 flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-black/60 text-white backdrop-blur-sm transition hover:bg-white/20"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          )}
        </div>
      </dialog>
    </section>
  )
}
