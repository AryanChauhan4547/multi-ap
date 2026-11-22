'use client'

import { useRef, useEffect } from 'react'
import { FilmIcon, MusicalNoteIcon, SparklesIcon, PhotoIcon, LockClosedIcon } from '@heroicons/react/24/outline'
import { Button } from '@/components/ui/button'

type MediaTab = 'video-search' | 'video-gen' | 'audio-gen' | 'animation-gen' | 'image-gen'

interface MediaStudioTabsProps {
  activeTab: MediaTab
  onTabChange: (tab: MediaTab) => void
  canVideo: boolean
  canAudio: boolean
  canAnimation: boolean
  canImage: boolean
}

const tabs: { id: MediaTab; label: string; icon: React.ComponentType<{ className?: string }>; canAccess: boolean }[] = [
  { id: 'video-search', label: 'Video Search', icon: FilmIcon, canAccess: true },
  { id: 'video-gen', label: 'Video Gen', icon: FilmIcon, canAccess: false }, // will be set via props
  { id: 'audio-gen', label: 'Audio Gen', icon: MusicalNoteIcon, canAccess: false },
  { id: 'animation-gen', label: 'Animation Gen', icon: SparklesIcon, canAccess: false },
  { id: 'image-gen', label: 'Image Gen', icon: PhotoIcon, canAccess: false },
]

export function MediaStudioTabs({ activeTab, onTabChange, canVideo, canAudio, canAnimation, canImage }: MediaStudioTabsProps) {
  const scrollRef = useRef<HTMLDivElement>(null)

  const tabConfig = [
    { id: 'video-search' as MediaTab, label: 'Video Search', icon: FilmIcon, canAccess: true },
    { id: 'video-gen' as MediaTab, label: 'Video Gen', icon: FilmIcon, canAccess: canVideo },
    { id: 'audio-gen' as MediaTab, label: 'Audio Gen', icon: MusicalNoteIcon, canAccess: canAudio },
    { id: 'animation-gen' as MediaTab, label: 'Animation Gen', icon: SparklesIcon, canAccess: canAnimation },
    { id: 'image-gen' as MediaTab, label: 'Image Gen', icon: PhotoIcon, canAccess: canImage },
  ]

  const handleKeyDown = (e: React.KeyboardEvent, tabId: MediaTab) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault()
      const index = tabConfig.findIndex(t => t.id === tabId)
      const nextIndex = e.key === 'ArrowRight' ? (index + 1) % tabConfig.length : (index - 1 + tabConfig.length) % tabConfig.length
      const nextTab = tabConfig[nextIndex]
      if (nextTab.canAccess) {
        onTabChange(nextTab.id)
        // Scroll into view
        setTimeout(() => {
          const btn = scrollRef.current?.querySelector(`[data-tab="${nextTab.id}"]`)
          btn?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' })
        }, 0)
      }
    }
  }

  return (
    <div
      ref={scrollRef}
      className="flex gap-1 overflow-x-auto px-4 py-2 border-b border-border bg-background/50 scrollbar-hide"
      role="tablist"
      aria-label="Media Studio tabs"
    >
      {tabConfig.map((tab) => {
        const Icon = tab.icon
        const isActive = activeTab === tab.id
        return (
          <button
            key={tab.id}
            data-tab={tab.id}
            role="tab"
            aria-selected={isActive}
            aria-controls={`panel-${tab.id}`}
            id={`tab-${tab.id}`}
            onClick={() => tab.canAccess && onTabChange(tab.id)}
            onKeyDown={(e) => handleKeyDown(e, tab.id)}
            disabled={!tab.canAccess}
            className={`
              flex items-center gap-2 whitespace-nowrap rounded-lg px-4 py-2 text-sm font-medium transition-all duration-200
              ${isActive
                ? 'bg-primary text-primary-foreground shadow-sm border-b-2 border-primary'
                : tab.canAccess
                  ? 'text-text-secondary hover:text-foreground hover:bg-background'
                  : 'text-text-tertiary cursor-not-allowed opacity-50'
              }
            `}
            title={!tab.canAccess ? 'Requires active subscription with appropriate entitlement' : undefined}
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{tab.label}</span>
            {!tab.canAccess && <LockClosedIcon className="h-3 w-3" aria-hidden="true" />}
          </button>
        )
      })}
    </div>
  )
}