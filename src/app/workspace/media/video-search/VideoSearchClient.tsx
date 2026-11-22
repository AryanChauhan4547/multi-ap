'use client'

import { useState } from 'react'
import { FilmIcon, MagnifyingGlassIcon, ChevronLeftIcon, ChevronRightIcon, XMarkIcon } from '@heroicons/react/24/outline'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { MediaProviderSelector } from '@/components/media/MediaProviderSelector'

interface VideoSearchClientProps {
  initialModels: Array<{ id: string; displayName: string; providerModelId: string; capabilities: unknown; provider: { key: string; name: string; costCurrency: string } }>
  canVideo: boolean
  viewer: { name: string | null; email: string | null; role: string; isOwner: boolean }
}

export function VideoSearchClient({ initialModels, canVideo, viewer }: VideoSearchClientProps) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Array<{ id: string; title: string; thumbnail: string; url: string }>>([])
  const [loading, setLoading] = useState(false)
  const [currentIndex, setCurrentIndex] = useState(0)

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!query.trim()) return
    setLoading(true)
    try {
      const response = await fetch('/api/media/video-search', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ query: query.trim(), safeSearch: viewer.isOwner ? 'off' : 'moderate' }),
      })
      const data = await response.json()
      if (response.ok) {
        setResults(data.results || [])
        setCurrentIndex(0)
      }
    } catch (error) {
      console.error('Video search failed:', error)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex h-full flex-col bg-background p-6">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-xl bg-primary/10 text-primary">
            <FilmIcon className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-xl font-semibold text-text-primary">Video Search</h2>
            <p className="text-sm text-text-secondary">Search videos from YouTube, Vimeo, Dailymotion and more</p>
          </div>
        </div>

        <form onSubmit={handleSearch} className="flex gap-2">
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
        </form>

        {results.length > 0 && (
          <div className="space-y-4">
            <h3 className="text-lg font-semibold text-text-primary">Results ({results.length})</h3>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {results.map((video, index) => (
                <div key={video.id} className="group relative bg-card rounded-xl border border-border overflow-hidden hover:shadow-lg transition-shadow">
                  <div className="aspect-video relative bg-background">
                    <img
                      src={video.thumbnail}
                      alt={video.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      loading="lazy"
                    />
                    <div className="absolute bottom-2 right-2 bg-black/70 text-white text-xs px-2 py-1 rounded">
                      {index + 1}
                    </div>
                  </div>
                  <div className="p-3">
                    <h4 className="font-medium text-text-primary line-clamp-2">{video.title}</h4>
                    <button
                      onClick={() => setCurrentIndex(index)}
                      className="mt-2 w-full btn-outline btn-sm"
                    >
                      Play Video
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
            <p>No videos found for "{query}"</p>
          </div>
        )}
      </div>
    </div>
  )
}