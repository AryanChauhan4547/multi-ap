'use client'

import { useState } from 'react'
import { FilmIcon, MagnifyingGlassIcon, PlayIcon, LockClosedIcon, ExclamationTriangleIcon } from '@heroicons/react/24/outline'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { AgeGateModal } from '@/components/media/AgeGateModal'
import { AgeGateBanner } from '@/components/media/AgeGateBanner'

interface VideoSearchResult {
  id: string
  title: string
  description: string
  thumbnailUrl: string
  videoUrl: string
  embedUrl?: string
  duration: number
  viewCount: number
  publishedAt: string
  channelTitle: string
  channelUrl: string
  contentRating: 'general' | 'mature' | 'adult'
  source: string
}

interface VideoSearchClientProps {
  viewer: { name: string | null; email: string | null; role: string; isOwner: boolean }
}

export function VideoSearchClient({ viewer }: VideoSearchClientProps) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<VideoSearchResult[]>([])
  const [loading, setLoading] = useState(false)
  const [showAgeModal, setShowAgeModal] = useState(false)
  const [currentIndex, setCurrentIndex] = useState(0)
  const [safeSearch, setSafeSearch] = useState<'strict' | 'moderate' | 'off'>(viewer.isOwner ? 'off' : 'moderate')
  const [source, setSource] = useState<'all' | 'youtube' | 'vimeo' | 'dailymotion'>('all')

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!query.trim()) return
    setLoading(true)
    try {
      const response = await fetch('/api/media/video-search', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ query: query.trim(), safeSearch, source }),
      })
      const data = await response.json()
      if (response.ok) {
        setResults(data.results || [])
        setCurrentIndex(0)
      } else if (response.status === 403 && data.error?.includes('Age verification')) {
        setShowAgeModal(true)
      }
    } catch (error) {
      console.error('Video search failed:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleAgeVerify = (purpose: 'research' | 'educational' | 'personal') => {
    setShowAgeModal(false)
    setSafeSearch('off')
    handleSearch(new Event('submit') as unknown as React.FormEvent<HTMLFormElement>)
  }

  const formatDuration = (seconds: number) => {
    if (!seconds) return 'Unknown'
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    return `${mins}:${secs.toString().padStart(2, '0')}`
  }

  const formatViews = (views: number) => {
    if (!views) return '0'
    if (views >= 1000000) return `${(views / 1000000).toFixed(1)}M`
    if (views >= 1000) return `${(views / 1000).toFixed(1)}K`
    return String(views)
  }

  return (
    <div className="flex h-full flex-col bg-background p-6">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-xl bg-primary/10 text-primary">
            <FilmIcon className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-xl font-semibold text-text-primary">Video Search</h2>
            <p className="text-sm text-text-secondary">Search videos from YouTube, Vimeo, Dailymotion and more</p>
          </div>
        </div>

        <form onSubmit={handleSearch} className="flex flex-col gap-4">
          <div className="flex gap-2">
            <div className="flex-1 relative">
              <MagnifyingGlassIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-text-tertiary" />
              <Input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search for videos..."
                className="w-full pl-10 pr-4 py-3 text-base bg-background border-border rounded-xl outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                disabled={loading}
              />
            </div>
            <Button type="submit" disabled={loading || !query.trim()} className="px-6 py-3">
              {loading ? 'Searching...' : 'Search'}
            </Button>
          </div>

          {/* Filters */}
          <div className="flex flex-wrap items-center gap-4 text-sm">
            <div className="flex items-center gap-2">
              <label className="text-text-secondary">Safe Search:</label>
              <select
                value={safeSearch}
                onChange={(e) => setSafeSearch(e.target.value as any)}
                disabled={loading || (!viewer.isOwner && !viewer.isOwner)}
                className="px-3 py-2 bg-background border-border rounded-lg outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:opacity-50"
              >
                <option value="strict">Strict</option>
                <option value="moderate">Moderate</option>
                {viewer.isOwner && <option value="off">Off (Owner)</option>}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <label className="text-text-secondary">Source:</label>
              <select
                value={source}
                onChange={(e) => setSource(e.target.value as any)}
                disabled={loading}
                className="px-3 py-2 bg-background border-border rounded-lg outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:opacity-50"
              >
                <option value="all">All</option>
                <option value="youtube">YouTube</option>
                <option value="vimeo">Vimeo</option>
                <option value="dailymotion">Dailymotion</option>
              </select>
            </div>
          </div>
        </form>

        {results.length > 0 && (
          <div className="space-y-4">
            <h3 className="text-lg font-semibold text-text-primary">Results ({results.length})</h3>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {results.map((video, index) => (
                <div key={`${video.source}:${video.id}`} className="group relative bg-card rounded-xl border border-border overflow-hidden hover:shadow-lg transition-shadow">
                  <div className="aspect-video relative bg-background">
                    <img
                      src={video.thumbnailUrl}
                      alt={video.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      loading="lazy"
                    />
                    {/* Content rating badge */}
                    {video.contentRating !== 'general' && (
                      <div className="absolute top-2 left-2">
                        <span className={`px-2 py-1 text-xs font-medium rounded ${
                          video.contentRating === 'adult'
                            ? 'bg-red-600 text-white'
                            : 'bg-amber-600 text-white'
                        }`}>
                          {video.contentRating === 'adult' ? '18+' : 'Mature'}
                        </span>
                      </div>
                    )}
                    {/* Age gate banner for mature/adult content */}
                    {video.contentRating !== 'general' && !viewer.isOwner && (
                      <div className="absolute bottom-2 left-2 right-2">
                        <AgeGateBanner rating={video.contentRating} onVerifyClick={() => setShowAgeModal(true)} />
                      </div>
                    )}
                  </div>
                  <div className="p-3">
                    <h4 className="font-medium text-text-primary line-clamp-2">{video.title}</h4>
                    <div className="mt-2 flex items-center justify-between text-xs text-text-tertiary">
                      <span>{video.channelTitle}</span>
                      <span>{formatDuration(video.duration)} • {formatViews(video.viewCount)} views</span>
                    </div>
                    <button
                      onClick={() => window.open(video.videoUrl, '_blank')}
                      className="mt-2 w-full btn-primary btn-sm flex items-center justify-center gap-2"
                    >
                      <PlayIcon className="h-4 w-4" />
                      Watch on {video.source.charAt(0).toUpperCase() + video.source.slice(1)}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {results.length === 0 && !loading && query && (
          <div className="text-center py-12 text-text-secondary">
            <MagnifyingGlassIcon className="mx-auto h-12 w-12 mb-4 opacity-50" />
            <p>No videos found for &ldquo;{query}&rdquo;</p>
          </div>
        )}

        {/* Age Gate Modal */}
        <AgeGateModal
          open={showAgeModal}
          onClose={() => setShowAgeModal(false)}
          onVerify={handleAgeVerify}
        />
      </div>
    </div>
  )
}