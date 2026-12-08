'use client'

import { useMemo, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { useMotion } from '@/providers/MotionProvider'
import { usePresenceState } from '@/lib/motion/presence'
import {
  BookOpen,
  Compass,
  ExternalLink,
  FileText,
  Film,
  Globe,
  GraduationCap,
  Image as ImageIcon,
  Loader2,
  Maximize2,
  Newspaper,
  Play,
  Search,
  Sparkles,
  X,
} from 'lucide-react'
import type { ResearchSource } from '@/lib/research-search'
import type { SourceCategory } from '@/lib/source-connectors'
import { FiltersPopover, SourcesPopover } from './ResearchPopovers'
import { InAppBrowserView } from './InAppBrowserView'
import {
  getDocumentExtension,
  getHostname,
  matchesOnlineCategory,
  type OnlineResultCategory,
  type ProviderDiagnostic,
  type SideImageItem,
} from './types'

interface OnlineSearchResultsViewProps {
  topic: string
  onTopicChange: (v: string) => void
  onSubmitSearch: (e: FormEvent<HTMLFormElement>) => void
  isSearching: boolean
  selectedCategories: SourceCategory[]
  onToggleCategory: (cat: SourceCategory) => void
  onSelectAllCategories: () => void
  fromYear: string
  toYear: string
  includeDomains: string
  excludeDomains: string
  searchLanguage: string
  searchCountry: string
  onFromYearChange: (v: string) => void
  onToYearChange: (v: string) => void
  onIncludeDomainsChange: (v: string) => void
  onExcludeDomainsChange: (v: string) => void
  onLanguageChange: (v: string) => void
  onCountryChange: (v: string) => void
  onResetFilters: () => void
  sources: ResearchSource[]
  sideImages: SideImageItem[]
  sideImagesLoading: boolean
  sideImagesHasMore: boolean
  sideImagesLoadingMore: boolean
  onLoadMoreImages: () => void
  brokenOnlineImages: Record<string, boolean>
  onBrokenOnlineImage: (key: string) => void
  onlineResultCategory: OnlineResultCategory
  onCategoryChange: (cat: OnlineResultCategory) => void
  onlineHasMore: boolean
  loadingMoreOnline: boolean
  onLoadMoreOnline: () => void
  providerDiagnostics: ProviderDiagnostic[]
  searchError: string | null
  mediaSearchError: string
  onOpenInBrowser: (url: string) => void
  onStartDeepResearch: (query: string) => void
}

function getYouTubeEmbedUrl(url: string): string | null {
  try {
    const parsed = new URL(url)
    if (parsed.hostname.includes('youtube.com')) {
      const v = parsed.searchParams.get('v')
      if (v && /^[a-zA-Z0-9_-]{6,20}$/.test(v)) return `https://www.youtube-nocookie.com/embed/${v}`
    }
    if (parsed.hostname === 'youtu.be') {
      const id = parsed.pathname.slice(1)
      if (id && /^[a-zA-Z0-9_-]{6,20}$/.test(id)) return `https://www.youtube-nocookie.com/embed/${id}`
    }
  } catch {
    return null
  }
  return null
}

export function OnlineSearchResultsView({
  topic,
  onTopicChange,
  onSubmitSearch,
  isSearching,
  selectedCategories,
  onToggleCategory,
  onSelectAllCategories,
  fromYear,
  toYear,
  includeDomains,
  excludeDomains,
  searchLanguage,
  searchCountry,
  onFromYearChange,
  onToYearChange,
  onIncludeDomainsChange,
  onExcludeDomainsChange,
  onLanguageChange,
  onCountryChange,
  onResetFilters,
  sources,
  sideImages,
  sideImagesLoading,
  sideImagesHasMore,
  sideImagesLoadingMore,
  onLoadMoreImages,
  brokenOnlineImages,
  onBrokenOnlineImage,
  onlineResultCategory,
  onCategoryChange,
  onlineHasMore,
  loadingMoreOnline,
  onLoadMoreOnline,
  providerDiagnostics,
  searchError,
  mediaSearchError,
  onOpenInBrowser,
  onStartDeepResearch,
}: OnlineSearchResultsViewProps) {
  const { effectiveQuality } = useMotion()
  const isStatic = effectiveQuality === 'static'

  const [imageAspectFilter, setImageAspectFilter] = useState<'all' | 'landscape' | 'portrait' | 'square'>('all')
  const [previewImage, setPreviewImage] = useState<SideImageItem | null>(null)
  const [lastPreviewImage, setLastPreviewImage] = useState<SideImageItem | null>(null)
  const [activeVideo, setActiveVideo] = useState<ResearchSource | null>(null)
  const [lastActiveVideo, setLastActiveVideo] = useState<ResearchSource | null>(null)
  const [webSubView, setWebSubView] = useState<'results' | 'live' | 'split'>('results')
  const [liveWebUrl, setLiveWebUrl] = useState<string | undefined>(undefined)

  const previewModalPresence = usePresenceState(Boolean(previewImage), 210)
  const videoPanelPresence = usePresenceState(Boolean(activeVideo), 200)
  const displayedPreviewImage = previewImage ?? lastPreviewImage
  const displayedActiveVideo = activeVideo ?? lastActiveVideo

  const openPreviewImage = (item: SideImageItem) => {
    setLastPreviewImage(item)
    setPreviewImage(item)
  }

  const openActiveVideo = (source: ResearchSource) => {
    setLastActiveVideo(source)
    setActiveVideo(source)
  }

  const counts: Record<OnlineResultCategory, number> = {
    all: sources.length + sideImages.length,
    web: sources.filter((s) => matchesOnlineCategory(s, 'web')).length,
    images: sideImages.length,
    videos: sources.filter((s) => matchesOnlineCategory(s, 'videos')).length,
    news: sources.filter((s) => matchesOnlineCategory(s, 'news')).length,
    academic: sources.filter((s) => matchesOnlineCategory(s, 'academic')).length,
    documents: sources.filter((s) => matchesOnlineCategory(s, 'documents')).length,
  }

  const filteredSources =
    onlineResultCategory === 'images'
      ? []
      : onlineResultCategory === 'all'
        ? sources
        : sources.filter((s) => matchesOnlineCategory(s, onlineResultCategory))

  const filteredImages = useMemo(() => {
    if (imageAspectFilter === 'all') return sideImages
    return sideImages.filter((img) => {
      if (!img.width || !img.height) return true
      const ratio = img.width / img.height
      if (imageAspectFilter === 'landscape') return ratio > 1.15
      if (imageAspectFilter === 'portrait') return ratio < 0.85
      return ratio >= 0.85 && ratio <= 1.15
    })
  }, [sideImages, imageAspectFilter])

  const tabs: Array<{ id: OnlineResultCategory; label: string; icon: typeof Globe }> = [
    { id: 'all', label: 'All', icon: Search },
    { id: 'web', label: 'Web', icon: Globe },
    { id: 'images', label: 'Images', icon: ImageIcon },
    { id: 'videos', label: 'Videos', icon: Film },
    { id: 'news', label: 'News', icon: Newspaper },
    { id: 'academic', label: 'Academic', icon: GraduationCap },
    { id: 'documents', label: 'Documents', icon: FileText },
  ]

  const hasUnavailableProviders = providerDiagnostics.some(
    (p) => p.status === 'error' || p.status === 'awaiting_credentials',
  )

  const submitSearchWithSharedQuery = (event: FormEvent<HTMLFormElement>) => {
    // Keep the browser search seeded with the same submitted query as All/Web.
    setLiveWebUrl(topic.trim())
    setWebSubView('results')
    onSubmitSearch(event)
  }

  const openSourceInLiveWeb = (url: string) => {
    setLiveWebUrl(url)
    setWebSubView('live')
  }

  return (
    <div className="flex flex-1 flex-col">
      {/* Sticky Compact Search Bar + Category Tabs */}
      <div className="border-b border-[var(--ds-line)] bg-[var(--ds-bg)]/95 backdrop-blur-sm md:sticky md:top-14 md:z-10">
        <div className="mx-auto max-w-[1180px] px-4 pt-3 sm:px-6">
          <form onSubmit={submitSearchWithSharedQuery} className="flex flex-wrap items-center gap-2">
            <div className="flex min-w-[220px] flex-1 items-center gap-2 rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] px-3 py-1.5 focus-within:border-[var(--ds-accent)]">
              <Search className="h-4 w-4 shrink-0 text-[var(--ds-ink-3)]" aria-hidden="true" />
              <input
                id="topic"
                type="text"
                value={topic}
                onChange={(e) => onTopicChange(e.target.value)}
                placeholder="Search web, academic, news, images, videos, documents…"
                aria-label="Search query"
                className="min-w-0 flex-1 bg-transparent text-sm text-[var(--ds-ink)] placeholder:text-[var(--ds-ink-3)] focus:outline-none"
              />
              {isSearching && (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--ds-accent)]" aria-hidden="true" />
              )}
            </div>

            <SourcesPopover
              selectedCategories={selectedCategories}
              onToggleCategory={onToggleCategory}
              onSelectAll={onSelectAllCategories}
            />

            <FiltersPopover
              fromYear={fromYear}
              toYear={toYear}
              includeDomains={includeDomains}
              excludeDomains={excludeDomains}
              searchLanguage={searchLanguage}
              searchCountry={searchCountry}
              onFromYearChange={onFromYearChange}
              onToYearChange={onToYearChange}
              onIncludeDomainsChange={onIncludeDomainsChange}
              onExcludeDomainsChange={onExcludeDomainsChange}
              onLanguageChange={onLanguageChange}
              onCountryChange={onCountryChange}
              onReset={onResetFilters}
            />

            <button
              type="submit"
              disabled={!topic.trim() || isSearching}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--ds-accent)] px-4 text-xs font-semibold text-white transition-colors hover:bg-[var(--ds-accent-hover)] disabled:opacity-45"
            >
              <span>Search</span>
            </button>

            <button
              type="button"
              data-motion-id="MOTION-000448"
              data-motion-tier="S"
              onClick={() => onStartDeepResearch(topic)}
              disabled={!topic.trim()}
              title="Synthesize a Deep Research report on this query"
              className="hidden h-9 items-center gap-1.5 rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] px-3 text-xs font-medium text-[var(--ds-ink-2)] hover:border-[var(--ds-research)]/40 hover:text-[var(--ds-ink)] lg:inline-flex"
            >
              <Sparkles className="h-3.5 w-3.5 text-[var(--ds-research)]" aria-hidden="true" />
              <span>Deep Research</span>
            </button>
          </form>

          {/* Category Tabs */}
          <nav
            aria-label="Online search result categories"
            data-motion-id="MOTION-000159"
            className="mt-2.5 flex items-center gap-1 overflow-x-auto"
          >
            {tabs.map((tab) => {
              const Icon = tab.icon
              const active = onlineResultCategory === tab.id
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onCategoryChange(tab.id)}
                  className={`relative inline-flex shrink-0 items-center gap-1.5 px-3 py-2 text-xs font-medium transition-all duration-200 ease-[cubic-bezier(0.34,1.56,0.64,1)] active:scale-[0.96] motion-reduce:transform-none ${
                    active
                      ? 'text-[var(--ds-accent)]'
                      : 'text-[var(--ds-ink-2)] hover:text-[var(--ds-ink)]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{tab.label}</span>
                  <span className="font-mono text-[11px] tabular-nums text-[var(--ds-ink-3)]">
                    {counts[tab.id]}
                  </span>
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-x-2 bottom-0 h-[2px] origin-center rounded-full bg-[var(--ds-accent)] transition-transform duration-200 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${
                      active ? 'scale-x-100 opacity-100' : 'scale-x-0 opacity-0'
                    }`}
                  />
                </button>
              )
            })}
          </nav>
        </div>
      </div>

      {/* Results Body */}
      <div className="mx-auto w-full max-w-[1180px] flex-1 px-4 py-6 sm:px-6">
        {searchError && (
          <div role="alert" className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-500">
            {searchError}
          </div>
        )}

        {/* IMAGES VIEW */}
        {onlineResultCategory === 'images' && (
          <section aria-label="Image search results" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1.5">
                {(['all', 'landscape', 'square', 'portrait'] as const).map((aspect) => (
                  <button
                    key={aspect}
                    type="button"
                    onClick={() => setImageAspectFilter(aspect)}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-medium capitalize transition-all duration-150 ease-[cubic-bezier(0.34,1.56,0.64,1)] active:scale-[0.95] motion-reduce:transform-none ${
                      imageAspectFilter === aspect
                        ? 'border-[var(--ds-accent)] bg-[var(--ds-accent-soft)] text-[var(--ds-accent)] shadow-sm'
                        : 'border-[var(--ds-line)] bg-[var(--ds-panel)] text-[var(--ds-ink-2)] hover:text-[var(--ds-ink)]'
                    }`}
                  >
                    {aspect}
                  </button>
                ))}
              </div>
              <Link
                href="/workspace/image"
                className="text-xs font-medium text-[var(--ds-accent)] hover:underline"
              >
                Open Image Studio →
              </Link>
            </div>

            {sideImagesLoading && filteredImages.length === 0 ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {Array.from({ length: 8 }, (_, i) => (
                  <div key={i} className="aspect-[4/3] animate-pulse rounded-xl bg-[var(--ds-panel)]" />
                ))}
              </div>
            ) : filteredImages.length > 0 ? (
              <>
                <div data-motion-id="MOTION-000158" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                  {filteredImages.map((item, idx) => {
                    const key = item.id || item.url
                    return (
                      <div
                        key={key}
                        data-motion-id="MOTION-000161"
                        style={!isStatic ? { animationDelay: `${Math.min(idx, 10) * 32}ms` } : undefined}
                        className={`group overflow-hidden rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:border-[var(--ds-line-strong)] hover:shadow-[0_10px_24px_-14px_rgba(0,0,0,0.45)] motion-reduce:transform-none ${
                          !isStatic ? 'omni-card-stagger' : ''
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => openPreviewImage(item)}
                          className="relative block w-full text-left"
                        >
                          {brokenOnlineImages[key] ? (
                            <div className="flex aspect-[4/3] items-center justify-center bg-[var(--ds-panel-elevated)] text-[var(--ds-ink-3)]">
                              <ImageIcon className="h-6 w-6" aria-label="Image preview unavailable" />
                            </div>
                          ) : (
                            <div className="aspect-[4/3] overflow-hidden bg-[var(--ds-panel-elevated)]">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={item.thumbUrl || item.url}
                                alt={item.title || topic}
                                loading="lazy"
                                onError={() => onBrokenOnlineImage(key)}
                                className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                              />
                            </div>
                          )}
                          <span className="absolute right-2 top-2 rounded-md bg-black/70 p-1 text-white opacity-0 transition-opacity group-hover:opacity-100">
                            <Maximize2 className="h-3 w-3" />
                          </span>
                        </button>
                        <div className="p-2.5">
                          <p className="truncate text-xs font-medium text-[var(--ds-ink)]">
                            {item.title}
                          </p>
                          <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-[var(--ds-ink-3)]">
                            <span className="truncate">{item.domain || item.source}</span>
                            {item.width > 0 && item.height > 0 && (
                              <span className="shrink-0 font-mono text-[10px]">
                                {item.width}×{item.height}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
                {sideImagesHasMore && (
                  <button
                    type="button"
                    disabled={sideImagesLoadingMore}
                    onClick={onLoadMoreImages}
                    className="inline-flex h-9 w-full items-center justify-center rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] text-xs font-medium text-[var(--ds-ink-2)] hover:border-[var(--ds-line-strong)] hover:text-[var(--ds-ink)] disabled:opacity-50"
                  >
                    {sideImagesLoadingMore ? 'Loading more images…' : 'Load more images'}
                  </button>
                )}
              </>
            ) : (
              <EmptySearchState
                category="Images"
                isSearching={isSearching}
                hasUnavailableProviders={false}
              />
            )}
          </section>
        )}

        {/* VIDEOS VIEW */}
        {onlineResultCategory === 'videos' && (
          <section aria-label="Video search results" className="space-y-4">
            <p className="text-xs text-[var(--ds-ink-3)]">
              General-purpose video discovery (YouTube &amp; Wikimedia Commons). Protected 18+ video search remains separate in Media Studio.
            </p>

            {videoPanelPresence.rendered && displayedActiveVideo && (
              <div
                data-motion-id="MOTION-000160"
                className={`overflow-hidden rounded-2xl border border-[var(--ds-line-strong)] bg-[var(--ds-panel)] p-4 transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  videoPanelPresence.phase === 'entered'
                    ? 'translate-y-0 scale-100 opacity-100'
                    : 'pointer-events-none -translate-y-1.5 scale-[0.98] opacity-0'
                }`}
              >
                <div className="mb-3 flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-[var(--ds-ink)]">{displayedActiveVideo.title}</h3>
                    <p className="text-xs text-[var(--ds-ink-3)]">
                      {displayedActiveVideo.origin}
                      {displayedActiveVideo.publishedAt ? ` · ${displayedActiveVideo.publishedAt.slice(0, 10)}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenInBrowser(displayedActiveVideo.url)}
                      className="inline-flex h-7 items-center gap-1 rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-elevated)] px-2.5 text-xs font-medium text-[var(--ds-ink)] hover:border-[var(--ds-accent)]"
                    >
                      <Compass className="h-3.5 w-3.5 text-[var(--ds-accent)]" />
                      <span>Open in In-App Browser</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveVideo(null)}
                      aria-label="Close video preview"
                      className="rounded-lg p-1 text-[var(--ds-ink-3)] hover:text-[var(--ds-ink)]"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                {getYouTubeEmbedUrl(displayedActiveVideo.url) ? (
                  <div className="aspect-video overflow-hidden rounded-xl bg-black">
                    <iframe
                      src={getYouTubeEmbedUrl(displayedActiveVideo.url)!}
                      title={displayedActiveVideo.title}
                      allow="encrypted-media; picture-in-picture"
                      allowFullScreen
                      className="h-full w-full border-0"
                    />
                  </div>
                ) : (
                  <div className="rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel-elevated)] p-6 text-center text-xs text-[var(--ds-ink-2)]">
                    Direct embed is unavailable for this video host. Use &ldquo;Open in In-App Browser&rdquo; to watch inside OmniAI Studio.
                  </div>
                )}
              </div>
            )}

            {filteredSources.length > 0 ? (
              <div data-motion-id="MOTION-000158" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {filteredSources.map((source, idx) => (
                  <article
                    key={source.id}
                    data-motion-id="MOTION-000161"
                    style={!isStatic ? { animationDelay: `${Math.min(idx, 10) * 35}ms` } : undefined}
                    className={`group flex flex-col justify-between rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-4 transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:border-[var(--ds-line-strong)] hover:shadow-[0_10px_24px_-14px_rgba(0,0,0,0.45)] motion-reduce:transform-none ${
                      !isStatic ? 'omni-card-stagger' : ''
                    }`}
                  >
                    <div>
                      <div className="mb-2.5 flex items-center justify-between text-[11px] text-[var(--ds-ink-3)]">
                        <span className="inline-flex items-center gap-1 font-medium text-[var(--ds-ink-2)]">
                          <Film className="h-3.5 w-3.5 text-[var(--ds-accent)]" aria-hidden="true" />
                          {source.origin}
                        </span>
                        {source.publishedAt && <span>{source.publishedAt.slice(0, 10)}</span>}
                      </div>
                      <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-[var(--ds-ink)]">
                        {source.title}
                      </h3>
                      {source.text && (
                        <p className="mt-2 line-clamp-2 text-xs leading-5 text-[var(--ds-ink-2)]">
                          {source.text}
                        </p>
                      )}
                    </div>
                    <div className="mt-3 flex items-center gap-3 border-t border-[var(--ds-line)] pt-2.5">
                      <button
                        type="button"
                        onClick={() => openActiveVideo(source)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[var(--ds-accent)] hover:underline"
                      >
                        <Play className="h-3 w-3" />
                        <span>Preview</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenInBrowser(source.url)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[var(--ds-ink-2)] hover:text-[var(--ds-ink)]"
                      >
                        <Compass className="h-3 w-3" />
                        <span>Open in Browser</span>
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <EmptySearchState
                category="Videos"
                isSearching={isSearching}
                hasUnavailableProviders={hasUnavailableProviders}
              />
            )}
          </section>
        )}

        {/* ACADEMIC VIEW */}
        {onlineResultCategory === 'academic' && (
          <section aria-label="Academic search results" data-motion-id="MOTION-000158" className="max-w-[780px] space-y-3">
            {filteredSources.length > 0 ? (
              filteredSources.map((source, idx) => (
                <article
                  key={source.id}
                  data-motion-id="MOTION-000161"
                  style={!isStatic ? { animationDelay: `${Math.min(idx, 10) * 35}ms` } : undefined}
                  className={`rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-4 transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:border-[var(--ds-line-strong)] hover:shadow-[0_10px_24px_-14px_rgba(0,0,0,0.45)] motion-reduce:transform-none ${
                    !isStatic ? 'omni-card-stagger' : ''
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--ds-ink-3)]">
                    <span className="inline-flex items-center gap-1 font-medium text-[var(--ds-research)]">
                      <BookOpen className="h-3 w-3" aria-hidden="true" />
                      {source.origin}
                    </span>
                    {source.publishedAt && <span>· {source.publishedAt.slice(0, 10)}</span>}
                    {source.doi && (
                      <span className="rounded bg-[var(--ds-panel-elevated)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--ds-ink-2)]">
                        DOI: {source.doi}
                      </span>
                    )}
                  </div>
                  <h3 className="mt-1.5 text-base font-semibold leading-snug text-[var(--ds-ink)]">
                    <a
                      href={source.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:text-[var(--ds-accent)]"
                    >
                      {source.title}
                    </a>
                  </h3>
                  {source.authors && source.authors.length > 0 && (
                    <p className="mt-1 text-xs text-[var(--ds-ink-2)]">
                      {source.authors.slice(0, 5).join(', ')}
                      {source.authors.length > 5 ? ' et al.' : ''}
                    </p>
                  )}
                  <p className="mt-2 line-clamp-3 text-sm leading-6 text-[var(--ds-ink-2)]">
                    {source.text}
                  </p>
                  <div className="mt-2.5 flex items-center gap-3 text-xs">
                    <button
                      type="button"
                      onClick={() => onOpenInBrowser(source.url)}
                      className="inline-flex items-center gap-1 font-medium text-[var(--ds-accent)] hover:underline"
                    >
                      <Compass className="h-3 w-3" />
                      <span>Read in In-App Browser</span>
                    </button>
                  </div>
                </article>
              ))
            ) : (
              <EmptySearchState
                category="Academic"
                isSearching={isSearching}
                hasUnavailableProviders={hasUnavailableProviders}
              />
            )}
          </section>
        )}

        {/* NEWS VIEW */}
        {onlineResultCategory === 'news' && (
          <section aria-label="News search results" data-motion-id="MOTION-000158" className="max-w-[780px] divide-y divide-[var(--ds-line)]">
            {filteredSources.length > 0 ? (
              filteredSources.map((source, idx) => (
                <article
                  key={source.id}
                  style={!isStatic ? { animationDelay: `${Math.min(idx, 10) * 35}ms` } : undefined}
                  className={`py-4 first:pt-0 ${!isStatic ? 'omni-card-stagger' : ''}`}
                >
                  <div className="flex items-center gap-2 text-xs text-[var(--ds-ink-3)]">
                    <span className="font-medium text-[var(--ds-ink-2)]">{source.origin}</span>
                    {source.publishedAt && <span>· {source.publishedAt.slice(0, 10)}</span>}
                  </div>
                  <h3 className="mt-1 text-base font-semibold leading-snug text-[var(--ds-ink)]">
                    <a
                      href={source.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:text-[var(--ds-accent)]"
                    >
                      {source.title}
                    </a>
                  </h3>
                  <p className="mt-1.5 line-clamp-2 text-sm leading-6 text-[var(--ds-ink-2)]">
                    {source.text}
                  </p>
                </article>
              ))
            ) : (
              <EmptySearchState
                category="News"
                isSearching={isSearching}
                hasUnavailableProviders={hasUnavailableProviders}
              />
            )}
          </section>
        )}

        {/* DOCUMENTS VIEW */}
        {onlineResultCategory === 'documents' && (
          <section aria-label="Document search results" data-motion-id="MOTION-000158" className="max-w-[780px] space-y-2.5">
            {filteredSources.length > 0 ? (
              filteredSources.map((source, idx) => (
                <article
                  key={source.id}
                  data-motion-id="MOTION-000161"
                  style={!isStatic ? { animationDelay: `${Math.min(idx, 10) * 35}ms` } : undefined}
                  className={`flex items-start gap-3 rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-4 transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:border-[var(--ds-line-strong)] hover:shadow-[0_10px_24px_-14px_rgba(0,0,0,0.45)] motion-reduce:transform-none ${
                    !isStatic ? 'omni-card-stagger' : ''
                  }`}
                >
                  <span className="mt-0.5 shrink-0 rounded-md border border-[var(--ds-line)] bg-[var(--ds-panel-elevated)] px-2 py-1 font-mono text-[10px] font-semibold text-[var(--ds-accent)]">
                    {getDocumentExtension(source.url)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <a
                      href={source.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sm font-semibold text-[var(--ds-ink)] hover:text-[var(--ds-accent)]"
                    >
                      {source.title}
                    </a>
                    <p className="mt-0.5 text-xs text-[var(--ds-ink-3)]">
                      {source.origin} · {getHostname(source.url)}
                      {source.publishedAt ? ` · ${source.publishedAt.slice(0, 10)}` : ''}
                    </p>
                    <p className="mt-1.5 line-clamp-2 text-xs leading-5 text-[var(--ds-ink-2)]">
                      {source.text}
                    </p>
                  </div>
                </article>
              ))
            ) : (
              <EmptySearchState
                category="Documents"
                isSearching={isSearching}
                hasUnavailableProviders={hasUnavailableProviders}
              />
            )}
          </section>
        )}

        {/* ALL / WEB VIEW */}
        {(onlineResultCategory === 'all' || onlineResultCategory === 'web') && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                role="group"
                aria-label="Web view mode"
                className="inline-flex items-center rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-0.5"
              >
                {(
                  [
                    ['results', 'Search Results'],
                    ['live', 'Live Web'],
                    ['split', 'Split View'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={webSubView === id}
                    onClick={() => {
                      if (id !== 'results' && !liveWebUrl) setLiveWebUrl(topic.trim())
                      setWebSubView(id)
                    }}
                    className={`rounded-lg px-3 py-1 text-xs font-medium transition-colors ${
                      webSubView === id
                        ? 'bg-[var(--ds-panel-elevated)] text-[var(--ds-ink)]'
                        : 'text-[var(--ds-ink-2)] hover:text-[var(--ds-ink)]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {liveWebUrl && webSubView !== 'results' && (
                <span className="max-w-[360px] truncate font-mono text-[11px] text-[var(--ds-ink-3)]">
                  {liveWebUrl}
                </span>
              )}
            </div>

            {webSubView === 'live' ? (
              <InAppBrowserView
                embedded
                initialUrl={liveWebUrl}
                onStartDeepResearch={(title) => onStartDeepResearch(title)}
                onFindRelatedImages={(q) => {
                  onTopicChange(q)
                  onCategoryChange('images')
                }}
              />
            ) : (
              <div
                className={
                  webSubView === 'split'
                    ? 'grid items-start gap-6 xl:grid-cols-[minmax(0,440px)_minmax(0,1fr)]'
                    : onlineResultCategory === 'all' && webSubView === 'results' && (sideImages.length > 0 || sideImagesLoading)
                      ? 'grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_320px]'
                      : 'max-w-[780px]'
                }
              >
                <div className="min-w-0 space-y-5">
                  {filteredSources.length > 0 ? (
                    <ol data-motion-id="MOTION-000158" className="divide-y divide-[var(--ds-line)]">
                      {filteredSources.map((source, idx) => (
                        <li
                          key={source.id}
                          data-motion-id="MOTION-000161"
                          style={!isStatic ? { animationDelay: `${Math.min(idx, 10) * 35}ms` } : undefined}
                          className={`group rounded-xl px-2 py-4 transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] first:pt-2 hover:-translate-y-0.5 hover:bg-[var(--ds-panel)]/70 hover:shadow-[0_8px_20px_-14px_rgba(0,0,0,0.35)] motion-reduce:transform-none ${
                            !isStatic ? 'omni-card-stagger' : ''
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-xs text-[var(--ds-ink-3)]">
                            <div className="flex min-w-0 items-center gap-2">
                              <span className="font-mono text-[11px] font-medium text-[var(--ds-accent)]">
                                [{source.id}]
                              </span>
                              <span className="truncate font-medium text-[var(--ds-ink-2)]">
                                {getHostname(source.url)}
                              </span>
                              <span>·</span>
                              <span>{source.origin}</span>
                              {source.publishedAt && <span>· {source.publishedAt.slice(0, 10)}</span>}
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                openSourceInLiveWeb(source.url)
                              }}
                              className="inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-[var(--ds-ink-3)] transition-colors hover:bg-[var(--ds-hover)] hover:text-[var(--ds-accent)]"
                            >
                              <Compass className="h-3 w-3" />
                              <span>Open in Live Web</span>
                            </button>
                          </div>
                          <h3 className="mt-1 text-base font-semibold leading-snug text-[var(--ds-ink)]">
                            <button
                              type="button"
                              onClick={() => {
                                openSourceInLiveWeb(source.url)
                              }}
                              className="text-left hover:text-[var(--ds-accent)]"
                            >
                              {source.title}
                            </button>
                          </h3>
                          <p className="mt-1.5 line-clamp-3 text-sm leading-6 text-[var(--ds-ink-2)]">
                            {source.text}
                          </p>
                          {source.doi && (
                            <p className="mt-1 font-mono text-[11px] text-[var(--ds-ink-3)]">
                              DOI: {source.doi}
                            </p>
                          )}
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <EmptySearchState
                      category={onlineResultCategory === 'all' ? 'All' : 'Web'}
                      isSearching={isSearching}
                      hasUnavailableProviders={hasUnavailableProviders}
                    />
                  )}

                  {(onlineHasMore || loadingMoreOnline) && (
                    <button
                      type="button"
                      disabled={loadingMoreOnline}
                      onClick={onLoadMoreOnline}
                      className="inline-flex h-9 w-full items-center justify-center rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] text-xs font-medium text-[var(--ds-ink-2)] hover:border-[var(--ds-line-strong)] hover:text-[var(--ds-ink)] disabled:opacity-50"
                    >
                      {loadingMoreOnline ? 'Loading more results…' : 'Load more results'}
                    </button>
                  )}

                  {mediaSearchError && (
                    <p role="status" className="text-xs text-rose-500">
                      {mediaSearchError}
                    </p>
                  )}
                </div>

                {webSubView === 'split' && (
                  <InAppBrowserView
                    embedded
                    initialUrl={liveWebUrl}
                    onStartDeepResearch={(title) => onStartDeepResearch(title)}
                    onFindRelatedImages={(q) => {
                      onTopicChange(q)
                      onCategoryChange('images')
                    }}
                  />
                )}

                {/* Right Image Strip in 'All' View */}
                {onlineResultCategory === 'all' && webSubView === 'results' && (sideImages.length > 0 || sideImagesLoading) && (
                  <aside className="space-y-3 rounded-2xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--ds-ink-3)]">
                        Images ({sideImages.length})
                      </h3>
                      <button
                        type="button"
                        onClick={() => onCategoryChange('images')}
                        className="text-xs font-medium text-[var(--ds-accent)] hover:underline"
                      >
                        View all
                      </button>
                    </div>
                    {sideImagesLoading && sideImages.length === 0 ? (
                      <div className="grid grid-cols-2 gap-2">
                        {Array.from({ length: 4 }, (_, i) => (
                          <div key={i} className="aspect-square animate-pulse rounded-lg bg-[var(--ds-panel-elevated)]" />
                        ))}
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-2">
                        {sideImages.slice(0, 6).map((img) => {
                          const key = img.id || img.url
                          return (
                            <button
                              key={key}
                              type="button"
                              onClick={() => openPreviewImage(img)}
                              className="group relative aspect-square overflow-hidden rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-elevated)]"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={img.thumbUrl || img.url}
                                alt={img.title || topic}
                                loading="lazy"
                                onError={() => onBrokenOnlineImage(key)}
                                className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                              />
                            </button>
                          )
                        })}
                      </div>
                    )}
                  </aside>
                )}
              </div>
            )}
          </div>
        )}

        {/* Concise Provider Readiness Note */}
        {hasUnavailableProviders && (
          <div className="mt-8 border-t border-[var(--ds-line)] pt-4">
            <p className="text-[11px] font-medium text-[var(--ds-ink-3)]">
              Provider diagnostics:{' '}
              {providerDiagnostics
                .filter((p) => p.status === 'error' || p.status === 'awaiting_credentials')
                .map((p) => `${p.name} (${p.status === 'awaiting_credentials' ? 'credentials needed' : 'unavailable'})`)
                .join(' · ')}
            </p>
          </div>
        )}
      </div>

      {/* Image Preview Lightbox Modal */}
      {previewModalPresence.rendered && displayedPreviewImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Image preview"
          data-motion-id="MOTION-000160"
          className={`fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm transition-opacity duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            previewModalPresence.phase === 'entered' ? 'opacity-100' : 'pointer-events-none opacity-0'
          }`}
          onClick={() => setPreviewImage(null)}
        >
          <div
            className={`w-full max-w-2xl overflow-hidden rounded-2xl border border-[var(--ds-line-strong)] bg-[var(--ds-panel)] shadow-2xl transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              previewModalPresence.phase === 'entered'
                ? 'translate-y-0 scale-100 opacity-100'
                : 'translate-y-2 scale-[0.96] opacity-0'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--ds-line)] px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[var(--ds-ink)]">{displayedPreviewImage.title}</p>
                <p className="text-xs text-[var(--ds-ink-3)]">
                  {displayedPreviewImage.domain || displayedPreviewImage.source}
                  {displayedPreviewImage.width > 0 ? ` · ${displayedPreviewImage.width}×${displayedPreviewImage.height}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewImage(null)}
                aria-label="Close image preview"
                className="rounded-lg p-1.5 text-[var(--ds-ink-3)] hover:bg-[var(--ds-hover)] hover:text-[var(--ds-ink)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex max-h-[60vh] items-center justify-center bg-black/40 p-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={displayedPreviewImage.fullUrl || displayedPreviewImage.url}
                alt={displayedPreviewImage.title}
                className="max-h-[54vh] max-w-full rounded-lg object-contain"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--ds-line)] px-4 py-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const q = displayedPreviewImage.title.slice(0, 80)
                    setPreviewImage(null)
                    onTopicChange(q)
                  }}
                  className="rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--ds-ink)] hover:border-[var(--ds-accent)]"
                >
                  Explore related
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const url = displayedPreviewImage.fullUrl || displayedPreviewImage.url
                    setPreviewImage(null)
                    onOpenInBrowser(url)
                  }}
                  className="rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--ds-ink)] hover:border-[var(--ds-accent)]"
                >
                  Open in Browser
                </button>
              </div>
              <a
                href={displayedPreviewImage.fullUrl || displayedPreviewImage.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-[var(--ds-accent)] hover:underline"
              >
                <span>Original source</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function EmptySearchState({
  category,
  isSearching,
  hasUnavailableProviders,
}: {
  category: string
  isSearching: boolean
  hasUnavailableProviders: boolean
}) {
  if (isSearching) {
    return (
      <div className="py-12 text-center text-sm text-[var(--ds-ink-2)]">
        Searching {category.toLowerCase()} indexes…
      </div>
    )
  }
  return (
    <div className="rounded-2xl border border-[var(--ds-line)] bg-[var(--ds-panel)] px-6 py-10 text-center">
      <Globe className="mx-auto h-6 w-6 text-[var(--ds-ink-3)]" aria-hidden="true" />
      <h3 className="mt-3 text-sm font-semibold text-[var(--ds-ink)]">
        No {category.toLowerCase()} results found
      </h3>
      <p className="mx-auto mt-1 max-w-md text-xs leading-5 text-[var(--ds-ink-2)]">
        {hasUnavailableProviders
          ? 'One or more configured providers for this category returned no results or require credentials.'
          : 'Try broadening your query or adjusting source and year filters.'}
      </p>
    </div>
  )
}
