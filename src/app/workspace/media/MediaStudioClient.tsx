'use client'

import { type ReactNode } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { Layers, Lock } from 'lucide-react'
import { MediaStudioTabs, type MediaTab } from '@/components/media/MediaStudioTabs'
import { BackNavigation } from '@/components/BackNavigation'
import { Button } from '@/components/ui/button'
import { MediaSurfaceMotionFrame } from '@/components/motion/MediaSurfaceMotionFrame'

interface MediaStudioClientProps {
  activeTab: MediaTab
  videoSearch: ReactNode
  initialModels: {
    image: Array<{
      id: string
      displayName: string
      providerModelId: string
      capabilities: unknown
      provider: { key: string; name: string; costCurrency: string }
    }>
  }
  canImage: boolean
  canImageSearch: boolean
  canVideoSearch?: boolean
}

const TabFallback = () => (
  <div className="flex h-64 items-center justify-center">
    <div className="flex flex-col items-center gap-3 text-[var(--omni-text-muted)]">
      <div className="h-6 w-6 animate-spin rounded-full border-2 border-[var(--omni-accent)] border-t-transparent" />
      <p className="text-xs font-medium">Loading studio workspace…</p>
    </div>
  </div>
)

const ImageGenTab = dynamic(
  () => import('@/app/workspace/image/ImageStudioClient'),
  { ssr: false, loading: () => <TabFallback /> },
)

const ImageSearchGallery = dynamic(
  () => import('@/components/media/ImageSearchGallery').then((mod) => mod.ImageSearchGallery),
  { ssr: false, loading: () => <TabFallback /> },
)

export default function MediaStudioClient({
  activeTab,
  videoSearch,
  initialModels,
  canImage,
  canImageSearch,
  canVideoSearch = true,
}: MediaStudioClientProps) {
  const searchParams = useSearchParams()
  const tabParam = searchParams.get('tab')
  const effectiveTab: MediaTab =
    tabParam === 'video-search' || tabParam === 'image-search' || tabParam === 'image-gen'
      ? tabParam
      : activeTab
  const isProtectedTab =
    effectiveTab === 'video-search' ||
    effectiveTab === 'image-search'

  return (
    <div
      className={`flex h-[calc(100dvh-3.5rem)] min-h-0 flex-col overflow-hidden md:h-dvh ${
        isProtectedTab ? 'omni-shell' : 'bg-[var(--ds-bg)] text-[var(--ds-text)]'
      }`}
      data-section={isProtectedTab ? 'media' : undefined}
    >
      <header
        data-motion-id="MOTION-0149"
        className="sticky top-0 z-10 flex-shrink-0 border-b border-[var(--ds-line)] bg-[var(--ds-bg)]/90 backdrop-blur-xl transition-colors duration-200"
      >
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
          <div className="flex items-center gap-3">
            <BackNavigation fallbackHref="/workspace" />
            <div className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--ds-line-strong)] bg-gradient-to-br from-[var(--ds-panel)] to-[var(--ds-panel-2)] text-[var(--ds-text)] shadow-xs">
              <Layers className="h-4 w-4 text-[var(--ds-accent)]" strokeWidth={1.75} aria-hidden="true" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-sm font-semibold tracking-tight text-[var(--ds-text)]">
                  Media Studio
                </h1>
                <span className="hidden h-3 w-[1px] bg-[var(--ds-line-strong)] sm:inline-block" aria-hidden="true" />
                <span className="hidden text-[11px] font-medium uppercase tracking-wider text-[var(--ds-text-3)] sm:inline-block">
                  Cinematic Creative Workstation
                </span>
              </div>
              <p className="text-[11px] text-[var(--ds-text-2)]">
                {effectiveTab === 'image-gen'
                  ? 'Generative canvas, art direction & precision editing'
                  : effectiveTab === 'image-search'
                    ? 'Source-attributed visual discovery & reference deck'
                    : 'Protected 18+ video discovery'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {effectiveTab === 'image-gen' && (
              <div className="inline-flex items-center gap-2 rounded-full border border-[var(--ds-line)] bg-[var(--ds-panel)] px-3 py-1 text-[11px] text-[var(--ds-text-2)]">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    initialModels.image.length > 0 ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'
                  }`}
                  aria-hidden="true"
                />
                <span className="font-medium text-[var(--ds-text)]">
                  {initialModels.image.length > 0
                    ? `${initialModels.image.length} ${initialModels.image.length === 1 ? 'Model' : 'Models'} Ready`
                    : 'No Image Model'}
                </span>
              </div>
            )}
            <span className="rounded-full border border-[var(--ds-line)] bg-[var(--ds-panel-2)] px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-[var(--ds-text-2)]">
              {effectiveTab === 'image-gen'
                ? 'Studio'
                : effectiveTab === 'image-search'
                  ? 'Search'
                  : '18+ Video'}
            </span>
          </div>
        </div>
      </header>

      <MediaStudioTabs
        activeTab={effectiveTab}
        canImage={canImage}
        canImageSearch={canImageSearch}
        canVideoSearch={canVideoSearch}
      />

      <main className="min-h-0 flex-1 touch-pan-y overflow-y-auto overscroll-y-contain">
        {effectiveTab === 'video-search' && (
          videoSearch ? (
            <MediaSurfaceMotionFrame mode="video-search">{videoSearch}</MediaSurfaceMotionFrame>
          ) : (
            <FeatureLocked message="18+ Video Search is restricted to authorized accounts." />
          )
        )}
        {effectiveTab === 'image-gen' && canImage && (
          <ImageGenTab initialModels={initialModels.image} canImage={canImage} />
        )}
        {effectiveTab === 'image-search' && canImageSearch && (
          <MediaSurfaceMotionFrame mode="image-search">
            <ImageSearchGallery />
          </MediaSurfaceMotionFrame>
        )}
        {effectiveTab === 'image-gen' && !canImage && (
          <FeatureLocked
            message="Image generation requires an active subscription with image entitlement."
            ctaHref="/workspace/premium"
            ctaLabel="View Plans"
          />
        )}
        {effectiveTab === 'image-search' && !canImageSearch && (
          <FeatureLocked message="Image search is unavailable." />
        )}
      </main>
    </div>
  )
}

function FeatureLocked({
  message,
  ctaHref,
  ctaLabel,
}: {
  message: string
  ctaHref?: string
  ctaLabel?: string
}) {
  return (
    <div className="mx-auto max-w-md px-4 py-16 text-center">
      <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)] text-[var(--omni-text-muted)]">
        <Lock className="h-5 w-5" aria-hidden="true" />
      </div>
      <h2 className="text-sm font-semibold text-[var(--omni-text)]">Feature Locked</h2>
      <p className="mt-1.5 text-xs text-[var(--omni-text-muted)]">{message}</p>
      {ctaHref && ctaLabel && (
        <div className="mt-5 flex justify-center">
          <Link href={ctaHref}>
            <Button size="sm">{ctaLabel}</Button>
          </Link>
        </div>
      )}
    </div>
  )
}
