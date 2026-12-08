'use client'

import { useEffect, useRef } from 'react'
import Link from 'next/link'
import { Film, Image as ImageIcon, Lock, Search } from 'lucide-react'
import { useMotion } from '@/providers/MotionProvider'

export type MediaTab = 'video-search' | 'image-gen' | 'image-search'

interface MediaStudioTabsProps {
  activeTab: MediaTab
  canImage: boolean
  canImageSearch: boolean
  canVideoSearch?: boolean
}

export function MediaStudioTabs({
  activeTab,
  canImage,
  canImageSearch,
  canVideoSearch = true,
}: MediaStudioTabsProps) {
  const { effectiveQuality } = useMotion()
  const isStatic = effectiveQuality === 'static'
  const trackRef = useRef<HTMLDivElement>(null)
  const pillRef = useRef<HTMLSpanElement>(null)
  const itemRefs = useRef<Record<string, HTMLAnchorElement | null>>({})

  const tabConfig = [
    { id: 'image-gen' as MediaTab, label: 'Image Studio', icon: ImageIcon, canAccess: canImage, visible: true },
    { id: 'video-search' as MediaTab, label: '18+ Video Search', icon: Film, canAccess: canVideoSearch, visible: canVideoSearch },
    { id: 'image-search' as MediaTab, label: 'Image Search', icon: Search, canAccess: canImageSearch, visible: true },
  ].filter((tab) => tab.visible)

  useEffect(() => {
    const updatePill = () => {
      const pill = pillRef.current
      const activeEl = itemRefs.current[activeTab]
      if (!pill || !activeEl) return
      pill.style.width = `${activeEl.offsetWidth}px`
      pill.style.transform = `translate3d(${activeEl.offsetLeft}px, 0, 0)`
      pill.style.opacity = '1'
    }
    updatePill()
    window.addEventListener('resize', updatePill, { passive: true })
    return () => window.removeEventListener('resize', updatePill)
  }, [activeTab, canVideoSearch])

  return (
    <div className="border-b border-[var(--omni-border)] bg-[var(--omni-surface)]">
      <nav
        data-motion-id="MOTION-000415"
        data-motion-tier="S"
        className="mx-auto flex max-w-[1440px] items-center gap-2 overflow-x-auto px-4 py-2 sm:px-6"
        aria-label="Media Studio tabs"
      >
        <div
          ref={trackRef}
          data-motion-id="MOTION-000176"
          className="relative inline-flex items-center gap-1 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)] p-1"
        >
          <span
            ref={pillRef}
            data-motion-id="MOTION-000416"
            data-motion-tier="S+"
            aria-hidden="true"
            style={{ opacity: 0 }}
            className={`pointer-events-none absolute inset-y-1 left-0 rounded-lg bg-[var(--omni-surface)] shadow-[var(--omni-shadow-xs)] ring-1 ring-inset ring-[var(--omni-border-strong)] ${
              isStatic
                ? ''
                : 'transition-[transform,width,opacity] duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)]'
            }`}
          />
          {tabConfig.map((tab) => {
            const Icon = tab.icon
            const isActive = activeTab === tab.id
            return (
              <Link
                key={tab.id}
                ref={(el) => {
                  itemRefs.current[tab.id] = el
                }}
                href={`/workspace/media?tab=${tab.id}`}
                scroll={false}
                aria-current={isActive ? 'page' : undefined}
                className={`relative z-10 inline-flex items-center gap-2 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--omni-ring)] ${
                  isActive
                    ? 'text-[var(--omni-text)]'
                    : tab.canAccess
                      ? 'text-[var(--omni-text-muted)] hover:bg-[var(--omni-surface)]/40 hover:text-[var(--omni-text)]'
                      : 'text-[var(--omni-text-subtle)] opacity-60'
                }`}
                title={!tab.canAccess ? 'Requires active subscription with appropriate entitlement' : undefined}
              >
                <Icon
                  className={`h-3.5 w-3.5 shrink-0 ${isActive ? 'text-[var(--omni-accent)]' : ''}`}
                  aria-hidden="true"
                />
                <span>{tab.label}</span>
                {!tab.canAccess && <Lock className="h-3 w-3" aria-hidden="true" />}
              </Link>
            )
          })}
        </div>
      </nav>
    </div>
  )
}
