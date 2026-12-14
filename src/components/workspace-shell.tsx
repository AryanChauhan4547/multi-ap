'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { FormEvent, KeyboardEvent, lazy, Suspense, useState } from 'react'
import { MonthlyUsageCard } from './monthly-usage-card'
import { RecentConversationRow } from '@/components/recent-conversation-row'
import { openCommandPalette } from '@/components/UniversalCommandPalette'
import { FollowText } from '@/components/motion/effects/FollowText'
import { LiquidGlass } from '@/components/motion/effects/LiquidGlass'
import { DockMagnification } from '@/components/motion/controls/DockMagnification'
import { AnimatedNumber } from '@/components/motion/app-interactions/AnimatedNumber'
import { SpringPhysicsCard } from '@/components/motion/cursor-physics/SpringPhysicsCard'
import { Cube3DTransition } from '@/components/motion/transitions/Cube3DTransition'
import { useMotion } from '@/providers/MotionProvider'
import {
  Activity,
  Archive,
  ArrowRight,
  BarChart3,
  Bot,
  CornerDownLeft,
  Crown,
  Database,
  Film,
  FolderKanban,
  Image as ImageIcon,
  MessageSquare,
  Search,
  Settings,
  Shield,
  Sparkles,
} from 'lucide-react'

const PourScroll = lazy(() => import('@/components/motion/effects/PourScroll').then((m) => ({ default: m.PourScroll })))
const PondRipple = lazy(() => import('@/components/motion/effects/PondRipple').then((m) => ({ default: m.PondRipple })))
const ProceduralMotionSurface = lazy(() =>
  import('@/components/motion/ProceduralMotionSurface').then((m) => ({ default: m.ProceduralMotionSurface })),
)
const PrismHorizonHero = lazy(() =>
  import('@/components/motion/webgl/PrismHorizonHero').then((m) => ({
    default: m.PrismHorizonHero,
  })),
)
const PromptHarmonicRibbon = lazy(() =>
  import('@/components/motion/webgl/PromptHarmonicRibbon').then((m) => ({
    default: m.PromptHarmonicRibbon,
  })),
)

type WorkspaceViewer = {
  name: string | null
  email: string | null
  role: 'USER' | 'ADMIN' | 'SUPER_ADMIN'
  isOwner: boolean
  canAccessAdmin?: boolean
  generationEnabled?: boolean
  planName?: string | null
}

type RecentConversation = {
  id: string
  title: string
  updatedAt: Date
  modelName?: string | null
}

type RecentProject = {
  id: string
  name: string
  description: string | null
  updatedAt: Date
  conversationCount: number
}

// Temporarily hide standalone AI Studio cards/tabs during Chat consolidation evaluation (code & data preserved).
const SHOW_STANDALONE_AI_STUDIO_NAV = true

type QuickMode = 'chat' | 'ai-studio' | 'research' | 'image'

export default function WorkspaceShell({
  viewer,
  conversations,
  projects = [],
}: {
  viewer: WorkspaceViewer
  conversations: RecentConversation[]
  projects?: RecentProject[]
}) {
  const router = useRouter()
  const { effectiveQuality } = useMotion()
  const isStaticMotion = effectiveQuality === 'static'
  const firstName = viewer.name ? viewer.name.split(' ')[0] : null
  const [quickPrompt, setQuickPrompt] = useState('')
  const [mode, setMode] = useState<QuickMode>('chat')
  const [isComposerFocused, setIsComposerFocused] = useState(false)
  const [headerPointerX, setHeaderPointerX] = useState<number | null>(null)
  const [heroPointer, setHeroPointer] = useState<{ x: number; y: number } | null>(null)

  const quickModes: Array<{
    id: QuickMode
    label: string
    accentClass: string
    icon: typeof MessageSquare
    disabled?: boolean
  }> = [
    { id: 'chat', label: 'Chat', accentClass: 'ds-accent-chat', icon: MessageSquare },
    ...(SHOW_STANDALONE_AI_STUDIO_NAV
      ? [{ id: 'ai-studio' as const, label: 'AI Studio', accentClass: 'ds-accent-workflows', icon: Sparkles }]
      : []),
    { id: 'research', label: 'Deep Research', accentClass: 'ds-accent-research', icon: Search },
    { id: 'image', label: 'Image Studio', accentClass: 'ds-accent-media', icon: ImageIcon },
  ]

  function targetHref(selectedMode: QuickMode, text: string): string {
    const trimmed = text.trim()
    if (selectedMode === 'ai-studio') {
      return trimmed ? `/workspace/ai-studio?prompt=${encodeURIComponent(trimmed)}` : '/workspace/ai-studio'
    }
    if (selectedMode === 'research') {
      return trimmed ? `/workspace/research?q=${encodeURIComponent(trimmed)}` : '/workspace/research'
    }
    if (selectedMode === 'image') {
      return trimmed ? `/workspace/image?prompt=${encodeURIComponent(trimmed)}` : '/workspace/image'
    }
    return trimmed ? `/workspace/chat?prompt=${encodeURIComponent(trimmed)}` : '/workspace/chat'
  }

  function submitPrompt() {
    router.push(targetHref(mode, quickPrompt))
  }

  function handleQuickSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    submitPrompt()
  }

  function handleTextareaKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey || !event.shiftKey)) {
      event.preventDefault()
      submitPrompt()
    }
  }

  const tools = [
    {
      href: '/workspace/chat',
      label: 'Chat',
      description: 'Multi-model streaming conversations, optional Prompt Engineer mode & attachments',
      accentClass: 'ds-accent-chat',
      icon: MessageSquare,
    },
    ...(SHOW_STANDALONE_AI_STUDIO_NAV
      ? [
          {
            href: '/workspace/ai-studio',
            label: 'AI Studio',
            description: 'Prompt intelligence, visual workflows, Paperclip orchestration & evaluation',
            accentClass: 'ds-accent-workflows',
            icon: Sparkles,
          },
        ]
      : []),
    {
      href: '/workspace/research',
      label: 'Deep Research',
      description: 'Web-grounded synthesis with structured citations',
      accentClass: 'ds-accent-research',
      icon: Search,
    },
    {
      href: '/workspace/media',
      label: 'Media Studio',
      description: 'Image generation and curated media search tools',
      accentClass: 'ds-accent-media',
      icon: Film,
    },
    {
      href: '/workspace/projects',
      label: 'Projects',
      description: 'Organize threads with shared instructions and context',
      accentClass: 'ds-accent-projects',
      icon: FolderKanban,
    },
    {
      href: '/workspace/knowledge',
      label: 'Knowledge Base',
      description: 'Upload documents for semantic retrieval and RAG',
      accentClass: 'ds-accent-knowledge',
      icon: Database,
    },
    {
      href: '/workspace/data-lab',
      label: 'Data Lab',
      description: 'Inspect datasets, run structured analysis, and chart outputs',
      accentClass: 'ds-accent-data-lab',
      icon: BarChart3,
    },
    {
      href: '/workspace/agents',
      label: 'Agents',
      description: 'Configure specialized assistants with scoped permissions',
      accentClass: 'ds-accent-agents',
      icon: Bot,
    },
  ]

  const secondaryUtilities = [
    { href: '/workspace/history', label: 'History', icon: Archive, accentClass: 'ds-accent-history' },
    { href: '/workspace/usage', label: 'Usage', icon: Activity, accentClass: 'ds-accent-usage' },
    { href: '/workspace/premium', label: 'Plans & Models', icon: Crown, accentClass: 'ds-accent-premium' },
    { href: '/workspace/settings', label: 'Settings', icon: Settings, accentClass: 'ds-accent-settings' },
    ...(viewer.canAccessAdmin
      ? [{ href: '/admin', label: 'Admin Panel', icon: Shield, accentClass: 'ds-accent-admin' }]
      : []),
  ]

  return (
    <div className="min-h-full bg-[var(--ds-bg)] text-[var(--ds-text)]">
      <div className="mx-auto max-w-[1160px] px-4 py-7 sm:px-6 sm:py-9 lg:px-10 lg:py-10">
        {/* Bespoke S+ Prismatic Horizon Aurora + Constellation Welcome Hero */}
        <div
          onPointerMove={(event) => {
            const rect = event.currentTarget.getBoundingClientRect()
            if (rect.width > 0 && rect.height > 0) {
              setHeroPointer({
                x: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)),
                y: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)),
              })
            }
          }}
          onPointerLeave={() => setHeroPointer(null)}
          className="relative overflow-hidden rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-5"
        >
          <Suspense fallback={null}>
            <PrismHorizonHero pointer={heroPointer} />
          </Suspense>
          <header className="relative z-10 flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0">
              <FollowText
                as="h1"
                text={firstName ? `Welcome back, ${firstName}` : 'Workspace'}
                intensity={0.55}
                className="text-[22px] font-semibold tracking-[-0.025em] text-[var(--ds-text)] sm:text-2xl"
              />
              <p className="mt-1 text-[13px] text-[var(--ds-text-2)]">
                Launch a prompt directly or open any workspace below.
                {viewer.planName ? ` · ${viewer.planName} plan` : ''}
              </p>
            </div>

            <div className="hidden items-center gap-2 md:flex">
              <LiquidGlass className="rounded-lg">
                <button
                  type="button"
                  onClick={openCommandPalette}
                  aria-label="Open Command Palette"
                  className="inline-flex h-8 cursor-pointer items-center gap-2 px-2.5 text-xs text-[var(--ds-text-2)] hover:text-[var(--ds-text)]"
                >
                  <Search className="h-3.5 w-3.5 text-[var(--ds-text-3)]" strokeWidth={1.75} aria-hidden="true" />
                  <span>Command Palette</span>
                  <kbd className="omni-kbd rounded border border-[var(--ds-line-strong)] bg-[var(--ds-panel-2)] px-1.5 py-0.5 text-[10px] text-[var(--ds-text-3)]">
                    ⌘K
                  </kbd>
                </button>
              </LiquidGlass>
            </div>
          </header>
        </div>

        {/* Raycast-Inspired Compact Command Composer */}
        <form
          onSubmit={handleQuickSubmit}
          className="mt-5 overflow-hidden rounded-lg border border-[var(--ds-line-strong)] bg-[var(--ds-panel)] shadow-[var(--ds-shadow-xs)] transition-colors duration-150 focus-within:border-[var(--ds-text-3)]"
        >
          <div
            data-motion-id="MOTION-000239"
            onPointerMove={(event) => {
              const rect = event.currentTarget.getBoundingClientRect()
              if (rect.width > 0) {
                setHeaderPointerX(Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)))
              }
            }}
            onPointerLeave={() => setHeaderPointerX(null)}
            className="relative flex h-11 items-center justify-between gap-3 overflow-hidden border-b border-[var(--ds-line)] px-3.5"
          >
            <Suspense fallback={null}>
              <PromptHarmonicRibbon
                mode={mode}
                promptLength={quickPrompt.length}
                isFocused={isComposerFocused}
                pointerX={headerPointerX}
              />
            </Suspense>
            <div className="relative z-10 flex items-center gap-2 whitespace-nowrap rounded-md bg-[var(--ds-panel)]/75 px-2 py-0.5 text-[11px] font-medium text-[var(--ds-text)] backdrop-blur-xs">
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-[var(--ds-info)]" strokeWidth={1.75} aria-hidden="true" />
              <span>Quick-Prompt Launcher</span>
            </div>
            <span className="relative z-10 shrink-0 whitespace-nowrap rounded-full border border-[var(--ds-line-strong)] bg-[var(--ds-panel)]/85 px-2.5 py-0.5 font-mono text-[10px] font-medium text-[var(--ds-text-2)] backdrop-blur-xs">
              {quickModes.find((m) => m.id === mode)?.label ?? 'Chat'}
            </span>
          </div>

          <div className="px-3.5 pt-3 pb-2">
            <textarea
              rows={2}
              value={quickPrompt}
              onChange={(event) => setQuickPrompt(event.target.value)}
              onFocus={() => setIsComposerFocused(true)}
              onBlur={() => setIsComposerFocused(false)}
              onKeyDown={handleTextareaKeyDown}
              placeholder="Ask a question, use Prompt Engineer in Chat, or start deep research…"
              aria-label="Quick launch prompt"
              className="w-full resize-none bg-transparent text-sm leading-relaxed text-[var(--ds-text)] outline-none placeholder:text-[var(--ds-text-3)]"
            />
          </div>

          <div
            data-motion-id="MOTION-000244"
            className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--ds-line)] px-3 py-2"
          >
            <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Launch mode">
              {quickModes.map((item) => {
                const Icon = item.icon
                const isActive = mode === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={item.disabled}
                    onClick={() => setMode(item.id)}
                    data-active={isActive ? 'true' : undefined}
                    className={`ds-nav-item ${item.accentClass} h-7 cursor-pointer gap-1.5 px-2.5 text-xs disabled:cursor-not-allowed disabled:opacity-40 ${
                      isStaticMotion
                        ? ''
                        : 'transition-[transform,background-color,color,box-shadow] duration-200 ease-[cubic-bezier(0.34,1.56,0.64,1)] active:scale-[0.95]'
                    } ${
                      isActive && !isStaticMotion
                        ? 'scale-[1.03] shadow-[0_2px_10px_-3px_rgba(37,99,235,0.35)] ring-1 ring-inset ring-[var(--ds-line-strong)]'
                        : ''
                    }`}
                  >
                    <Icon className="ds-nav-icon h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    <span>{item.label}</span>
                  </button>
                )
              })}
            </div>

            <div className="ml-auto flex items-center gap-2.5">
              <Cube3DTransition
                activeIndex={Math.max(0, quickModes.findIndex((m) => m.id === mode))}
                faces={quickModes.map((m) => ({
                  id: m.id,
                  content: (
                    <span className="rounded border border-[var(--ds-line)] bg-[var(--ds-panel-2)] px-2 py-0.5 text-[11px] font-medium text-[var(--ds-text-2)]">
                      Target: {m.label}
                    </span>
                  ),
                }))}
                className="hidden sm:block"
              />
              <span className="hidden text-[11px] text-[var(--ds-text-3)] sm:inline-flex sm:items-center sm:gap-1">
                <kbd className="omni-kbd rounded border border-[var(--ds-line)] bg-[var(--ds-panel-2)] px-1 py-0.5 text-[10px]">
                  ↵
                </kbd>
                <span>to launch</span>
              </span>
              <button
                type="submit"
                className={`ds-btn-primary group inline-flex h-8 cursor-pointer items-center gap-1.5 px-3 text-xs font-medium ${
                  isStaticMotion
                    ? ''
                    : 'transition-[transform,box-shadow,background-color] duration-200 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-0.5 hover:shadow-md active:translate-y-0 active:scale-[0.95]'
                }`}
              >
                <span>Launch</span>
                <CornerDownLeft
                  className={`h-3.5 w-3.5 ${
                    isStaticMotion ? '' : 'transition-transform duration-200 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:translate-x-0.5'
                  }`}
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              </button>
            </div>
          </div>
        </form>

        {/* Scroll-Driven Pour Scroll Workspace Section */}
        <section aria-labelledby="tools-heading" className="mt-8">
          <Suspense fallback={null}>
            <PourScroll intensity={0.45} className="rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)]/40 p-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 id="tools-heading" className="text-[13px] font-semibold text-[var(--ds-text)]">
                  Workspaces
                </h2>
                <span className="text-xs text-[var(--ds-text-3)]">
                  <AnimatedNumber value={tools.length} /> workspaces
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {tools.map((tool) => {
                  const Icon = tool.icon
                  return (
                    <SpringPhysicsCard key={tool.href} className="rounded-xl">
                    <Link
                      href={tool.href}
                      draggable={false}
                      className={`ds-tool-row ${tool.accentClass} group cursor-pointer px-3 py-2.5 active:scale-[0.995]`}
                    >
                      <span className="ds-tool-icon-box" aria-hidden="true">
                        <Icon className="h-[18px] w-[18px]" strokeWidth={1.75} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-medium text-[var(--ds-text)]">
                          {tool.label}
                        </p>
                        <p className="truncate text-xs text-[var(--ds-text-2)]">
                          {tool.description}
                        </p>
                      </div>
                      <ArrowRight
                        className="h-3.5 w-3.5 shrink-0 text-[var(--ds-text-3)] opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                    </Link>
                    </SpringPhysicsCard>
                  )
                })}
              </div>
            </PourScroll>
          </Suspense>
        </section>

        {/* Continue Working + Monthly Usage */}
        <section aria-labelledby="continue-heading" className="mt-8 grid gap-4 lg:grid-cols-[1.55fr_1fr]">
          <div className="space-y-4">
            {/* Recent Conversations */}
            <div id="recent-conversations" className="ds-panel overflow-hidden">
              <div className="flex items-center justify-between border-b border-[var(--ds-line)] px-4 py-3">
                <div className="flex items-center gap-2">
                  <h2 id="continue-heading" className="text-[13px] font-semibold text-[var(--ds-text)]">
                    Continue working
                  </h2>
                  {conversations.length > 0 && (
                    <span className="font-mono text-[11px] tabular-nums text-[var(--ds-text-3)]">
                      {conversations.length}
                    </span>
                  )}
                </div>
                <Link
                  href="/workspace/history"
                  className="inline-flex items-center gap-1 text-xs font-medium text-[var(--ds-text-2)] transition-colors duration-150 hover:text-[var(--ds-text)]"
                >
                  All history
                  <ArrowRight className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                </Link>
              </div>

              <div className="divide-y divide-[var(--ds-line)]">
                {conversations.length > 0 ? (
                  conversations.map((c) => <RecentConversationRow key={c.id} conversation={c} />)
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-5">
                    <div className="min-w-0">
                      <p className="text-[13px] font-medium text-[var(--ds-text)]">No recent conversations</p>
                      <p className="mt-0.5 text-xs text-[var(--ds-text-2)]">
                        Start a thread above to see your latest conversations here.
                      </p>
                    </div>
                    <Link
                      href="/workspace/chat"
                      className="ds-btn-secondary inline-flex h-8 items-center gap-1.5 px-3 text-xs font-medium"
                    >
                      New conversation
                    </Link>
                  </div>
                )}
              </div>
            </div>

            {/* Recent Projects */}
            <div className="ds-panel overflow-hidden">
              <div className="flex items-center justify-between border-b border-[var(--ds-line)] px-4 py-3">
                <div className="flex items-center gap-2">
                  <h3 className="text-[13px] font-semibold text-[var(--ds-text)]">Projects</h3>
                  {projects.length > 0 && (
                    <span className="font-mono text-[11px] tabular-nums text-[var(--ds-text-3)]">
                      {projects.length}
                    </span>
                  )}
                </div>
                <Link
                  href="/workspace/projects"
                  className="inline-flex items-center gap-1 text-xs font-medium text-[var(--ds-text-2)] transition-colors duration-150 hover:text-[var(--ds-text)]"
                >
                  Manage projects
                  <ArrowRight className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                </Link>
              </div>

              {projects.length > 0 ? (
                <div className="divide-y divide-[var(--ds-line)]">
                  {projects.map((project) => (
                    <Link
                      key={project.id}
                      href={`/workspace/projects`}
                      className="flex items-center justify-between gap-3 px-4 py-2.5 transition-colors duration-150 hover:bg-[var(--ds-hover)]"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-medium text-[var(--ds-text)]">{project.name}</p>
                        {project.description && (
                          <p className="truncate text-xs text-[var(--ds-text-2)]">{project.description}</p>
                        )}
                      </div>
                      <span className="shrink-0 font-mono text-[11px] tabular-nums text-[var(--ds-text-3)]">
                        {project.conversationCount} {project.conversationCount === 1 ? 'thread' : 'threads'}
                      </span>
                    </Link>
                  ))}
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4">
                  <p className="text-xs text-[var(--ds-text-2)]">
                    Group related threads with shared instructions and reference files.
                  </p>
                  <Link
                    href="/workspace/projects"
                    className="text-xs font-medium text-[var(--ds-text)] underline decoration-[var(--ds-line-strong)] underline-offset-4 hover:decoration-[var(--ds-text)]"
                  >
                    Create project
                  </Link>
                </div>
              )}
            </div>
          </div>

          {/* Monthly Usage Panel */}
          <MonthlyUsageCard planName={viewer.planName} />
        </section>

        {/* Interactive Water Ripple & Caustic Basin Footer Strip */}
        <footer aria-label="Workspace utilities" className="mt-8">
          <Suspense fallback={null}>
            <PondRipple
              intensity={0.95}
              className="rounded-2xl border border-sky-400/35 px-4 py-5 shadow-sm"
            >
              {!isStaticMotion && (
                <ProceduralMotionSurface
                  recipe="caustic-basin"
                  intensity={0.6}
                  className="pointer-events-none absolute inset-0 opacity-45"
                />
              )}
              <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
                <DockMagnification
                  items={secondaryUtilities.map((item) => {
                    const Icon = item.icon
                    return {
                      id: item.href,
                      label: item.label,
                      href: item.href,
                      icon: <Icon className="h-3.5 w-3.5" strokeWidth={1.75} />,
                    }
                  })}
                />
                <div className="flex items-center gap-2">
                  <span className="rounded-full border border-sky-500/30 bg-white/75 px-2.5 py-0.5 font-mono text-[10px] font-medium text-sky-900 backdrop-blur-sm dark:border-sky-400/30 dark:bg-slate-950/60 dark:text-sky-200">
                    Water Surface · Interactive
                  </span>
                  <span className="rounded-full bg-white/75 px-2.5 py-0.5 text-[11px] font-medium text-slate-800 backdrop-blur-sm dark:bg-slate-950/60 dark:text-sky-100">
                    OmniAI Studio · Developed by Aryan Chauhan
                  </span>
                </div>
              </div>
            </PondRipple>
          </Suspense>
        </footer>
      </div>
    </div>
  )
}
