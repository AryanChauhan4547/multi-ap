'use client'

import { useState, Suspense, lazy } from 'react'
import { MediaStudioTabs } from '@/components/media/MediaStudioTabs'
import { useMediaStudio } from './MediaStudioProvider'

type MediaTab = 'video-search' | 'video-gen' | 'audio-gen' | 'animation-gen' | 'image-gen'

interface MediaStudioClientProps {
  initialModels: {
    video: Array<{ id: string; displayName: string; providerModelId: string; capabilities: unknown; provider: { key: string; name: string; costCurrency: string } }>
    audio: Array<{ id: string; displayName: string; providerModelId: string; capabilities: unknown; provider: { key: string; name: string; costCurrency: string } }>
    animation: Array<{ id: string; displayName: string; providerModelId: string; capabilities: unknown; provider: { key: string; name: string; costCurrency: string } }>
    image: Array<{ id: string; displayName: string; providerModelId: string; capabilities: unknown; provider: { key: string; name: string; costCurrency: string } }>
  }
  canVideo: boolean
  canAudio: boolean
  canAnimation: boolean
  canImage: boolean
}

// Lazy load tab components
const VideoSearchTab = lazy(() => import('@/app/workspace/media/video-search/VideoSearchClient').then(m => ({ default: m.VideoSearchClient })))
const VideoGenTab = lazy(() => import('@/components/VideoStudio').then(m => ({ default: m.VideoStudio })))
const AudioGenTab = lazy(() => import('@/app/workspace/media/audio-gen/AudioStudioClient').then(m => ({ default: m.AudioStudioClient })))
const AnimationGenTab = lazy(() => import('@/app/workspace/media/animation-gen/AnimationStudioClient').then(m => ({ default: m.AnimationStudioClient })))
const ImageGenTab = lazy(() => import('@/app/workspace/image/ImageStudioClient'))

const TabFallback = () => (
  <div className="flex h-64 items-center justify-center bg-background">
    <div className="flex flex-col items-center gap-4 text-text-tertiary">
      <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      <p className="text-sm">Loading...</p>
    </div>
  </div>
)

export default function MediaStudioClient({
  initialModels,
  canVideo,
  canAudio,
  canAnimation,
  canImage
}: MediaStudioClientProps) {
  const [activeTab, setActiveTab] = useState<MediaTab>('video-search')
  const { viewer } = useMediaStudio()

  // Redirect to first available tab if current not accessible
  if (activeTab === 'video-gen' && !canVideo) setActiveTab('video-search')
  if (activeTab === 'audio-gen' && !canAudio) setActiveTab('video-search')
  if (activeTab === 'animation-gen' && !canAnimation) setActiveTab('video-search')
  if (activeTab === 'image-gen' && !canImage) setActiveTab('video-search')

  return (
    <div className="flex h-full flex-col bg-background">
      {/* Header */}
      <header className="flex-shrink-0 border-b border-border bg-background/80 backdrop-blur-sm sticky top-0 z-10">
        <div className="mx-auto max-w-7xl px-4 py-3">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-xl bg-primary/10 text-primary">
                <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 4v16M17 4v16M3 8h4M3 12h18M3 16h18"/></svg>
              </div>
              <div>
                <h1 className="text-lg font-semibold text-text-primary">Media Studio</h1>
                <p className="text-xs text-text-tertiary">AI-powered creative media generation</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className={`px-2 py-1 text-xs rounded-full ${viewer.isOwner ? 'bg-primary/10 text-primary' : 'bg-green-100 text-green-700'}`}>
                {viewer.isOwner ? 'Owner' : 'User'}
              </span>
            </div>
          </div>
        </div>
      </header>

      {/* Tabs */}
      <MediaStudioTabs
        activeTab={activeTab}
        onTabChange={setActiveTab}
        canVideo={canVideo}
        canAudio={canAudio}
        canAnimation={canAnimation}
        canImage={canImage}
      />

      {/* Tab Panels */}
      <main className="flex-1 overflow-y-auto">
        <Suspense fallback={<TabFallback />}>
          {activeTab === 'video-search' && (
            <VideoSearchTab
              initialModels={initialModels.video}
              canVideo={canVideo}
              viewer={viewer}
            />
          )}
          {activeTab === 'video-gen' && canVideo && (
            <VideoGenTab models={initialModels.video} />
          )}
          {activeTab === 'audio-gen' && canAudio && (
            <AudioGenTab
              initialModels={initialModels.audio}
              canAudio={canAudio}
              viewer={viewer}
            />
          )}
          {activeTab === 'animation-gen' && canAnimation && (
            <AnimationGenTab
              initialModels={initialModels.animation}
              canAnimation={canAnimation}
              viewer={viewer}
            />
          )}
          {activeTab === 'image-gen' && canImage && (
            <ImageGenTab
              initialModels={initialModels.image}
              canImage={canImage}
            />
          )}
          {activeTab === 'video-gen' && !canVideo && (
            <FeatureLocked message="Video generation requires an active subscription with video entitlement." />
          )}
          {activeTab === 'audio-gen' && !canAudio && (
            <FeatureLocked message="Audio generation requires an active subscription with audio entitlement." />
          )}
          {activeTab === 'animation-gen' && !canAnimation && (
            <FeatureLocked message="Animation generation requires an active subscription with animation entitlement." />
          )}
          {activeTab === 'image-gen' && !canImage && (
            <FeatureLocked message="Image generation requires an active subscription with image entitlement." />
          )}
        </Suspense>
      </main>
    </div>
  )
}

function FeatureLocked({ message }: { message: string }) {
  return (
    <div className="flex h-full items-center justify-center bg-background p-8">
      <div className="max-w-md w-full text-center">
        <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-full bg-amber-100">
          <svg className="h-8 w-8 text-amber-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/></svg>
        </div>
        <h2 className="text-xl font-semibold text-text-primary mb-2">Feature Locked</h2>
        <p className="text-text-secondary mb-6">{message}</p>
      </div>
    </div>
  )
}