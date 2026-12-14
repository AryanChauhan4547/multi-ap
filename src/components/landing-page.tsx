'use client'

import { Suspense, lazy, useMemo, useState } from 'react'
import Link from 'next/link'
import { useTheme } from '@/hooks/use-theme'
import { useMotion } from '@/providers/MotionProvider'
import { OmniBrand } from '@/components/omni-logo'
import {
  ACTIVE_TARGET_FAMILIES,
  ACTIVE_WORKSPACE_TARGETS,
  compilePrompt,
  TARGET_FAMILY_LABELS,
  WORKSPACE_LABELS,
  type PromptTargetFamily,
  type PromptWorkspaceTarget,
} from '@/lib/prompt-intelligence'
import { FollowText } from '@/components/motion/effects/FollowText'
import { LiquidGlass } from '@/components/motion/effects/LiquidGlass'
import { FlashlightMode } from '@/components/motion/effects/FlashlightMode'
import { MorphingMenuIcon } from '@/components/motion/controls/MorphingMenuIcon'
import { ExpandingNavigation } from '@/components/motion/controls/ExpandingNavigation'
import { DockMagnification } from '@/components/motion/controls/DockMagnification'
import { RollingText } from '@/components/motion/typography/RollingText'
import { MaskedTextReveal } from '@/components/motion/typography/MaskedTextReveal'
import { TextScramble } from '@/components/motion/typography/TextScramble'
import { MagneticButton } from '@/components/motion/cursor-physics/MagneticButton'
import { SpringPhysicsCard } from '@/components/motion/cursor-physics/SpringPhysicsCard'
import { CursorMomentumTilt } from '@/components/motion/cursor-physics/CursorMomentumTilt'
import { Cube3DTransition } from '@/components/motion/transitions/Cube3DTransition'
import { LiquidMorphTransition } from '@/components/motion/transitions/LiquidMorphTransition'
import {
  ArrowRight,
  BarChart3,
  Bot,
  Database,
  Film,
  FolderKanban,
  Lock,
  MessageSquare,
  Moon,
  Search,
  ShieldCheck,
  Sparkles,
  Sun,
} from 'lucide-react'

const LazySilkPage = lazy(() =>
  import('@/components/motion/effects/SilkPage').then((m) => ({ default: m.SilkPage })),
)
const LazyOmniModelConstellationHero = lazy(() =>
  import('@/components/motion/webgl/OmniModelConstellationHero').then((m) => ({
    default: m.OmniModelConstellationHero,
  })),
)
const LazyFluidShaderDistortion = lazy(() =>
  import('@/components/motion/webgl/FluidShaderDistortion').then((m) => ({
    default: m.FluidShaderDistortion,
  })),
)
const LazyPourScroll = lazy(() =>
  import('@/components/motion/effects/PourScroll').then((m) => ({ default: m.PourScroll })),
)
const LazyScrollSvgDraw = lazy(() =>
  import('@/components/motion/scroll/ScrollSvgDraw').then((m) => ({ default: m.ScrollSvgDraw })),
)
const LazyCurtainReveal = lazy(() =>
  import('@/components/motion/transitions/CurtainReveal').then((m) => ({ default: m.CurtainReveal })),
)
const LazyProceduralFabricWaves = lazy(() =>
  import('@/components/motion/webgl/ProceduralFabricWaves').then((m) => ({
    default: m.ProceduralFabricWaves,
  })),
)
const LazyChromaticPrismSpectrum = lazy(() =>
  import('@/components/motion/webgl/ChromaticPrismSpectrum').then((m) => ({
    default: m.ChromaticPrismSpectrum,
  })),
)
const LazyPhotoTrail = lazy(() =>
  import('@/components/motion/effects/PhotoTrail').then((m) => ({ default: m.PhotoTrail })),
)
const LazyCardStack3D = lazy(() =>
  import('@/components/motion/scroll/CardStack3D').then((m) => ({ default: m.CardStack3D })),
)
const LazyParticleAttraction = lazy(() =>
  import('@/components/motion/cursor-physics/ParticleAttraction').then((m) => ({
    default: m.ParticleAttraction,
  })),
)

interface WorkspacePillar {
  id: string
  index: string
  title: string
  summary: string
  href: string
  icon: typeof MessageSquare
  bullets: readonly string[]
}

const PLATFORM_PILLARS: readonly WorkspacePillar[] = [
  {
    id: 'chat',
    index: '01',
    title: 'Multi-Model Chat',
    summary: 'Stream across configured OpenAI, Anthropic, Google Gemini, and local Ollama models in one clean workspace.',
    href: '/workspace/chat',
    icon: MessageSquare,
    bullets: ['Streaming responses & file attachments', 'Auto-route or explicit model selection', 'Private workspace conversation history'],
  },
  {
    id: 'ai-studio',
    index: '02',
    title: 'AI Studio',
    summary: 'Optimize prompts automatically, build visual workflows, and evaluate structured instructions side by side.',
    href: '/workspace/ai-studio',
    icon: Sparkles,
    bullets: ['Deterministic prompt compiler & debugger', 'Visual drag-and-drop workflow canvas', 'Read-only Paperclip orchestration sync'],
  },
  {
    id: 'research',
    index: '03',
    title: 'Deep Research',
    summary: 'Turn a focused question into structured research plans, multi-source citations, and clean reports.',
    href: '/workspace/research',
    icon: Search,
    bullets: ['Question strategist & source filters', 'Structured citation tracking', 'Markdown, JSON, CSV, and DOCX export'],
  },
  {
    id: 'media',
    index: '04',
    title: 'Media Studio',
    summary: 'Generate images with guided prompts and explore curated visual discovery inside separated studio tabs.',
    href: '/workspace/media',
    icon: Film,
    bullets: ['Guided style & aspect ratio presets', 'Full-screen image viewer & inspection', 'Isolated protected media boundaries'],
  },
  {
    id: 'intelligence',
    index: '05',
    title: 'Projects & Knowledge',
    summary: 'Organize threads into projects, index private documents for RAG, and analyze structured tables in Data Lab.',
    href: '/workspace/projects',
    icon: Database,
    bullets: ['Project instructions & OMNI Canvas', 'Private RAG document collections', 'CSV/XLSX SQL & chart analysis'],
  },
]

const SECURITY_ITEMS = [
  {
    title: 'Isolated Accounts & Passkeys',
    detail: 'Email verification, Auth.js session versioning, WebAuthn passkeys, and role-based admin controls.',
    icon: ShieldCheck,
  },
  {
    title: 'Encrypted Provider Credentials',
    detail: 'API keys stay server-side with strict same-origin guards and zero client secret exposure.',
    icon: Lock,
  },
  {
    title: 'Transparent Usage & Plans',
    detail: 'Live token metering, clear monthly allowances, and instant guest trial without account creation.',
    icon: Sparkles,
  },
] as const

const FALLBACK_WORKSPACES: readonly PromptWorkspaceTarget[] = ['chat', 'research', 'image']
const FALLBACK_FAMILIES: readonly PromptTargetFamily[] = ['general', 'openai', 'anthropic', 'gemini', 'local-ollama']

export default function LandingPage() {
  const { theme, toggleTheme } = useTheme()
  const { effectiveQuality } = useMotion()
  const isDark = theme === 'dark'

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [activePillarId, setActivePillarId] = useState<string>(PLATFORM_PILLARS[0].id)
  const [demoInput, setDemoInput] = useState('Research renewable energy grid storage breakthroughs for 2026')
  const [demoWorkspace, setDemoWorkspace] = useState<PromptWorkspaceTarget>('research')
  const [demoFamily, setDemoFamily] = useState<PromptTargetFamily>('general')

  const activePillarIndex = Math.max(
    0,
    PLATFORM_PILLARS.findIndex((p) => p.id === activePillarId),
  )
  const activePillar = PLATFORM_PILLARS[activePillarIndex] ?? PLATFORM_PILLARS[0]

  const workspaceOptions = ACTIVE_WORKSPACE_TARGETS?.length ? ACTIVE_WORKSPACE_TARGETS : FALLBACK_WORKSPACES
  const familyOptions = ACTIVE_TARGET_FAMILIES?.length ? ACTIVE_TARGET_FAMILIES : FALLBACK_FAMILIES

  const compiled = useMemo(
    () =>
      compilePrompt({
        prompt: demoInput,
        workspace: demoWorkspace,
        targetFamily: demoFamily,
      }),
    [demoFamily, demoInput, demoWorkspace],
  )

  const cubeFaces = useMemo(
    () =>
      PLATFORM_PILLARS.map((pillar) => {
        const Icon = pillar.icon
        return {
          id: pillar.id,
          content: (
            <div className="flex h-full flex-col justify-between rounded-2xl border border-[var(--ds-line)] bg-[var(--ds-panel-2)]/90 p-5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--ds-text-3)]">
                  Surface {pillar.index}
                </span>
                <Icon className="h-4 w-4 text-[var(--ds-accent)]" />
              </div>
              <div className="mt-4">
                <p className="text-base font-semibold text-[var(--ds-text)]">{pillar.title}</p>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--ds-text-2)]">{pillar.summary}</p>
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-[var(--ds-line)] pt-3 text-[11px] text-[var(--ds-text-3)]">
                <span>Ready in Studio</span>
                <Link href={pillar.href} className="font-medium text-[var(--ds-text)] hover:underline">
                  Launch →
                </Link>
              </div>
            </div>
          ),
        }
      }),
    [],
  )

  const creativeStackCards = useMemo(
    () => [
      {
        id: 'stack-routing',
        content: (
          <div className="rounded-2xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-6 shadow-sm">
            <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--ds-text-3)]">01 · Routing</span>
            <h3 className="mt-2 text-lg font-semibold text-[var(--ds-text)]">Multi-Provider Model Orchestration</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--ds-text-2)]">
              Switch effortlessly between OpenAI, Anthropic, Google Gemini, DeepSeek, Mistral, and local Ollama without losing conversation context.
            </p>
          </div>
        ),
      },
      {
        id: 'stack-research',
        content: (
          <div className="rounded-2xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-6 shadow-sm">
            <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--ds-text-3)]">02 · Grounding</span>
            <h3 className="mt-2 text-lg font-semibold text-[var(--ds-text)]">Citation-First Deep Research</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--ds-text-2)]">
              Inspect source provenance, export structured Markdown, JSON, CSV, or DOCX reports, and organize findings into private knowledge collections.
            </p>
          </div>
        ),
      },
      {
        id: 'stack-studio',
        content: (
          <div className="rounded-2xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-6 shadow-sm">
            <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--ds-text-3)]">03 · Execution</span>
            <h3 className="mt-2 text-lg font-semibold text-[var(--ds-text)]">Deterministic AI Studio & Workflows</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--ds-text-2)]">
              Compile prompts with semantic diagnostics, chain visual workflow nodes, and inspect Paperclip orchestration safely.
            </p>
          </div>
        ),
      },
    ],
    [],
  )

  const dockItems = useMemo(
    () => [
      { id: 'dock-chat', label: 'Chat', href: '/workspace/chat', icon: <MessageSquare className="h-4 w-4" /> },
      { id: 'dock-studio', label: 'AI Studio', href: '/workspace/ai-studio', icon: <Sparkles className="h-4 w-4" /> },
      { id: 'dock-research', label: 'Research', href: '/workspace/research', icon: <Search className="h-4 w-4" /> },
      { id: 'dock-media', label: 'Media', href: '/workspace/media', icon: <Film className="h-4 w-4" /> },
      { id: 'dock-projects', label: 'Projects', href: '/workspace/projects', icon: <FolderKanban className="h-4 w-4" /> },
      { id: 'dock-datalab', label: 'Data Lab', href: '/workspace/data-lab', icon: <BarChart3 className="h-4 w-4" /> },
      { id: 'dock-agents', label: 'Agents', href: '/workspace/agents', icon: <Bot className="h-4 w-4" /> },
    ],
    [],
  )

  return (
    <div className="min-h-dvh bg-[var(--ds-bg)] text-[var(--ds-text)]">
      {/* 1. Sticky LiquidGlass Header */}
      <header className="sticky top-0 z-40 px-4 pt-3 sm:px-6">
        <div className="mx-auto max-w-6xl">
          <LiquidGlass className="rounded-2xl px-4 py-2.5 shadow-sm">
            <div className="flex items-center justify-between gap-3">
              <OmniBrand href="/" />

              <nav aria-label="Primary navigation" className="hidden items-center gap-6 md:flex">
                <a href="#workspaces" className="text-xs font-medium text-[var(--ds-text-2)] transition-colors hover:text-[var(--ds-text)]">
                  <RollingText text="Workspaces" />
                </a>
                <a href="#engine" className="text-xs font-medium text-[var(--ds-text-2)] transition-colors hover:text-[var(--ds-text)]">
                  <RollingText text="Engine" />
                </a>
                <a href="#ai-studio" className="text-xs font-medium text-[var(--ds-text-2)] transition-colors hover:text-[var(--ds-text)]">
                  <RollingText text="AI Studio" />
                </a>
                <a href="#security" className="text-xs font-medium text-[var(--ds-text-2)] transition-colors hover:text-[var(--ds-text)]">
                  <RollingText text="Security" />
                </a>
              </nav>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={toggleTheme}
                  aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel)] text-[var(--ds-text-2)] transition-colors hover:text-[var(--ds-text)]"
                >
                  <span
                    key={theme}
                    data-motion-id="MOTION-0138"
                    style={{
                      animation:
                        effectiveQuality === 'static'
                          ? 'none'
                          : 'omniCelestialSwap 280ms cubic-bezier(0.34, 1.56, 0.64, 1) both',
                    }}
                    className="inline-flex items-center justify-center"
                  >
                    {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
                  </span>
                </button>

                <Link
                  href="/auth/signin"
                  className="hidden h-8 items-center rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel)] px-3 text-xs font-medium text-[var(--ds-text)] transition-colors hover:bg-[var(--ds-hover)] sm:inline-flex"
                >
                  Sign In / Create Account
                </Link>

                <MagneticButton className="inline-flex">
                  <Link
                    href="/guest"
                    className="inline-flex h-8 items-center rounded-lg bg-[var(--ds-text)] px-3 text-xs font-medium text-[var(--ds-bg)] transition-opacity hover:opacity-90"
                  >
                    Try Without Login
                  </Link>
                </MagneticButton>

                <button
                  type="button"
                  onClick={() => setMobileMenuOpen((v) => !v)}
                  aria-label="Toggle navigation menu"
                  aria-expanded={mobileMenuOpen}
                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel)] md:hidden"
                >
                  <MorphingMenuIcon open={mobileMenuOpen} size={15} />
                </button>
              </div>
            </div>

            <ExpandingNavigation open={mobileMenuOpen} className="md:hidden">
              <div className="mt-3 flex flex-col gap-2 border-t border-[var(--ds-line)] pt-3 text-xs">
                <a href="#workspaces" onClick={() => setMobileMenuOpen(false)} className="py-1 text-[var(--ds-text-2)]">
                  Workspaces
                </a>
                <a href="#engine" onClick={() => setMobileMenuOpen(false)} className="py-1 text-[var(--ds-text-2)]">
                  Engine
                </a>
                <a href="#ai-studio" onClick={() => setMobileMenuOpen(false)} className="py-1 text-[var(--ds-text-2)]">
                  AI Studio
                </a>
                <a href="#security" onClick={() => setMobileMenuOpen(false)} className="py-1 text-[var(--ds-text-2)]">
                  Security
                </a>
                <Link href="/auth/signin" onClick={() => setMobileMenuOpen(false)} className="py-1 font-medium text-[var(--ds-text)]">
                  Sign In / Create Account
                </Link>
              </div>
            </ExpandingNavigation>
          </LiquidGlass>
        </div>
      </header>

      {/* Chapter 1: Cinematic Hero (SilkPage + InteractiveParticleCloud + FollowText + OrbitSystem3D) */}
      <section data-motion-id="MOTION-0139" className="mx-auto max-w-6xl px-4 pb-10 pt-8 sm:px-6 sm:pt-12">
        <Suspense
          fallback={
            <div className="rounded-3xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-8 sm:p-12">
              <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">
                One Studio. Endless Possibilities.
              </h1>
            </div>
          }
        >
          <LazySilkPage
            intensity={0.78}
            className="rounded-3xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-8 sm:p-12"
          >
            <div className="grid items-center gap-10 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <div className="inline-flex items-center gap-2 rounded-full border border-[var(--ds-line)] bg-[var(--ds-bg)]/80 px-3 py-1 text-[11px] font-medium text-[var(--ds-text-2)]">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                  Unified Multi-Model AI Workspace
                </div>

                <FollowText
                  as="h1"
                  text="One Studio. Endless Possibilities."
                  intensity={0.85}
                  className="mt-5 text-4xl font-semibold leading-[1.08] tracking-[-0.03em] text-[var(--ds-text)] sm:text-5xl"
                />

                <MaskedTextReveal
                  as="p"
                  lines={['Chat, research, create, analyze, and automate with leading AI models in one calm, focused workspace.']}
                  delay={0.06}
                  className="mt-4 max-w-xl text-sm leading-relaxed text-[var(--ds-text-2)] sm:text-base"
                />

                <div className="mt-7 flex flex-wrap items-center gap-3">
                  <Link
                    href="/workspace"
                    className="inline-flex items-center gap-2 rounded-xl bg-[var(--ds-text)] px-4 py-2.5 text-xs font-medium text-[var(--ds-bg)] transition-opacity hover:opacity-90 sm:text-sm"
                  >
                    <MagneticButton className="inline-flex items-center gap-2">
                      <span>Launch OmniAI Studio</span>
                      <ArrowRight className="h-4 w-4" />
                    </MagneticButton>
                  </Link>
                  <Link
                    href="/guest"
                    className="inline-flex items-center rounded-xl border border-[var(--ds-line)] bg-[var(--ds-bg)]/70 px-4 py-2.5 text-xs font-medium text-[var(--ds-text)] transition-colors hover:bg-[var(--ds-hover)] sm:text-sm"
                  >
                    Try Without Login
                  </Link>
                </div>
              </div>

              <div className="lg:col-span-5">
                <Suspense
                  fallback={
                    <div className="flex h-[320px] items-center justify-center rounded-2xl border border-[var(--ds-line)] bg-[var(--ds-bg)]/85 text-xs text-[var(--ds-text-3)]">
                      OmniAI Model Constellation
                    </div>
                  }
                >
                  <LazyOmniModelConstellationHero className="h-[320px] w-full" />
                </Suspense>
              </div>
            </div>
          </LazySilkPage>
        </Suspense>
      </section>

      {/* Chapter 2: Fluid Scroll Storytelling (WebGL2 FluidShaderDistortion + PourScroll + ScrollSvgDraw) */}
      <section id="engine" data-motion-id="MOTION-0140" className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <Suspense fallback={<div className="h-72 rounded-3xl border border-[var(--ds-line)] bg-[var(--ds-panel)]" />}>
          <LazyPourScroll className="rounded-3xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-6 sm:p-10">
            <div className="grid items-center gap-8 lg:grid-cols-12">
              <div className="lg:col-span-6">
                <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--ds-text-3)]">
                  Adaptive Model Engine
                </p>
                <h2 className="mt-2 text-2xl font-semibold tracking-tight text-[var(--ds-text)] sm:text-3xl">
                  One fluid pipeline from draft thought to verified execution.
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-[var(--ds-text-2)]">
                  OmniAI routes prompts across configured flagship and local models while preserving citations, file context, and structured workflow state.
                </p>
                <div className="mt-6">
                  <Suspense fallback={null}>
                    <LazyScrollSvgDraw
                      ariaLabel="Multi-model routing architecture diagram"
                      className="h-24 w-full"
                    />
                  </Suspense>
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="relative overflow-hidden rounded-2xl border border-[var(--ds-line)]">
                  <Suspense fallback={<div className="h-64 bg-[var(--ds-panel-2)]" />}>
                    <LazyFluidShaderDistortion intensity={0.95} className="h-64 w-full" />
                  </Suspense>
                  <div className="pointer-events-none absolute inset-x-3 bottom-3 z-10 flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-slate-950/60 px-2.5 py-1 font-mono text-[10px] font-medium text-sky-100 backdrop-blur-md">
                      <span className="h-1.5 w-1.5 rounded-full bg-cyan-400" />
                      WebGL2 Fluid Advection
                    </span>
                    <span className="rounded-full border border-white/20 bg-slate-950/55 px-2.5 py-1 font-mono text-[10px] text-white/85 backdrop-blur-md">
                      Input → Router → Verified Output
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </LazyPourScroll>
        </Suspense>
      </section>

      {/* Chapter 3: Interactive 5-Workspace Showcase (SpringPhysicsCard + CurtainReveal + Cube3DTransition) */}
      <section id="workspaces" data-motion-id="MOTION-0141" className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="mb-6">
          <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--ds-text-3)]">
            Workspaces
          </p>
          <h2 className="mt-1.5 text-2xl font-semibold tracking-tight text-[var(--ds-text)]">
            Five focused surfaces, one account.
          </h2>
        </div>

        <div className="grid gap-5 lg:grid-cols-12">
          <div className="space-y-2 lg:col-span-5">
            {PLATFORM_PILLARS.map((pillar) => {
              const Icon = pillar.icon
              const selected = pillar.id === activePillar.id
              return (
                <SpringPhysicsCard key={pillar.id}>
                  <button
                    type="button"
                    onClick={() => setActivePillarId(pillar.id)}
                    className={`flex w-full cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-left transition-colors ${
                      selected
                        ? 'border-[var(--ds-text)] bg-[var(--ds-panel)]'
                        : 'border-[var(--ds-line)] bg-transparent hover:bg-[var(--ds-panel)]/60'
                    }`}
                  >
                    <span className="font-mono text-[11px] text-[var(--ds-text-3)]">{pillar.index}</span>
                    <Icon className="h-4 w-4 shrink-0 text-[var(--ds-text-2)]" />
                    <span className="text-sm font-medium text-[var(--ds-text)]">{pillar.title}</span>
                  </button>
                </SpringPhysicsCard>
              )
            })}
          </div>

          <div className="grid gap-4 lg:col-span-7">
            <CursorMomentumTilt maxTiltDeg={4}>
              <Suspense
                fallback={
                  <div className="rounded-2xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-6">
                    <h3 className="text-lg font-semibold">{activePillar.title}</h3>
                    <p className="mt-2 text-sm text-[var(--ds-text-2)]">{activePillar.summary}</p>
                  </div>
                }
              >
                <LazyCurtainReveal
                  activeKey={activePillar.id}
                  className="rounded-2xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-6 sm:p-8"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--ds-text-3)]">
                      Workspace {activePillar.index}
                    </span>
                    <Link
                      href={activePillar.href}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[var(--ds-text)] hover:underline"
                    >
                      <span>Open {activePillar.title}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>

                  <h3 className="mt-3 text-xl font-semibold tracking-tight text-[var(--ds-text)]">
                    {activePillar.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--ds-text-2)]">
                    {activePillar.summary}
                  </p>

                  <ul className="mt-5 space-y-2 border-t border-[var(--ds-line)] pt-4">
                    {activePillar.bullets.map((item) => (
                      <li key={item} className="flex items-center gap-2 text-xs text-[var(--ds-text-2)]">
                        <span className="h-1.5 w-1.5 rounded-full bg-[var(--ds-text-3)]" aria-hidden="true" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </LazyCurtainReveal>
              </Suspense>
            </CursorMomentumTilt>

            <Cube3DTransition faces={cubeFaces} activeIndex={activePillarIndex} className="min-h-[168px]" />
          </div>
        </div>
      </section>

      {/* Chapter 4: Creative & Optical Stage (ProceduralFabricWaves + DynamicCausticLighting + PhotoTrail + CardStack3D) */}
      <section data-motion-id="MOTION-0142" className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <div className="relative overflow-hidden rounded-3xl border border-[var(--ds-line)] bg-[var(--ds-panel)]">
              <Suspense fallback={<div className="h-80 bg-[var(--ds-panel)]" />}>
                <LazyProceduralFabricWaves className="absolute inset-0 h-full w-full opacity-55" />
              </Suspense>
              <div className="relative z-10 p-6 sm:p-8">
                <div className="max-w-md">
                  <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--ds-text-3)]">
                    Creative Studio Surface
                  </p>
                  <h2 className="mt-2 text-2xl font-semibold tracking-tight text-[var(--ds-text)]">
                    Move across the canvas to explore OmniAI surfaces.
                  </h2>
                  <p className="mt-2 text-xs leading-relaxed text-[var(--ds-text-2)]">
                    Interactive media generation, structured research artifacts, and visual workflows live inside calm, high-contrast workspaces.
                  </p>
                </div>
                <Suspense fallback={<div className="mt-4 h-44" />}>
                  <LazyPhotoTrail className="mt-4 min-h-[180px]" />
                </Suspense>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-4 lg:col-span-5">
            <div className="overflow-hidden rounded-2xl border border-[var(--ds-line)]">
              <Suspense fallback={<div className="h-32 bg-[var(--ds-panel)]" />}>
                <LazyChromaticPrismSpectrum className="h-32 w-full" />
              </Suspense>
            </div>
            <Suspense fallback={null}>
              <LazyCardStack3D cards={creativeStackCards} topOffsetPx={84} />
            </Suspense>
          </div>
        </div>
      </section>

      {/* Chapter 5: Live AI Studio Prompt Intelligence (FlashlightMode + LiquidMorphTransition + TextScramble) */}
      <section id="ai-studio" data-motion-id="MOTION-0143" className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <FlashlightMode variant="chrome" radiusPx={280}>
          <div className="rounded-2xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-6 sm:p-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--ds-text-3)]">
                  <TextScramble text="AI STUDIO PREVIEW" />
                </p>
                <h2 className="mt-1 text-xl font-semibold tracking-tight text-[var(--ds-text)]">
                  Try deterministic prompt optimization right here.
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Target workspace"
                  value={demoWorkspace}
                  onChange={(e) => setDemoWorkspace(e.target.value as PromptWorkspaceTarget)}
                  className="h-8 rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-2)] px-2.5 text-xs text-[var(--ds-text)]"
                >
                  {workspaceOptions.map((ws) => (
                    <option key={ws} value={ws}>
                      {WORKSPACE_LABELS[ws] ?? ws}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Target model family"
                  value={demoFamily}
                  onChange={(e) => setDemoFamily(e.target.value as PromptTargetFamily)}
                  className="h-8 rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-2)] px-2.5 text-xs text-[var(--ds-text)]"
                >
                  {familyOptions.map((fam) => (
                    <option key={fam} value={fam}>
                      {TARGET_FAMILY_LABELS[fam] ?? fam}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              <textarea
                rows={4}
                value={demoInput}
                onChange={(e) => setDemoInput(e.target.value)}
                aria-label="Draft prompt"
                className="w-full rounded-xl border border-[var(--ds-line)] bg-[var(--ds-bg)] p-3 text-xs leading-relaxed text-[var(--ds-text)] outline-none focus:border-[var(--ds-line-strong)]"
              />
              <LiquidMorphTransition activeKey={`${demoWorkspace}:${demoFamily}`}>
                <pre className="max-h-36 overflow-y-auto whitespace-pre-wrap rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel-2)] p-3 font-mono text-[11px] leading-relaxed text-[var(--ds-text-2)]">
                  {compiled.optimizedPrompt}
                </pre>
              </LiquidMorphTransition>
            </div>
          </div>
        </FlashlightMode>
      </section>

      {/* Chapter 6: Magnetic Security Lattice & Quick-Launch Dock Footer (ParticleAttraction + DockMagnification) */}
      <section id="security" data-motion-id="MOTION-0144" className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <Suspense fallback={<div className="rounded-3xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-6" />}>
          <LazyParticleAttraction
            intensity={0.9}
            className="rounded-3xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-6 sm:p-8"
          >
            <div className="grid gap-4 md:grid-cols-3">
              {SECURITY_ITEMS.map((item) => {
                const Icon = item.icon
                return (
                  <SpringPhysicsCard key={item.title}>
                    <div className="h-full rounded-xl border border-[var(--ds-line)] bg-[var(--ds-bg)]/95 p-5 shadow-xs backdrop-blur-xs">
                      <Icon className="h-4 w-4 text-[var(--ds-text-2)]" />
                      <h3 className="mt-3 text-sm font-semibold text-[var(--ds-text)]">{item.title}</h3>
                      <p className="mt-1.5 text-xs leading-relaxed text-[var(--ds-text-2)]">{item.detail}</p>
                    </div>
                  </SpringPhysicsCard>
                )
              })}
            </div>

            <div className="mt-8 flex flex-col items-center justify-center gap-3 border-t border-[var(--ds-line)] pt-6">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--ds-text-3)]">
                Jump directly into any workspace
              </p>
              <DockMagnification items={dockItems} className="max-w-full flex-wrap justify-center" />
            </div>
          </LazyParticleAttraction>
        </Suspense>
      </section>

      <footer className="mx-auto max-w-6xl border-t border-[var(--ds-line)] px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-4 text-xs text-[var(--ds-text-3)]">
          <div className="flex flex-wrap items-center gap-3">
            <OmniBrand href="/" />
            <span className="text-xs font-medium text-[var(--ds-text-2)]">· Developed by Aryan Chauhan</span>
          </div>
          <div className="flex items-center gap-5">
            <Link href="/workspace" className="hover:text-[var(--ds-text)]">
              Workspace
            </Link>
            <Link href="/auth/signin" className="hover:text-[var(--ds-text)]">
              Sign In
            </Link>
            <Link href="/guest" className="hover:text-[var(--ds-text)]">
              Guest Mode
            </Link>
          </div>
        </div>
      </footer>
    </div>
  )
}
