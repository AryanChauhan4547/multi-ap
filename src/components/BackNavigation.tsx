'use client'

import { useRouter } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'

export function BackNavigation({
  fallbackHref = '/workspace',
  label = 'Back',
}: {
  fallbackHref?: string
  label?: string
}) {
  const router = useRouter()

  function handleBack() {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      router.back()
    } else {
      router.push(fallbackHref)
    }
  }

  return (
    <button
      type="button"
      onClick={handleBack}
      className="omni-btn-secondary inline-flex h-8 items-center gap-1.5 px-3 text-xs"
      aria-label={label}
    >
      <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
      <span>{label}</span>
    </button>
  )
}
