'use client'

import { ArrowUpIcon } from '@heroicons/react/24/outline'

export default function ChatGenerationControls({ busy, sendDisabled, sendLabel }: {
  busy: boolean
  sendDisabled: boolean
  sendLabel: string
}) {
  const label = busy ? 'Generating reply' : sendLabel
  return (
    <button
      type="submit"
      className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-white hover:brightness-110 disabled:opacity-50"
      disabled={busy || sendDisabled}
      aria-label={label}
      title={label}
    >
      {busy || sendLabel !== 'Send'
        ? <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />
        : <ArrowUpIcon className="size-5" aria-hidden="true" />}
    </button>
  )
}
