'use client'

import type { ReactNode } from 'react'
import Link from 'next/link'
import { ArrowLeft, History, Plus } from 'lucide-react'
import { UsageRings } from '@/components/usage-rings'
import type { QuotaModelInput } from '@/lib/model-quota-registry'

interface ChatHeaderProps {
  usageRefreshKey?: unknown
  selectedModel?: QuotaModelInput | null
  allModels?: QuotaModelInput[]
  isAuto?: boolean
  onNewChat: () => void
  title?: string
  projectSwitcher?: ReactNode
  savedOpen?: boolean
  onToggleSaved?: () => void
}

export function ChatHeader({
  usageRefreshKey,
  selectedModel = null,
  allModels = [],
  isAuto = false,
  onNewChat,
  title = 'New chat',
  projectSwitcher,
  savedOpen = false,
  onToggleSaved,
}: ChatHeaderProps) {
  return (
    <header
      data-motion-id="MOTION-000277"
      className="sticky top-0 z-20 flex h-13 shrink-0 items-center justify-between gap-2 border-b border-[var(--ds-line)] bg-[var(--ds-bg)]/85 px-3 backdrop-blur-md transition-[background-color,border-color] duration-200 sm:px-6"
    >
      <div className="flex min-w-0 items-center gap-2 sm:gap-3">
        <Link
          href="/workspace"
          className="group inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-[var(--ds-text-2)] transition-[transform,background-color,color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[var(--ds-hover)] hover:text-[var(--ds-text)] active:scale-[0.97]"
        >
          <ArrowLeft className="h-3.5 w-3.5 transition-transform duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-x-0.5" strokeWidth={1.75} aria-hidden="true" />
          <span className="hidden sm:inline">Overview</span>
        </Link>
        <span className="h-4 w-px shrink-0 bg-[var(--ds-line)]" aria-hidden="true" />
        <h1 className="max-w-[160px] truncate text-sm font-semibold tracking-tight text-[var(--ds-text)] sm:max-w-xs">
          {title}
        </h1>
        {projectSwitcher && (
          <div className="hidden items-center gap-2 pl-1 md:flex">
            <span className="h-4 w-px shrink-0 bg-[var(--ds-line)]" aria-hidden="true" />
            {projectSwitcher}
          </div>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        <UsageRings
          mode="chat"
          selectedModel={selectedModel}
          allModels={allModels}
          isAuto={isAuto}
          refreshKey={usageRefreshKey}
        />
        {onToggleSaved && (
          <button
            type="button"
            onClick={onToggleSaved}
            aria-expanded={savedOpen}
            className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-[transform,background-color,border-color,color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 active:scale-[0.97] ${
              savedOpen
                ? 'border-[var(--ds-line-strong)] bg-[var(--ds-active)] text-[var(--ds-text)]'
                : 'border-[var(--ds-line)] bg-[var(--ds-panel)] text-[var(--ds-text-2)] hover:border-[var(--ds-line-strong)] hover:text-[var(--ds-text)]'
            }`}
          >
            <History className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span className="hidden sm:inline">Saved</span>
          </button>
        )}
        <button
          type="button"
          onClick={onNewChat}
          className="ds-btn-secondary inline-flex h-8 cursor-pointer items-center gap-1.5 px-2.5 text-xs font-medium transition-[transform,box-shadow] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 active:scale-[0.97] sm:px-3"
        >
          <Plus className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          <span>New chat</span>
        </button>
      </div>
    </header>
  )
}
