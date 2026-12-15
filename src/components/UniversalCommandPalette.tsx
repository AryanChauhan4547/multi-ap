'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  Activity,
  Archive,
  ArrowRight,
  BarChart3,
  Bot,
  Command,
  Crown,
  Database,
  Film,
  FolderKanban,
  Image as ImageIcon,
  LayoutGrid,
  MessageSquare,
  Moon,
  Search,
  Settings,
  Shield,
  Sparkles,
  Sun,
  Video,
  Workflow,
  X,
} from 'lucide-react'
import { useTheme } from '@/hooks/use-theme'
import { LiquidGlass } from '@/components/motion/effects/LiquidGlass'
import { FlashlightMode } from '@/components/motion/effects/FlashlightMode'
import { CommandPaletteReveal } from '@/components/motion/controls/CommandPaletteReveal'
import { usePresenceState } from '@/lib/motion/presence'
import { useMotion } from '@/providers/MotionProvider'

export const COMMAND_PALETTE_OPEN_EVENT = 'omni:open-command-palette'

export function openCommandPalette() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(COMMAND_PALETTE_OPEN_EVENT))
  }
}

interface PaletteItem {
  id: string
  type: string
  title: string
  subtitle: string
  keywords?: string
  href?: string
  sectionKey?: string
  adminOnly?: boolean
  run?: () => void
}

const STATIC_ACTIONS: PaletteItem[] = [
  {
    id: 'nav-overview',
    type: 'Workspace',
    title: 'Workspace Overview',
    subtitle: 'Command launchpad, recent conversations & monthly usage',
    keywords: 'home dashboard overview start',
    href: '/workspace',
    sectionKey: 'overview',
  },
  {
    id: 'nav-chat',
    type: 'Workspace',
    title: 'Chat',
    subtitle: 'Conversations, Model Router, Memory & Verification',
    keywords: 'chat messages assistant prompt stream',
    href: '/workspace/chat',
    sectionKey: 'chat',
  },
  {
    id: 'nav-compare',
    type: 'Workspace',
    title: 'Compare Models',
    subtitle: 'Side-by-side multi-model prompt benchmarks & consensus synthesis',
    keywords: 'compare models versus arena side by side benchmark consensus',
    href: '/workspace/compare',
    sectionKey: 'compare',
  },
  {
    id: 'nav-ai-studio',
    type: 'Workspace',
    title: 'AI Studio',
    subtitle: 'Prompt intelligence, visual workflows, Paperclip orchestration & evaluation',
    keywords: 'ai studio prompt enhance optimize debug workflows automation paperclip evaluate',
    href: '/workspace/ai-studio',
    sectionKey: 'workflows',
  },
  {
    id: 'nav-ai-studio-workflows',
    type: 'Workspace',
    title: 'AI Studio · Workflows',
    subtitle: 'Visual node automation canvas, variables, approval gates & execution history',
    keywords: 'workflows automation pipeline canvas nodes steps',
    href: '/workspace/ai-studio?tab=workflows',
    sectionKey: 'workflows',
  },
  {
    id: 'nav-ai-studio-orchestration',
    type: 'Workspace',
    title: 'AI Studio · Paperclip Orchestration',
    subtitle: 'Connected Paperclip organizations, agents, tasks & permissions',
    keywords: 'paperclip orchestration agents tasks governance',
    href: '/workspace/ai-studio?tab=orchestration',
    sectionKey: 'agents',
  },
  {
    id: 'nav-research',
    type: 'Workspace',
    title: 'Deep Research',
    subtitle: 'Multi-step cited synthesis & browser research agent',
    keywords: 'research search sources citations web',
    href: '/workspace/research',
    sectionKey: 'research',
  },
  {
    id: 'nav-media',
    type: 'Media',
    title: 'Media Studio',
    subtitle: 'Image generation, image search & studio tools',
    keywords: 'media studio visual generate',
    href: '/workspace/media',
    sectionKey: 'media',
  },
  {
    id: 'nav-media-image-search',
    type: 'Media',
    title: 'Media Studio · Image Search',
    subtitle: 'Search curated public image sources',
    keywords: 'image search photos gallery media',
    href: '/workspace/media?tab=image-search',
    sectionKey: 'media',
  },
  {
    id: 'nav-media-video-search',
    type: 'Media',
    title: 'Media Studio · Video Search',
    subtitle: 'Admin & owner video catalog search',
    keywords: 'video search catalog media',
    href: '/workspace/media?tab=video-search',
    sectionKey: 'media',
    adminOnly: true,
  },
  {
    id: 'nav-media-intelligence',
    type: 'Media',
    title: 'Media Intelligence',
    subtitle: 'Audio & video transcript analysis and search',
    keywords: 'transcript audio video intelligence summarize',
    href: '/workspace/media/intelligence',
    sectionKey: 'media',
  },
  {
    id: 'nav-image',
    type: 'Media',
    title: 'Image Studio & Brand Kit',
    subtitle: 'Local Z-Image Turbo, upscaling, resize & assets',
    keywords: 'image studio generation brand kit z-image',
    href: '/workspace/image',
    sectionKey: 'media',
  },
  {
    id: 'nav-projects',
    type: 'Projects & Data',
    title: 'Projects & OMNI Canvas',
    subtitle: 'Connected artifact graph, instructions & Time Machine',
    keywords: 'projects canvas folders instructions',
    href: '/workspace/projects',
    sectionKey: 'projects',
  },
  {
    id: 'nav-knowledge',
    type: 'Projects & Data',
    title: 'Knowledge Base',
    subtitle: 'Hybrid RAG collections & web importer',
    keywords: 'knowledge base rag documents vectors citations',
    href: '/workspace/knowledge',
    sectionKey: 'knowledge',
  },
  {
    id: 'nav-datalab',
    type: 'Projects & Data',
    title: 'Data Lab',
    subtitle: 'CSV/TSV/JSON profiler, transforms & SVG charts',
    keywords: 'data lab csv json charts profiler analytics',
    href: '/workspace/data-lab',
    sectionKey: 'data-lab',
  },
  {
    id: 'nav-agents',
    type: 'Projects & Data',
    title: 'Agents',
    subtitle: 'Custom personas & bounded system instructions',
    keywords: 'agents personas assistants prompts',
    href: '/workspace/agents',
    sectionKey: 'agents',
  },
  {
    id: 'nav-history',
    type: 'Activity',
    title: 'History',
    subtitle: 'Search, pin, archive & manage conversation threads',
    keywords: 'history conversations archive threads',
    href: '/workspace/history',
    sectionKey: 'history',
  },
  {
    id: 'nav-usage',
    type: 'Activity',
    title: 'Usage & Command Center',
    subtitle: 'Live telemetry, jobs, MCP hub & cost estimator',
    keywords: 'usage tokens credits cost telemetry jobs',
    href: '/workspace/usage',
    sectionKey: 'usage',
  },
  {
    id: 'nav-premium',
    type: 'Account',
    title: 'Plans & Models',
    subtitle: 'Subscription tiers, entitlements & model directory',
    keywords: 'plans models subscription billing pricing',
    href: '/workspace/premium',
    sectionKey: 'premium',
  },
  {
    id: 'nav-settings',
    type: 'Account',
    title: 'Settings',
    subtitle: 'Account security, BYOK keys, memory & passkeys',
    keywords: 'settings security memory passkeys api keys',
    href: '/workspace/settings',
    sectionKey: 'settings',
  },
  {
    id: 'nav-admin',
    type: 'Admin',
    title: 'Admin Panel',
    subtitle: 'Platform governance, users, providers & audit logs',
    keywords: 'admin control panel rbac users providers audit',
    href: '/admin',
    sectionKey: 'admin',
    adminOnly: true,
  },
]

function itemSectionKey(item: PaletteItem): string {
  if (item.sectionKey) return item.sectionKey
  if (item.id.startsWith('chat-')) return 'chat'
  if (item.id.startsWith('project-')) return 'projects'
  if (item.id.startsWith('kb-')) return 'knowledge'
  if (item.id.startsWith('agent-')) return 'agents'
  if (item.id.startsWith('job-')) return 'usage'
  return 'overview'
}

function itemIcon(id: string) {
  if (id === 'nav-overview') return LayoutGrid
  if (id === 'nav-chat' || id.startsWith('chat-')) return MessageSquare
  if (id === 'nav-ai-studio') return Sparkles
  if (id === 'nav-ai-studio-workflows') return Workflow
  if (id === 'nav-ai-studio-orchestration') return Bot
  if (id === 'nav-research') return Search
  if (id === 'nav-media') return Film
  if (id === 'nav-media-video-search') return Video
  if (id === 'nav-media-image-search' || id === 'nav-image' || id === 'nav-media-intelligence') return ImageIcon
  if (id === 'nav-projects' || id.startsWith('project-')) return FolderKanban
  if (id === 'nav-knowledge' || id.startsWith('kb-')) return Database
  if (id === 'nav-datalab') return BarChart3
  if (id === 'nav-agents' || id.startsWith('agent-')) return Bot
  if (id === 'nav-history') return Archive
  if (id === 'nav-usage' || id.startsWith('job-')) return Activity
  if (id === 'nav-premium') return Crown
  if (id === 'nav-settings') return Settings
  if (id === 'nav-admin') return Shield
  return Sparkles
}

export function UniversalCommandPalette({
  isAdminOrOwner = false,
  showTrigger = true,
}: {
  isAdminOrOwner?: boolean
  showTrigger?: boolean
}) {
  const router = useRouter()
  const { theme, toggleTheme } = useTheme()
  const { effectiveQuality } = useMotion()
  const [open, setOpen] = useState(false)
  const presence = usePresenceState(open, 200)
  const [query, setQuery] = useState('')
  const [remoteResults, setRemoteResults] = useState<PaletteItem[]>([])
  const [activeIndex, setActiveIndex] = useState(0)
  const [highlightStyle, setHighlightStyle] = useState<{ top: number; height: number; visible: boolean }>({
    top: 0,
    height: 44,
    visible: false,
  })
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  function closePalette() {
    setOpen(false)
    setQuery('')
    setRemoteResults([])
    setActiveIndex(0)
  }

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen((prev) => {
          if (prev) {
            setQuery('')
            setRemoteResults([])
            setActiveIndex(0)
            return false
          }
          return true
        })
      } else if (e.key === 'Escape') {
        setOpen(false)
        setQuery('')
        setRemoteResults([])
        setActiveIndex(0)
      }
    }

    function onOpenEvent() {
      setActiveIndex(0)
      setOpen(true)
    }

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener(COMMAND_PALETTE_OPEN_EVENT, onOpenEvent)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener(COMMAND_PALETTE_OPEN_EVENT, onOpenEvent)
    }
  }, [])

  useEffect(() => {
    if (open) {
      const id = window.setTimeout(() => inputRef.current?.focus(), 10)
      return () => window.clearTimeout(id)
    }
  }, [open])

  useEffect(() => {
    const clean = query.trim()
    if (!open || clean.length < 2) {
      return
    }
    const controller = new AbortController()
    const timer = setTimeout(() => {
      fetch(`/api/search/workspace?q=${encodeURIComponent(clean)}`, { signal: controller.signal })
        .then((r) => (r.ok ? r.json() : { results: [] }))
        .then((d) => {
          if (Array.isArray(d.results)) setRemoteResults(d.results)
        })
        .catch(() => {})
    }, 150)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [open, query])

  const items = useMemo(() => {
    const q = query.trim().toLowerCase()
    const themeAction: PaletteItem = {
      id: 'act-theme',
      type: 'Action',
      title: theme === 'dark' ? 'Switch to Light Appearance' : 'Switch to Dark Appearance',
      subtitle: 'Toggle Studio color theme immediately',
      keywords: 'theme dark light appearance mode',
      run: () => toggleTheme(),
    }
    const visibleStatic = STATIC_ACTIONS.filter((item) => !item.adminOnly || isAdminOrOwner)
    const base = [...visibleStatic, themeAction].filter(
      (i) =>
        !q ||
        i.title.toLowerCase().includes(q) ||
        i.subtitle.toLowerCase().includes(q) ||
        i.type.toLowerCase().includes(q) ||
        (i.keywords?.toLowerCase().includes(q) ?? false),
    )
    return q.length >= 2 ? [...remoteResults, ...base].slice(0, 20) : base
  }, [query, remoteResults, toggleTheme, theme, isAdminOrOwner])

  const clampedIndex = items.length === 0 ? 0 : Math.min(activeIndex, items.length - 1)

  useEffect(() => {
    if (!presence.rendered || !listRef.current) return
    const raf = window.requestAnimationFrame(() => {
      const list = listRef.current
      if (!list) return
      const activeEl = list.querySelector<HTMLElement>(`[data-palette-index="${clampedIndex}"]`)
      if (!activeEl) {
        setHighlightStyle((prev) => (prev.visible ? { ...prev, visible: false } : prev))
        return
      }
      activeEl.scrollIntoView({ block: 'nearest' })
      setHighlightStyle({
        top: activeEl.offsetTop,
        height: activeEl.offsetHeight,
        visible: true,
      })
    })
    return () => window.cancelAnimationFrame(raf)
  }, [clampedIndex, items.length, presence.rendered])

  function executeItem(item: PaletteItem | undefined) {
    if (!item) return
    closePalette()
    if (item.run) item.run()
    else if (item.href) router.push(item.href)
  }

  return (
    <>
      {showTrigger && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open Universal Command Palette"
          className="flex w-full items-center justify-between gap-2 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-canvas)] px-2.5 py-2 text-xs text-[var(--omni-text-muted)] transition-colors hover:border-[var(--omni-border-strong)] hover:text-[var(--omni-text)]"
        >
          <span className="inline-flex items-center gap-2 truncate">
            <Search className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">Command Palette…</span>
          </span>
          <kbd className="omni-kbd shrink-0">⌘K</kbd>
        </button>
      )}

      {presence.rendered && (
        <div
          data-motion-id="MOTION-0116"
          data-state={presence.phase}
          className={`fixed inset-0 z-50 flex items-start justify-center p-4 pt-[12vh] transition-all duration-200 ${
            presence.phase === 'entered'
              ? 'bg-black/55 opacity-100 backdrop-blur-[6px]'
              : 'bg-black/0 opacity-0 backdrop-blur-0'
          }`}
          role="dialog"
          aria-modal="true"
          aria-label="Universal Command Palette"
          onClick={(e) => {
            if (e.target === e.currentTarget) closePalette()
          }}
        >
          <CommandPaletteReveal phase={presence.phase} className="w-full max-w-xl">
          <LiquidGlass
            className="relative w-full overflow-hidden rounded-xl shadow-2xl"
          >
            <FlashlightMode variant="chrome" radiusPx={240}>
            <div
              data-motion-id="MOTION-000441"
              data-motion-tier="S+"
              className="relative z-10 border-b border-[var(--ds-line)] px-3.5 py-2.5"
            >
              <div className="flex items-center gap-2.5">
                <Command className="h-4 w-4 shrink-0 text-[var(--ds-text-3)]" strokeWidth={1.75} aria-hidden="true" />
                <input
                  ref={inputRef}
                  value={query}
                  onChange={(e) => {
                    const val = e.target.value
                    setQuery(val)
                    if (val.trim().length < 2) setRemoteResults([])
                    setActiveIndex(0)
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowDown') {
                      e.preventDefault()
                      setActiveIndex((i) => (items.length === 0 ? 0 : Math.min(items.length - 1, i + 1)))
                    } else if (e.key === 'ArrowUp') {
                      e.preventDefault()
                      setActiveIndex((i) => Math.max(0, i - 1))
                    } else if (e.key === 'Enter') {
                      e.preventDefault()
                      executeItem(items[clampedIndex])
                    } else if (e.key === 'Escape') {
                      e.preventDefault()
                      closePalette()
                    }
                  }}
                  placeholder="Jump to workspace, search projects, chats, knowledge bases…"
                  className="flex-1 bg-transparent py-1 text-sm text-[var(--ds-text)] outline-none placeholder:text-[var(--ds-text-3)]"
                />
                <button
                  type="button"
                  onClick={closePalette}
                  aria-label="Close palette"
                  className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-[var(--ds-text-3)] transition-colors hover:bg-[var(--ds-hover)] hover:text-[var(--ds-text)]"
                >
                  <X className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </div>
            </div>

            <div
              ref={listRef}
              role="listbox"
              aria-label="Command palette results"
              className="omni-scrollbar-subtle relative max-h-[22rem] space-y-0.5 overflow-y-auto p-1.5"
            >
              {/* MOTION-0118: Elastic sliding active-row highlight pill */}
              {highlightStyle.visible && items.length > 0 && (
                <div
                  aria-hidden="true"
                  data-motion-id="MOTION-0118"
                  style={{
                    transform: `translate3d(0, ${highlightStyle.top}px, 0)`,
                    height: `${highlightStyle.height}px`,
                    transition:
                      effectiveQuality === 'static'
                        ? 'none'
                        : 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1), height 180ms ease',
                  }}
                  className="pointer-events-none absolute inset-x-1.5 top-0 z-0 rounded-lg border border-[var(--ds-line-strong)]/70 bg-[var(--ds-hover)]"
                />
              )}
              {items.length === 0 ? (
                <p className="px-4 py-8 text-center text-xs text-[var(--ds-text-3)]">
                  No matching commands or workspace artifacts found.
                </p>
              ) : (
                items.map((item, idx) => {
                  const isActive = idx === clampedIndex
                  const sectionKey = itemSectionKey(item)
                  const Icon =
                    item.id === 'act-theme'
                      ? theme === 'dark'
                        ? Sun
                        : Moon
                      : itemIcon(item.id)

                  return (
                    <button
                      key={item.id}
                      data-palette-index={idx}
                      data-motion-id={idx === 0 ? 'MOTION-0119' : undefined}
                      role="option"
                      aria-selected={isActive}
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => executeItem(item)}
                      style={
                        effectiveQuality !== 'static' && presence.phase !== 'exiting' && idx < 10
                          ? {
                              animation: `omniPaletteRowIn 200ms cubic-bezier(0.16, 1, 0.3, 1) ${idx * 18}ms both`,
                            }
                          : undefined
                      }
                      className={`ds-accent-${sectionKey} group relative z-10 flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left text-xs transition-colors duration-150 ${
                        isActive
                          ? 'text-[var(--ds-text)]'
                          : 'bg-transparent text-[var(--ds-text-2)] hover:text-[var(--ds-text)]'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md border transition-colors duration-150 ${
                            isActive
                              ? 'border-[var(--ds-acc-border,var(--ds-line-strong))] bg-[var(--ds-acc-soft,var(--ds-panel-2))] text-[var(--ds-acc,var(--ds-text))]'
                              : 'border-[var(--ds-line)] bg-[var(--ds-panel-2)] text-[var(--ds-text-3)]'
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <div className="truncate font-medium text-[var(--ds-text)]">{item.title}</div>
                          <p className="truncate text-[11px] text-[var(--ds-text-3)]">{item.subtitle}</p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="rounded border border-[var(--ds-line)] bg-[var(--ds-panel-2)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--ds-text-2)]">
                          {item.type}
                        </span>
                        <ArrowRight
                          className={`h-3.5 w-3.5 transition-opacity duration-150 ${
                            isActive ? 'text-[var(--ds-acc,var(--ds-text))] opacity-100' : 'opacity-0'
                          }`}
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                      </div>
                    </button>
                  )
                })
              )}
            </div>

            <div className="flex items-center justify-between border-t border-[var(--ds-line)] bg-[var(--ds-panel-2)]/60 px-3.5 py-2 text-[11px] text-[var(--ds-text-3)]">
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1">
                  <kbd className="omni-kbd rounded border border-[var(--ds-line-strong)] bg-[var(--ds-panel)] px-1 py-0.5 text-[10px] text-[var(--ds-text-2)]">↑</kbd>
                  <kbd className="omni-kbd rounded border border-[var(--ds-line-strong)] bg-[var(--ds-panel)] px-1 py-0.5 text-[10px] text-[var(--ds-text-2)]">↓</kbd>
                  Navigate
                </span>
                <span className="inline-flex items-center gap-1">
                  <kbd className="omni-kbd rounded border border-[var(--ds-line-strong)] bg-[var(--ds-panel)] px-1 py-0.5 text-[10px] text-[var(--ds-text-2)]">↵</kbd>
                  Open
                </span>
              </div>
              <span className="inline-flex items-center gap-1">
                <kbd className="omni-kbd rounded border border-[var(--ds-line-strong)] bg-[var(--ds-panel)] px-1 py-0.5 text-[10px] text-[var(--ds-text-2)]">Esc</kbd>
                Close
              </span>
            </div>
            </FlashlightMode>
          </LiquidGlass>
          </CommandPaletteReveal>
        </div>
      )}
    </>
  )
}
