'use client'

import { useState, useRef, useEffect, useCallback } from 'react'
import Image from 'next/image'
import { PlayIcon, EyeIcon, ClockIcon, CalendarIcon } from '@heroicons/react/24/outline'

export interface VideoCardProps {
  video: {
    id: string
    title: string
    thumbnail?: string | null
    preview?: string | null
    url?: string | null
    source: string
    views?: number
    rating?: number
    popularityRank?: number
    quality?: string
    duration?: string
    publishedAt?: string
  }
  onClick: (video: VideoCardProps['video']) => void
  onPreviewEnd?: () => void
  className?: string
}

const metricFormat = new Intl.NumberFormat('en-US')

export function VideoCard({ video, onClick, onPreviewEnd, className = '' }: VideoCardProps) {
  const [isHovered, setIsHovered] = useState(false)
  const [previewLoaded, setPreviewLoaded] = useState(false)
  const [previewError, setPreviewError] = useState(false)
  const videoRef = useRef<HTMLVideoElement>(null)
  const previewTimeoutRef = useRef<NodeJS.Timeout | null>(null)
  const hoverTimeoutRef = useRef<NodeJS.Timeout | null>(null)
  const isMountedRef = useRef(true)

  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
      if (previewTimeoutRef.current) clearTimeout(previewTimeoutRef.current)
      if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current)
      if (videoRef.current) {
        videoRef.current.pause()
        videoRef.current.src = ''
      }
    }
  }, [])

  const handleMouseEnter = useCallback(() => {
    if (!video.preview) return
    hoverTimeoutRef.current = setTimeout(() => {
      if (isMountedRef.current) {
        setIsHovered(true)
      }
    }, 500) // 500ms delay before starting preview
  }, [video.preview])

  const handleMouseLeave = useCallback(() => {
    if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current)
    if (previewTimeoutRef.current) clearTimeout(previewTimeoutRef.current)
    if (isMountedRef.current) {
      setIsHovered(false)
      if (videoRef.current) {
        videoRef.current.pause()
        videoRef.current.currentTime = 0
      }
    }
    if (typeof window !== 'undefined') {
      onPreviewEnd?.()
    }
  }, [onPreviewEnd])

  const handlePreviewEnd = useCallback(() => {
    if (videoRef.current) {
      videoRef.current.currentTime = 0
      videoRef.current.pause()
    }
    if (isMountedRef.current) {
      onPreviewEnd?.()
    }
  }, [onPreviewEnd])

  const handlePreviewError = useCallback(() => {
    if (isMountedRef.current) {
      setPreviewError(true)
      setIsHovered(false)
    }
  }, [])

  const handleClick = useCallback((e: React.MouseEvent) => {
    // Prevent nested buttons/links from triggering card click
    if ((e.target as HTMLElement).closest('button, a')) return
    onClick(video)
  }, [video, onClick])

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      onClick(video)
    }
  }, [video, onClick])

  const formatViews = (views?: number) => {
    if (!views) return ''
    if (views >= 1_000_000) return `${(views / 1_000_000).toFixed(1)}M`
    if (views >= 1_000) return `${(views / 1_000).toFixed(1)}K`
    return views.toString()
  }

  const formatDate = (dateStr?: string) => {
    if (!dateStr) return ''
    return new Date(dateStr).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    })
  }

  return (
    <article
      className={`group card rounded-xl border border-card-border bg-card shadow-sm overflow-hidden transition-all hover:shadow-lg hover:border-primary/50 cursor-pointer ${className}`}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      tabIndex={0}
      role="button"
      aria-label={`Play ${video.title}`}
    >
      {/* Thumbnail / Preview */}
      <div className="relative aspect-video overflow-hidden bg-background">
        {/* Static Thumbnail */}
        {video.thumbnail && !isHovered && (
          <Image
            unoptimized
            fill
            sizes="180px"
            src={video.thumbnail}
            alt=""
            referrerPolicy="no-referrer"
            className="object-cover transition-opacity duration-300"
            onError={() => {
              // Fallback handled by CSS
            }}
          />
        )}

        {/* Video Preview on Hover */}
        {video.preview && isHovered && !previewError && (
          <video
            ref={videoRef}
            src={video.preview}
            autoPlay
            muted
            loop
            playsInline
            className="w-full h-full object-cover"
            onLoadedData={() => {
              if (isMountedRef.current) setPreviewLoaded(true)
            }}
            onEnded={handlePreviewEnd}
            onError={handlePreviewError}
            preload="metadata"
          />
        )}

        {/* Fallback when no thumbnail or preview error */}
        {!video.thumbnail && (!isHovered || previewError) && (
          <div className="w-full h-full flex items-center justify-center bg-gray-100 dark:bg-gray-800">
            <PlayIcon className="size-12 text-gray-400" aria-hidden="true" />
          </div>
        )}

        {/* Duration Badge */}
        {video.duration && (
          <div className="absolute bottom-2 right-2 px-1.5 py-0.5 text-xs font-medium text-white bg-black/80 rounded">
            {video.duration}
          </div>
        )}

        {/* Provider Badge */}
        <div className="absolute top-2 left-2 px-1.5 py-0.5 text-xs font-medium text-white bg-primary/90 rounded">
          {video.source}
        </div>

        {/* Play Overlay (when not previewing) */}
        {!isHovered && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/0 group-hover:bg-black/30 transition-colors">
            <PlayIcon className="h-12 w-12 text-white opacity-0 group-hover:opacity-100 transform transition-all scale-90 group-hover:scale-100" />
          </div>
        )}

        {/* Loading indicator for preview */}
        {isHovered && !previewLoaded && !previewError && video.preview && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/50">
            <div className="h-8 w-8 animate-spin border-2 border-white border-t-transparent rounded-full" />
          </div>
        )}
      </div>

      {/* Content */}
      <div className="p-4 space-y-2">
        <h4 className="font-medium text-text-primary line-clamp-2 group-hover:text-primary transition-colors">
          {video.title}
        </h4>

        <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-text-secondary">
          {video.views !== undefined && (
            <span className="flex items-center gap-1">
              <EyeIcon className="h-3.5 w-3.5" />
              {formatViews(video.views)} views
            </span>
          )}
          {video.popularityRank !== undefined && (
            <span>Popularity #{metricFormat.format(video.popularityRank)}</span>
          )}
          {video.rating !== undefined && (
            <span>{metricFormat.format(video.rating)}/5 rating</span>
          )}
          {video.quality && (
            <span className="text-[10px] bg-primary/10 text-primary rounded px-2 py-1">
              {video.quality}p
            </span>
          )}
        </div>

        <div className="flex items-center gap-3 text-xs text-text-tertiary pt-1 border-t border-border">
          {video.publishedAt && (
            <span className="flex items-center gap-1">
              <CalendarIcon className="h-3.5 w-3.5" />
              {formatDate(video.publishedAt)}
            </span>
          )}
          {video.duration && !isHovered && (
            <span className="flex items-center gap-1">
              <ClockIcon className="h-3.5 w-3.5" />
              {video.duration}
            </span>
          )}
        </div>
      </div>
    </article>
  )
}