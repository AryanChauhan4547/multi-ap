'use client'

import { useEffect, useState } from 'react'
import { ImageStudio } from '@/components/ImageStudio'
import { PhotoIcon, LockClosedIcon, SparklesIcon } from '@heroicons/react/24/outline'
import { Button } from '@/components/ui/button'
import Link from 'next/link'

interface ImageStudioClientProps {
  initialModels?: Array<{ id: string; displayName: string; providerModelId: string; capabilities: unknown; provider: { key: string; name: string; costCurrency: string } }>
  canImage: boolean
}

export default function ImageStudioClient({ canImage, initialModels }: ImageStudioClientProps) {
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
        const response = await fetch('/api/models?type=image', { cache: 'no-store' })
        const result = await response.json()
        if (!response.ok) throw new Error(result.error || 'Models could not be loaded.')
        if (!active) return
        setModels((result.models ?? []).filter((model: { capabilities: unknown }) =>
          typeof model.capabilities === 'object' && model.capabilities !== null &&
          (model.capabilities as Record<string, unknown>).imageGeneration === true
        ))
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
          <PhotoIcon className="h-12 w-12 animate-pulse text-primary" />
          <p className="text-sm">Loading Image Studio…</p>
        </div>
      </div>
    )
  }

  if (!canImage) {
    return (
      <div className="flex h-full items-center justify-center bg-background p-8">
        <div className="max-w-md w-full text-center">
          <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-full bg-primary-light">
            <LockClosedIcon className="h-8 w-8 text-primary" />
          </div>
          <h1 className="text-2xl font-semibold text-text-primary mb-2">Image Generation Requires Access</h1>
          <p className="text-text-secondary mb-6">
            An active subscription with image generation entitlement is required to use Image Studio.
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

  return <ImageStudio models={models} />
}