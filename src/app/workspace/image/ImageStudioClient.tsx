'use client'

import Link from 'next/link'
import { LockClosedIcon } from '@heroicons/react/24/outline'
import { ImageStudio } from '@/components/ImageStudio'
import { Button } from '@/components/ui/button'

interface ImageStudioClientProps {
  initialModels: Array<{
    id: string
    displayName: string
    providerModelId: string
    capabilities: unknown
    provider: { key: string; name: string; costCurrency: string }
  }>
  canImage: boolean
}

export default function ImageStudioClient({ canImage, initialModels }: ImageStudioClientProps) {
  if (!canImage) {
    return (
      <div className="omni-shell flex min-h-[calc(100dvh-7rem)] items-center justify-center p-6 sm:p-8" data-section="media">
        <div className="omni-ambient-panel relative w-full max-w-md p-7 text-center">
          <div className="omni-top-hairline" aria-hidden="true" />
          <div className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-xl border border-[var(--omni-border)] bg-[var(--omni-section-accent-soft)] text-[var(--omni-section-accent)]">
            <LockClosedIcon className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="text-lg font-semibold tracking-tight text-[var(--omni-text)]">
            Image Generation Requires Access
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-[var(--omni-text-muted)]">
            An active subscription with image generation entitlement is required to use Image Studio.
          </p>
          <div className="mt-6 flex flex-col items-center gap-2.5">
            <Link href="/workspace/premium" className="w-full">
              <Button className="w-full">View Plans</Button>
            </Link>
            <Link href="/workspace/chat" className="w-full">
              <Button variant="outline" className="w-full">
                Try Chat Instead
              </Button>
            </Link>
          </div>
        </div>
      </div>
    )
  }

  return <ImageStudio models={initialModels} />
}
