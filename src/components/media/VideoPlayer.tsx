'use client'

import { useState, useRef, useEffect, useCallback } from 'react'
import { XMarkIcon, ArrowsPointingOutIcon as ExpandIcon, ArrowsPointingInIcon as MaximizeIcon, Cog6ToothIcon as SettingsIcon, ChevronDownIcon, ArrowDownTrayIcon, ClockIcon } from '@heroicons/react/24/outline'

interface VideoPlayerProps {
  video: {
    id: string
    title: string
    preview?: string | null
    url?: string | null
    source: string
    quality?: string
    duration?: string
  }
  onClose: () => void
  onQualityChange?: (quality: string) => void
  onProgressUpdate?: (progress: { currentTime: number; duration: number; percentage: number }) => void
}

const QUALITY_OPTIONS = ['auto', '4k', '1440p', '1080p', '720p', '480p', '360p']

export function VideoPlayer({ video, onClose, onQualityChange, onProgressUpdate }: VideoPlayerProps) {
  const [selectedQuality, setSelectedQuality] = useState<string>(video.quality || 'auto')
  const [showQualityMenu, setShowQualityMenu] = useState(false)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [progress, setProgress] = useState({ currentTime: 0, duration: 0, percentage: 0 })
  const [showControls, setShowControls] = useState(true)
  const controlsTimeoutRef = useRef<NodeJS.Timeout | null>(null)
  const videoRef = useRef<HTMLVideoElement | HTMLIFrameElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)

  // Track available qualities from video source
  const [availableQualities, setAvailableQualities] = useState<string[]>([])

  useEffect(() => {
    // Determine available qualities based on video source and quality
    if (video.quality) {
      const q = video.quality.toLowerCase()
      if (q.includes('4k') || q.includes('2160')) {
        setAvailableQualities(['auto', '4k', '1440p', '1080p', '720p', '480p', '360p'])
      } else if (q.includes('1440') || q.includes('2k')) {
        setAvailableQualities(['auto', '1440p', '1080p', '720p', '480p', '360p'])
      } else if (q.includes('1080')) {
        setAvailableQualities(['auto', '1080p', '720p', '480p', '360p'])
      } else if (q.includes('720')) {
        setAvailableQualities(['auto', '720p', '480p', '360p'])
      } else if (q.includes('480')) {
        setAvailableQualities(['auto', '480p', '360p'])
      } else {
        setAvailableQualities(['auto', '360p'])
      }
    } else {
      setAvailableQualities(['auto'])
    }
  }, [video.quality])

  const handleQualityChange = useCallback((quality: string) => {
    setSelectedQuality(quality)
    setShowQualityMenu(false)
    onQualityChange?.(quality)
  }, [onQualityChange])

  const handleTimeUpdate = useCallback(() => {
    if (videoRef.current instanceof HTMLVideoElement) {
      const currentTime = videoRef.current.currentTime
      const duration = videoRef.current.duration
      const percentage = duration > 0 ? (currentTime / duration) * 100 : 0
      setProgress({ currentTime, duration, percentage })
      onProgressUpdate?.({ currentTime, duration, percentage })
    }
  }, [onProgressUpdate])

  const handleProgressUpdate = useCallback(() => {
    // For iframe, we can't track progress directly
    // This would need postMessage integration with the provider
  }, [])

  const toggleFullscreen = useCallback(() => {
    if (containerRef.current) {
      if (!isFullscreen) {
        containerRef.current.requestFullscreen().catch(console.error)
      } else {
        document.exitFullscreen().catch(console.error)
      }
    }
  }, [isFullscreen])

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement)
    }
    document.addEventListener('fullscreenchange', handleFullscreenChange)
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange)
  }, [])

  const resetControlsTimeout = useCallback(() => {
    setShowControls(true)
    if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current)
    controlsTimeoutRef.current = setTimeout(() => setShowControls(false), 3000)
  }, [])

  // Embed URL handling for different providers
  const getEmbedUrl = useCallback(() => {
    if (video.preview) return video.preview
    if (video.url) {
      // Convert watch URLs to embed URLs for common providers
      const url = new URL(video.url)
      if (url.hostname.includes('youtube')) {
        const videoId = url.searchParams.get('v') || url.pathname.split('/').pop()
        return `https://www.youtube.com/embed/${videoId}?autoplay=1&rel=0&modestbranding=1`
      }
      if (url.hostname.includes('vimeo')) {
        const videoId = url.pathname.split('/').pop()
        return `https://player.vimeo.com/video/${videoId}?autoplay=1`
      }
      if (url.hostname.includes('dailymotion')) {
        const videoId = url.pathname.split('/').pop()
        return `https://www.dailymotion.com/embed/video/${videoId}?autoplay=1`
      }
    }
    return video.preview || video.url
  }, [video.preview, video.url])

  const embedUrl = getEmbedUrl()

  return (
    <section
      ref={containerRef}
      className={`fixed inset-0 z-50 flex items-center justify-center bg-black/95 backdrop-blur-sm animate-fade-in ${isFullscreen ? 'fullscreen' : ''}`}
      onMouseMove={resetControlsTimeout}
      onMouseLeave={() => setShowControls(false)}
      onClick={e => { if (e.target === containerRef.current) onClose() }}
      role="dialog"
      aria-modal="true"
      aria-label="Video player"
    >
      {/* Video Player */}
      <div className="relative w-full max-w-5xl max-h-[90vh] mx-4" onClick={e => e.stopPropagation()}>
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 z-10 p-2 rounded-full bg-black/50 text-white hover:bg-black/70 transition-colors"
          aria-label="Close player"
        >
          <XMarkIcon className="h-6 w-6" />
        </button>

        {/* Video Container */}
        <div className="relative aspect-video rounded-xl overflow-hidden bg-black">
          {embedUrl && isValidHttpUrl(embedUrl) ? (
            <iframe
              src={embedUrl}
              title={video.title}
              className="w-full h-full"
              frameBorder="0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
              ref={videoRef as any}
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-gray-900 text-white">
              <p>Video player not available for this source</p>
            </div>
          )}

          {/* Progress Bar */}
          {showControls && (
            <div className="absolute bottom-0 left-0 right-0 h-1 bg-transparent group-hover:bg-white/20 transition-colors">
              <div
                className="h-full bg-primary transition-all duration-100"
                style={{ width: `${progress.percentage}%` }}
              />
            </div>
          )}
        </div>

        {/* Controls Overlay */}
        {showControls && (
          <div className="absolute bottom-0 left-0 right-0 p-4 bg-gradient-to-t from-black/80 to-transparent">
            <div className="flex flex-col gap-3">
              {/* Title and Info */}
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <h3 className="text-lg font-semibold text-white truncate pr-4">{video.title}</h3>
                  <div className="mt-1 flex flex-wrap items-center gap-3 text-sm text-gray-300">
                    <span className="flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded bg-primary/80 text-white text-xs font-medium">
                        {video.source}
                      </span>
                    </span>
                    {video.duration && (
                      <span className="flex items-center gap-1.5">
                        <ClockIcon className="h-4 w-4" />
                        {video.duration}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {/* Quality Selector */}
                  <div className="relative">
                    <button
                      onClick={() => setShowQualityMenu(!showQualityMenu)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 text-white text-sm hover:bg-white/20 transition-colors"
                      aria-label="Video quality"
                      aria-expanded={showQualityMenu}
                      aria-haspopup="listbox"
                    >
                      <SettingsIcon className="h-4 w-4" />
                      <span>{selectedQuality.toUpperCase()}</span>
                      <ChevronDownIcon className={`h-4 w-4 transition-transform ${showQualityMenu ? 'rotate-180' : ''}`} />
                    </button>
                    {showQualityMenu && (
                      <div className="absolute bottom-full right-0 mb-2 rounded-lg bg-gray-900 border border-gray-700 shadow-xl overflow-hidden animate-slide-up">
                        {(availableQualities.length > 0 ? availableQualities : QUALITY_OPTIONS).map(q => (
                          <button
                            key={q}
                            onClick={() => handleQualityChange(q)}
                            className={`w-full px-4 py-2 text-left text-sm transition-colors ${
                              selectedQuality === q
                                ? 'bg-primary text-white'
                                : 'text-gray-300 hover:bg-gray-800'
                            }`}
                            role="option"
                            aria-selected={selectedQuality === q}
                          >
                            {q.toUpperCase()}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Fullscreen Toggle */}
                  <button
                    onClick={toggleFullscreen}
                    className="p-2 rounded-lg bg-white/10 text-white hover:bg-white/20 transition-colors"
                    aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                  >
                    {isFullscreen ? <MaximizeIcon className="h-5 w-5" /> : <ExpandIcon className="h-5 w-5" />}
                  </button>
                </div>
              </div>

              {/* Time Display */}
              <div className="flex items-center justify-between text-xs text-gray-300">
                <span>{formatTime(progress.currentTime)}</span>
                <span>{formatTime(progress.duration) || '--:--'}</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  )
}

function formatTime(seconds: number): string {
  if (!seconds || !Number.isFinite(seconds)) return '0:00'
  const mins = Math.floor(seconds / 60)
  const secs = Math.floor(seconds % 60)
  return `${mins}:${secs.toString().padStart(2, '0')}`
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