import Link from 'next/link'
import { FilmIcon, MusicalNoteIcon, SparklesIcon, PhotoIcon, LockClosedIcon } from '@heroicons/react/24/outline'

export type MediaTab = 'prompt-gen' | 'video-search' | 'video-gen' | 'audio-gen' | 'animation-gen' | 'image-gen'

interface MediaStudioTabsProps {
  activeTab: MediaTab
  canVideo: boolean
  canAudio: boolean
  canAnimation: boolean
  canImage: boolean
}

export function MediaStudioTabs({ activeTab, canVideo, canAudio, canAnimation, canImage }: MediaStudioTabsProps) {

  const tabConfig = [
    { id: 'video-search' as MediaTab, label: 'Video Search', icon: FilmIcon, canAccess: true },
    { id: 'video-gen' as MediaTab, label: 'Video Gen', icon: FilmIcon, canAccess: canVideo },
    { id: 'audio-gen' as MediaTab, label: 'Audio Gen', icon: MusicalNoteIcon, canAccess: canAudio },
    { id: 'animation-gen' as MediaTab, label: 'Animation Gen', icon: SparklesIcon, canAccess: canAnimation },
    { id: 'image-gen' as MediaTab, label: 'Image Gen', icon: PhotoIcon, canAccess: canImage },
    { id: 'prompt-gen' as MediaTab, label: 'Prompt Gen', icon: SparklesIcon, canAccess: true },
  ]

  return (
    <nav
      className="flex gap-1 overflow-x-auto px-4 py-2 border-b border-border bg-background/50 scrollbar-hide"
      aria-label="Media Studio tabs"
    >
      {tabConfig.map((tab) => {
        const Icon = tab.icon
        const isActive = activeTab === tab.id
        return (
          <Link
            key={tab.id}
            href={`/workspace/media?tab=${tab.id}`}
            scroll={false}
            aria-current={isActive ? 'page' : undefined}
            className={`
              flex items-center gap-2 whitespace-nowrap rounded-lg px-4 py-2 text-sm font-medium transition-all duration-200
              ${isActive
                ? 'bg-primary text-primary-foreground shadow-sm border-b-2 border-primary'
                : tab.canAccess
                  ? 'text-text-secondary hover:text-foreground hover:bg-background'
                  : 'text-text-tertiary opacity-60'
              }
            `}
            title={!tab.canAccess ? 'Requires active subscription with appropriate entitlement' : undefined}
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{tab.label}</span>
            {!tab.canAccess && <LockClosedIcon className="h-3 w-3" aria-hidden="true" />}
          </Link>
        )
      })}
    </nav>
  )
}