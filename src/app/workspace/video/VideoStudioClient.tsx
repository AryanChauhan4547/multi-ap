'use client'

import { useEffect, useState } from 'react'
import { VideoStudio } from '@/components/VideoStudio'
import { FilmIcon, LockClosedIcon, SparklesIcon } from '@heroicons/react/24/outline'
import { Button } from '@/components/ui/button'
import Link from 'next/link'

interface VideoStudioClientProps {
  initialModels?: Array<{ id: string; displayName: string; providerModelId: string; capabilities: unknown; provider: { key: string; name: string; costCurrency: string } }>
  canVideo: boolean
}

export default function VideoStudioClient({ canVideo, initialModels }: VideoStudioClientProps) {
  const [models, setModels] = useState<Array<{
    id: string
    displayName: string
    providerModelId: string
    capabilities: unknown
    provider: { key: string; name: string; costCurrency: string }
  }>>(initialModels ?? [])
  const [loading, setLoading] = useState(initialModels === undefined)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    async function loadModels() {
      try {
        const response = await fetch('/api/models?type=video', { cache: 'no-store' })
        const result = await response.json()
        if (!response.ok) throw new Error(result.error || 'Models could not be loaded.')
        if (!active) return
        // Filter for video-capable models
        const videoModels = (result.models ?? []).filter((m: { capabilities: unknown }) =>
          typeof m.capabilities === 'object' && m.capabilities !== null &&
          (m.capabilities as Record<string, unknown>).videoGeneration === true
        )
        setModels(videoModels)
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load models')
      } finally {
        if (active) setLoading(false)
      }
    }
    void loadModels()
    return () => { active = false }
  }, [])

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-4 text-text-tertiary">
          <FilmIcon className="h-12 w-12 animate-pulse text-primary" />
          <p className="text-sm">Loading Video Studio…</p>
        </div>
      </div>
    )
  }

  if (!canVideo) {
    return (
      <div className="flex h-full items-center justify-center bg-background p-8">
        <div className="max-w-md w-full text-center">
          <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-full bg-primary-light">
            <LockClosedIcon className="h-8 w-8 text-primary" />
          </div>
          <h1 className="text-2xl font-semibold text-text-primary mb-2">Video Generation Requires Access</h1>
          <p className="text-text-secondary mb-6">
            An active subscription with video generation entitlement is required to use Video Studio.
          </p>
          <div className="flex flex-col items-center gap-3">
            <Link href="/pricing" className="w-full">
              <Button className="w-full">View Plans</Button>
            </Link>
            <Link href="/workspace/chat" className="w-full">
              <Button variant="outline" className="w-full">Try Chat Instead</Button>
            </Link>
          </div>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex h-full items-center justify-center bg-background p-8">
        <div className="max-w-md w-full text-center">
          <SparklesIcon className="mx-auto h-12 w-12 text-warning mb-4" />
          <h1 className="text-xl font-semibold text-text-primary mb-2">Could Not Load Models</h1>
          <p className="text-text-secondary mb-6">{error}</p>
          <Button onClick={() => window.location.reload()}>Retry</Button>
        </div>
      </div>
    )
  }

  return <VideoStudio models={models} />
}