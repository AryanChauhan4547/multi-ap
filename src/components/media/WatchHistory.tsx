'use client'

import { useState, useEffect, useCallback } from 'react'
import Image from 'next/image'
import { XMarkIcon, PlayIcon, TrashIcon, ClockIcon, ChevronRightIcon } from '@heroicons/react/24/outline'

interface WatchHistoryEntry {
  id: string
  videoId: string
  title: string
  thumbnail?: string | null
  preview?: string | null
  url?: string | null
  source: string
  duration?: string
  quality?: string
  currentTime: number
  videoDuration: number
  progressPercentage: number
  lastWatched: number
  provider?: string
}

interface WatchHistoryProps {
  historyKey: string
  onPlayVideo: (video: WatchHistoryEntry) => void
  onRemoveEntry: (videoId: string) => void
  onClearHistory: () => void
  maxEntries?: number
}

const metricFormat = new Intl.NumberFormat('en-US')

export function WatchHistory({
  historyKey,
  onPlayVideo,
  onRemoveEntry,
  onClearHistory,
  maxEntries = 50
}: WatchHistoryProps) {
  const [history, setHistory] = useState<WatchHistoryEntry[]>([])
  const [isOpen, setIsOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Load history from localStorage
  useEffect(() => {
    try {
      const stored = localStorage.getItem(historyKey)
      if (stored) {
        const parsed = JSON.parse(stored)
        if (Array.isArray(parsed)) {
          // Filter valid entries
          const validEntries = parsed.filter((entry): entry is WatchHistoryEntry =>
            entry &&
            typeof entry.videoId === 'string' &&
            typeof entry.title === 'string' &&
            typeof entry.source === 'string' &&
            typeof entry.lastWatched === 'number' &&
            Number.isFinite(new Date(entry.lastWatched).getTime())
          )
          setHistory(validEntries.slice(0, maxEntries))
        }
      }
    } catch {
      setError('Failed to load watch history')
    }
  }, [historyKey, maxEntries])

  // Save history to localStorage
  const saveHistory = useCallback((entries: WatchHistoryEntry[]) => {
    try {
      localStorage.setItem(historyKey, JSON.stringify(entries))
    } catch {
      setError('Failed to save watch history')
    }
  }, [historyKey])

  const addToHistory = useCallback((entry: Omit<WatchHistoryEntry, 'id'>) => {
    setHistory(prev => {
      // Remove existing entry for same video
      const filtered = prev.filter(e => e.videoId !== entry.videoId)
      // Add new entry at the beginning
      const newEntry: WatchHistoryEntry = {
        ...entry,
        id: `${entry.videoId}-${Date.now()}`,
      }
      const updated = [newEntry, ...filtered].slice(0, maxEntries)
      saveHistory(updated)
      return updated
    })
  }, [maxEntries, saveHistory])

  const removeEntry = useCallback((videoId: string) => {
    setHistory(prev => {
      const updated = prev.filter(e => e.videoId !== videoId)
      saveHistory(updated)
      onRemoveEntry(videoId)
      return updated
    })
  }, [saveHistory, onRemoveEntry])

  const clearAllHistory = useCallback(() => {
    try {
      localStorage.removeItem(historyKey)
      setHistory([])
      onClearHistory()
    } catch {
      setError('Failed to clear watch history')
    }
  }, [historyKey, onClearHistory])

  const formatTime = (seconds: number): string => {
    if (!seconds || !Number.isFinite(seconds)) return '0:00'
    const mins = Math.floor(seconds / 60)
    const secs = Math.floor(seconds % 60)
    return `${mins}:${secs.toString().padStart(2, '0')}`
  }

  const formatDate = (timestamp: number): string => {
    return new Date(timestamp).toLocaleString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  }

  const getProgressColor = (percentage: number): string => {
    if (percentage >= 90) return 'bg-green-500'
    if (percentage >= 50) return 'bg-yellow-500'
    return 'bg-primary'
  }

  return (
    <details className="rounded-lg border border-border bg-card p-4" open={isOpen} onToggle={() => setIsOpen(!isOpen)}>
      <summary className="cursor-pointer font-medium flex items-center justify-between">
        <span className="flex items-center gap-2">
          <ClockIcon className="h-5 w-5 text-primary" />
          Continue Watching
        </span>
        {history.length > 0 && (
          <button
            onClick={clearAllHistory}
            className="text-sm text-text-tertiary hover:text-red-600 flex items-center gap-1"
            aria-label="Clear all history"
          >
            <TrashIcon className="h-4 w-4" />
            Clear all
          </button>
        )}
      </summary>

      {error && <p role="status" className="mt-2 text-sm text-red-600">{error}</p>}

      {history.length > 0 ? (
        <div className="mt-4 space-y-3 max-h-64 overflow-y-auto">
          {history.map((entry, index) => (
            <div
              key={entry.id}
              className="group flex items-start gap-3 p-3 rounded-lg border border-border bg-background/50 hover:bg-background transition-colors"
            >
              {/* Thumbnail */}
              <div className="relative flex-shrink-0 w-24 h-14 rounded-lg overflow-hidden bg-gray-800">
                {entry.thumbnail ? (
                  <Image
                    unoptimized
                    fill
                    sizes="96px"
                    src={entry.thumbnail}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="object-cover"
                    onError={() => {}}
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <PlayIcon className="h-6 w-6 text-gray-500" />
                  </div>
                )}
                {/* Progress overlay on thumbnail */}
                <div className="absolute bottom-0 left-0 right-0 h-1.5 bg-black/50">
                  <div
                    className={`h-full ${getProgressColor(entry.progressPercentage)} transition-all duration-300`}
                    style={{ width: `${entry.progressPercentage}%` }}
                  />
                </div>
                {/* Play overlay */}
                <div className="absolute inset-0 flex items-center justify-center bg-black/0 group-hover:bg-black/40 transition-colors">
                  <PlayIcon className="h-8 w-8 text-white opacity-0 group-hover:opacity-100 transform transition-all scale-90 group-hover:scale-100" />
                </div>
              </div>

              {/* Video Info */}
              <div className="flex-1 min-w-0">
                <button
                  onClick={() => onPlayVideo(entry)}
                  className="w-full text-left focus:outline-none"
                  aria-label={`Resume ${entry.title}`}
                >
                  <p className="font-medium text-text-primary line-clamp-1 group-hover:text-primary transition-colors">
                    {entry.title}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-text-tertiary">
                    <span className="flex items-center gap-1">
                      <span className="px-1.5 py-0.5 rounded bg-primary/10 text-primary text-[10px] font-medium">
                        {entry.source}
                      </span>
                    </span>
                    {entry.duration && <span>{entry.duration}</span>}
                    {entry.quality && (
                      <span className="px-1.5 py-0.5 rounded bg-primary/10 text-primary text-[10px]">
                        {entry.quality}p
                      </span>
                    )}
                  </div>
                  {/* Progress bar */}
                  <div className="mt-2 h-1.5 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
                    <div
                      className={`h-full ${getProgressColor(entry.progressPercentage)} transition-all duration-300`}
                      style={{ width: `${entry.progressPercentage}%` }}
                    />
                  </div>
                  <p className="mt-1 text-xs text-text-tertiary flex items-center justify-between">
                    <span>
                      {formatTime(entry.currentTime)} / {formatTime(entry.videoDuration)}
                      ({Math.round(entry.progressPercentage)}%)
                    </span>
                    <span className="flex items-center gap-1">
                      <ClockIcon className="h-3 w-3" />
                      {formatDate(entry.lastWatched)}
                    </span>
                  </p>
                </button>
              </div>

              {/* Remove button */}
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  removeEntry(entry.videoId)
                }}
                className="flex-shrink-0 p-2 rounded-lg text-text-tertiary hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors opacity-0 group-hover:opacity-100"
                aria-label={`Remove ${entry.title} from history`}
              >
                <TrashIcon className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      ) : (
        <p className="mt-4 text-sm text-text-tertiary text-center py-4">
          No videos watched yet. Start watching to see your history here.
        </p>
      )}
    </details>
  )
}

// Hook for managing watch history from video player components
export function useWatchHistory(historyKey: string) {
  const [history, setHistory] = useState<WatchHistoryEntry[]>([])

  useEffect(() => {
    try {
      const stored = localStorage.getItem(historyKey)
      if (stored) {
        const parsed = JSON.parse(stored)
        if (Array.isArray(parsed)) {
          setHistory(parsed)
        }
      }
    } catch {
      // Ignore parse errors
    }
  }, [historyKey])

  const saveHistory = useCallback((entries: WatchHistoryEntry[]) => {
    try {
      localStorage.setItem(historyKey, JSON.stringify(entries))
      setHistory(entries)
    } catch {
      // Ignore save errors
    }
  }, [historyKey])

  const updateProgress = useCallback((videoId: string, currentTime: number, videoDuration: number, quality?: string) => {
    setHistory(prev => {
      const index = prev.findIndex(e => e.videoId === videoId)
      if (index === -1) return prev

      const progressPercentage = videoDuration > 0 ? (currentTime / videoDuration) * 100 : 0
      const updated = [...prev]
      updated[index] = {
        ...updated[index],
        currentTime,
        videoDuration,
        progressPercentage,
        quality: quality || updated[index].quality,
        lastWatched: Date.now(),
      }
      saveHistory(updated)
      return updated
    })
  }, [saveHistory])

  const addEntry = useCallback((entry: Omit<WatchHistoryEntry, 'id'>) => {
    setHistory(prev => {
      const filtered = prev.filter(e => e.videoId !== entry.videoId)
      const newEntry: WatchHistoryEntry = {
        ...entry,
        id: `${entry.videoId}-${Date.now()}`,
      }
      const updated = [newEntry, ...filtered].slice(0, 50)
      saveHistory(updated)
      return updated
    })
  }, [saveHistory])

  const removeEntry = useCallback((videoId: string) => {
    setHistory(prev => {
      const updated = prev.filter(e => e.videoId !== videoId)
      saveHistory(updated)
      return updated
    })
  }, [saveHistory])

  const clearHistory = useCallback(() => {
    try {
      localStorage.removeItem(historyKey)
      setHistory([])
    } catch {
      // Ignore
    }
  }, [historyKey])

  return {
    history,
    updateProgress,
    addEntry,
    removeEntry,
    clearHistory,
  }
}