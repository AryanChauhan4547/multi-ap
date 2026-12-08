'use client'

import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  AlertTriangle,
  BookMarked,
  Bot,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  FlaskConical,
  MessageSquare,
  Play,
  Save,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Workflow,
} from 'lucide-react'
import {
  ACTIVE_TARGET_FAMILIES,
  ACTIVE_WORKSPACE_TARGETS,
  compilePrompt,
  normalizeActiveWorkspaceTarget,
  PROMPT_LIBRARY_TEMPLATES,
  TARGET_FAMILY_LABELS,
  TOOL_MODE_LABELS,
  WORKSPACE_LABELS,
  type PromptCompileResult,
  type PromptStrategy,
  type PromptTargetFamily,
  type PromptToolMode,
  type PromptWorkspaceTarget,
} from '@/lib/prompt-intelligence'
import { FollowText } from '@/components/motion/effects/FollowText'
import { ElasticTabIndicator } from '@/components/motion/controls/ElasticTabIndicator'
import { HorizontalPanelWipe } from '@/components/motion/transitions/HorizontalPanelWipe'
import { LiquidMorphTransition } from '@/components/motion/transitions/LiquidMorphTransition'
import { PanelResizeSpring } from '@/components/motion/app-interactions/PanelResizeSpring'
import { StreamingTextReveal } from '@/components/motion/ai-workflow/StreamingTextReveal'
import { MessageLayoutTransition } from '@/components/motion/ai-workflow/MessageLayoutTransition'
import { CharacterStagger } from '@/components/motion/typography/CharacterStagger'
import { VisualWorkflowCanvas } from './VisualWorkflowCanvas'
import { PaperclipOrchestrationCenter } from './PaperclipOrchestrationCenter'
import { useMotion } from '@/providers/MotionProvider'

const NeuralCircuitStage = lazy(() =>
  import('@/components/motion/webgl/NeuralCircuitStage').then((m) => ({ default: m.NeuralCircuitStage })),
)
const PondRipple = lazy(() => import('@/components/motion/effects/PondRipple').then((m) => ({ default: m.PondRipple })))

type StudioTab = 'create' | 'workflows' | 'orchestration' | 'library' | 'evaluate'

interface RegisteredModel {
  id: string
  displayName: string
  providerKey: string
  providerName: string
  providerModelId: string
  family: string
  configured: boolean
  canOptimize: boolean
  canExecuteTarget: boolean
}

interface SavedPromptEntry {
  id: string
  title: string
  originalPrompt: string
  optimizedPrompt: string
  workspace: PromptWorkspaceTarget
  targetFamily: PromptTargetFamily
  taskCategory: string
  savedAt: string
}

const SAVED_PROMPTS_KEY = 'omniai-ai-studio-saved-prompts'

const QUICK_EXAMPLES: Array<{
  label: string
  prompt: string
  workspace: PromptWorkspaceTarget
}> = [
  { label: 'Mountain landscape', prompt: 'Mountain landscape at golden hour', workspace: 'image' },
  { label: 'Luxury perfume photo', prompt: 'Luxury perfume photography on dark basalt with soft rim lighting', workspace: 'image' },
  { label: 'Minimal geometric logo', prompt: 'Minimal geometric logo for an AI research studio', workspace: 'image' },
  { label: 'Business email', prompt: 'Write a business email to reschedule our Q3 product review', workspace: 'chat' },
  { label: 'Renewable energy research', prompt: 'Research about renewable energy grid storage breakthroughs in 2025-2026', workspace: 'research' },
  { label: 'Translate to Hindi', prompt: 'Translate into Hindi: Welcome to OmniAI Studio, your unified AI workspace.', workspace: 'chat' },
  { label: 'Analyze sales', prompt: 'Analyze sales performance by region and identify Q4 churn drivers', workspace: 'data-lab' },
  { label: 'Create a workflow', prompt: 'Create a workflow to triage incoming customer feedback and draft responses', workspace: 'workflows' },
]

export function AIStudioWorkspace() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { effectiveQuality } = useMotion()
  const isStatic = effectiveQuality === 'static'

  const initialTab = useMemo<StudioTab>(() => {
    const t = searchParams.get('tab')
    if (t === 'workflows' || t === 'orchestration' || t === 'library' || t === 'evaluate') return t
    return 'create'
  }, [searchParams])

  const [activeTab, setActiveTab] = useState<StudioTab>(initialTab)
  const [prevInitialTab, setPrevInitialTab] = useState<StudioTab>(initialTab)
  if (initialTab !== prevInitialTab) {
    setPrevInitialTab(initialTab)
    setActiveTab(initialTab)
  }
  const [inputPrompt, setInputPrompt] = useState(() => searchParams.get('prompt') || '')
  const [workspace, setWorkspace] = useState<PromptWorkspaceTarget>('chat')
  const [mode, setMode] = useState<PromptToolMode>('auto')
  const [targetFamily, setTargetFamily] = useState<PromptTargetFamily | 'auto'>('auto')
  const [strategy, setStrategy] = useState<PromptStrategy>('auto')
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [contextNotes, setContextNotes] = useState('')
  const [useLiveOptimizer, setUseLiveOptimizer] = useState(true)
  const [optimizerModels, setOptimizerModels] = useState<RegisteredModel[]>([])
  const [targetModels, setTargetModels] = useState<RegisteredModel[]>([])
  const [selectedOptimizerId, setSelectedOptimizerId] = useState('')
  const [selectedTargetModelId, setSelectedTargetModelId] = useState('')
  const [result, setResult] = useState<(PromptCompileResult & { improvements?: string[] }) | null>(null)
  const [editableOutput, setEditableOutput] = useState('')
  const [busy, setBusy] = useState(false)
  const [compileNotice, setCompileNotice] = useState<string | null>(null)
  const [stagePointer, setStagePointer] = useState<{ x: number; y: number } | null>(null)
  const [copied, setCopied] = useState(false)
  const [savedPrompts, setSavedPrompts] = useState<SavedPromptEntry[]>([])
  const [libraryQuery, setLibraryQuery] = useState('')
  const [evalRunning, setEvalRunning] = useState(false)
  const [evalOutput, setEvalOutput] = useState<{
    ok: boolean
    modelLabel?: string
    latencyMs?: number
    output?: string
    error?: string
  } | null>(null)

  useEffect(() => {
    let active = true
    void Promise.resolve().then(() => {
      if (!active) return
      try {
        const raw = window.localStorage.getItem(SAVED_PROMPTS_KEY)
        if (raw) {
          const parsed = JSON.parse(raw)
          if (Array.isArray(parsed)) setSavedPrompts(parsed)
        }
      } catch {
        // ignore storage errors
      }
    })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    let active = true
    fetch('/api/prompt-intelligence', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data) return
        if (Array.isArray(data.optimizerModels)) {
          const optList = (data.optimizerModels as RegisteredModel[]).filter((m) => m.canOptimize)
          setOptimizerModels(optList)
          const preferredOpt =
            optList.find((m) => m.providerKey === 'ollama' && m.providerModelId.toLowerCase() === 'qwen3.5:4b') ??
            optList.find((m) => m.providerKey === 'ollama') ??
            optList[0]
          if (preferredOpt) {
            setSelectedOptimizerId(preferredOpt.id)
            setUseLiveOptimizer(true)
          }
        }
        if (Array.isArray(data.targetModels)) {
          const textTargets = (data.targetModels as RegisteredModel[]).filter(
            (m) =>
              m.canExecuteTarget !== false &&
              m.family !== 'image-diffusion' &&
              !/(?:z-image|flux|sdxl|stable-diffusion|dall-e|imagen|midjourney|embed)/i.test(
                `${m.providerModelId} ${m.displayName}`,
              ),
          )
          setTargetModels(textTargets)
          const preferredTarget =
            textTargets.find((m) => m.providerKey === 'ollama' && m.providerModelId.toLowerCase() === 'qwen3.5:4b') ??
            textTargets.find((m) => m.providerKey === 'ollama') ??
            textTargets[0]
          if (preferredTarget) setSelectedTargetModelId(preferredTarget.id)
        }
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  const runCompile = useCallback(
    async (
      overridePrompt?: string,
      overrideWorkspace?: PromptWorkspaceTarget,
      refinementNote?: string,
    ) => {
      const text = (overridePrompt ?? inputPrompt).trim()
      if (!text) return
      const ws = overrideWorkspace ?? workspace
      const familyArg = targetFamily === 'auto' ? undefined : targetFamily
      const combinedNotes = [contextNotes.trim(), refinementNote?.trim()].filter(Boolean).join('\n')
      const ctx = combinedNotes ? { domainNotes: combinedNotes } : undefined

      setCompileNotice(null)
      setEvalOutput(null)

      if (!useLiveOptimizer) {
        const localResult = compilePrompt({
          prompt: text,
          workspace: ws,
          mode,
          targetFamily: familyArg,
          strategy,
          context: ctx,
        })
        setResult(localResult)
        setEditableOutput(localResult.optimizedPrompt)
        return
      }

      setBusy(true)
      try {
        const res = await fetch('/api/prompt-intelligence', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            action: 'compile',
            prompt: text,
            workspace: ws,
            mode,
            targetFamily: familyArg,
            strategy,
            useLiveModel: true,
            optimizerModelId: selectedOptimizerId || undefined,
            targetModelId: selectedTargetModelId || undefined,
            context: ctx,
          }),
        })
        if (res.ok) {
          const serverResult = (await res.json()) as PromptCompileResult & { improvements?: string[] }
          setResult(serverResult)
          setEditableOutput(serverResult.optimizedPrompt)
          if (serverResult.source !== 'live-model') {
            setCompileNotice('Live AI model was unavailable; used deterministic prompt compiler.')
          }
        } else {
          const errBody = (await res.json().catch(() => ({}))) as { error?: string }
          setCompileNotice(errBody.error || 'Live AI optimizer failed; fell back to local compiler.')
          const fallbackResult = compilePrompt({
            prompt: text,
            workspace: ws,
            mode,
            targetFamily: familyArg,
            strategy,
            context: ctx,
          })
          setResult(fallbackResult)
          setEditableOutput(fallbackResult.optimizedPrompt)
        }
      } catch {
        setCompileNotice('Could not reach live AI optimizer; fell back to local compiler.')
        const fallbackResult = compilePrompt({
          prompt: text,
          workspace: ws,
          mode,
          targetFamily: familyArg,
          strategy,
          context: ctx,
        })
        setResult(fallbackResult)
        setEditableOutput(fallbackResult.optimizedPrompt)
      } finally {
        setBusy(false)
      }
    },
    [contextNotes, inputPrompt, mode, selectedOptimizerId, selectedTargetModelId, strategy, targetFamily, useLiveOptimizer, workspace],
  )

  async function runLiveEvaluation() {
    const promptToTest = (editableOutput || inputPrompt).trim()
    if (!promptToTest) return
    setEvalRunning(true)
    setEvalOutput(null)
    try {
      const res = await fetch('/api/prompt-intelligence', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'test',
          prompt: promptToTest,
          targetModelId: selectedTargetModelId || undefined,
        }),
      })
      const data = await res.json()
      setEvalOutput({
        ok: Boolean(data.ok),
        modelLabel: data.modelLabel,
        latencyMs: data.latencyMs,
        output: data.output,
        error: data.error,
      })
    } catch {
      setEvalOutput({
        ok: false,
        error: 'Could not reach the evaluation endpoint.',
      })
    } finally {
      setEvalRunning(false)
    }
  }

  function saveCurrentPrompt() {
    if (!result) return
    const entry: SavedPromptEntry = {
      id: crypto.randomUUID(),
      title: inputPrompt.trim().slice(0, 60) || 'Untitled prompt',
      originalPrompt: result.originalPrompt,
      optimizedPrompt: editableOutput || result.optimizedPrompt,
      workspace: result.workspace,
      targetFamily: result.targetFamily,
      taskCategory: result.taskCategory,
      savedAt: new Date().toLocaleString(),
    }
    const next = [entry, ...savedPrompts.slice(0, 49)]
    setSavedPrompts(next)
    try {
      window.localStorage.setItem(SAVED_PROMPTS_KEY, JSON.stringify(next))
    } catch {
      // ignore
    }
  }

  function deleteSavedPrompt(id: string) {
    const next = savedPrompts.filter((p) => p.id !== id)
    setSavedPrompts(next)
    try {
      window.localStorage.setItem(SAVED_PROMPTS_KEY, JSON.stringify(next))
    } catch {
      // ignore
    }
  }

  const filteredTemplates = useMemo(() => {
    const q = libraryQuery.trim().toLowerCase()
    return PROMPT_LIBRARY_TEMPLATES.filter((t) => {
      if (t.workspace === 'compare' || t.workspace === 'coding') return false
      if (!q) return true
      return (
        t.title.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q)
      )
    })
  }, [libraryQuery])

  const TABS: Array<{ id: StudioTab; label: string; icon: typeof Sparkles }> = [
    { id: 'create', label: 'Create', icon: Sparkles },
    { id: 'workflows', label: 'Workflows', icon: Workflow },
    { id: 'orchestration', label: 'Orchestration', icon: Bot },
    { id: 'library', label: 'Library', icon: BookMarked },
    { id: 'evaluate', label: 'Evaluate', icon: FlaskConical },
  ]

  return (
    <div className="min-h-full bg-[var(--ds-bg)] text-[var(--ds-text)]">
      <div className="mx-auto max-w-[1200px] px-4 py-6 sm:px-6 lg:px-10">
        {/* Unified Bespoke S+ Neural Circuit Stage Header */}
        <div
          onPointerMove={(event) => {
            const rect = event.currentTarget.getBoundingClientRect()
            if (rect.width > 0 && rect.height > 0) {
              setStagePointer({
                x: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)),
                y: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)),
              })
            }
          }}
          onPointerLeave={() => setStagePointer(null)}
          className="relative overflow-hidden rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] px-5 pt-5 pb-14"
        >
          <Suspense fallback={null}>
            <NeuralCircuitStage activeTab={activeTab} isOptimizing={busy || evalRunning} pointer={stagePointer} />
          </Suspense>
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
            <div>
              <FollowText
                as="h1"
                text="AI Studio"
                intensity={0.5}
                className="text-xl font-semibold tracking-[-0.025em] text-[var(--ds-text)] sm:text-2xl"
              />
              <p className="mt-1 text-xs text-[var(--ds-text-2)]">
                Live AI prompt engineering, visual workflow automation, Paperclip orchestration, and model evaluation.
              </p>
            </div>

            {/* 5 Primary Contextual Views */}
            <ElasticTabIndicator
              ariaLabel="AI Studio views"
              activeId={activeTab}
              onChange={(id) => setActiveTab(id as StudioTab)}
              tabs={TABS.map((tab) => {
                const Icon = tab.icon
                return {
                  id: tab.id,
                  label: tab.label,
                  icon: <Icon className="h-3.5 w-3.5" strokeWidth={1.75} />,
                }
              })}
            />
          </div>
        </div>

        <HorizontalPanelWipe activeKey={activeTab} className="mt-5">
        <LiquidMorphTransition activeKey={activeTab}>
          {/* 1. CREATE VIEW — Simple Central Composer, Progressive Disclosure */}
          {activeTab === 'create' && (
            <div className="space-y-5">
              <div className="rounded-xl border border-[var(--ds-line-strong)] bg-[var(--ds-panel)] shadow-[var(--ds-shadow-xs)]">
                <div className="p-4">
                  <textarea
                    rows={3}
                    value={inputPrompt}
                    onChange={(e) => setInputPrompt(e.target.value)}
                    onKeyDown={(e) => {
                      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                        e.preventDefault()
                        void runCompile()
                      }
                    }}
                    placeholder="Describe what you want to create, research, translate, analyze, or automate…"
                    aria-label="Prompt instruction"
                    className="w-full resize-none bg-transparent text-sm leading-relaxed text-[var(--ds-text)] outline-none placeholder:text-[var(--ds-text-3)]"
                  />

                  {/* Quick Examples */}
                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    {QUICK_EXAMPLES.map((ex) => (
                      <button
                        key={ex.label}
                        type="button"
                        onClick={() => {
                          setInputPrompt(ex.prompt)
                          setWorkspace(ex.workspace)
                          setTargetFamily('auto')
                          void runCompile(ex.prompt, ex.workspace)
                        }}
                        className="cursor-pointer rounded-md border border-[var(--ds-line)] bg-[var(--ds-panel-2)] px-2.5 py-1 text-[11px] font-medium text-[var(--ds-text-2)] transition-colors hover:border-[var(--ds-line-strong)] hover:text-[var(--ds-text)]"
                      >
                        {ex.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Compact Action Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--ds-line)] px-4 py-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Target workspace"
                      value={workspace}
                      onChange={(e) => setWorkspace(e.target.value as PromptWorkspaceTarget)}
                      className="h-8 rounded-md border border-[var(--ds-line)] bg-[var(--ds-panel-2)] px-2.5 text-xs text-[var(--ds-text)] outline-none"
                    >
                      {ACTIVE_WORKSPACE_TARGETS.map((ws) => (
                        <option key={ws} value={ws}>
                          {WORKSPACE_LABELS[ws]}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={() => setShowAdvanced((v) => !v)}
                      className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-md border border-[var(--ds-line)] bg-[var(--ds-panel-2)] px-2.5 text-xs text-[var(--ds-text-2)] hover:text-[var(--ds-text)]"
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" />
                      <span>Advanced</span>
                      {showAdvanced ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                    </button>

                    <span className="hidden items-center gap-1.5 rounded-full border border-[var(--ds-line)] bg-[var(--ds-panel-2)] px-2.5 py-1 text-[11px] text-[var(--ds-text-2)] sm:inline-flex">
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          useLiveOptimizer ? 'bg-emerald-500' : 'bg-amber-500'
                        }`}
                      />
                      {useLiveOptimizer
                        ? `Live AI: ${optimizerModels.find((m) => m.id === selectedOptimizerId)?.displayName ?? 'Auto Local/Cloud'}`
                        : 'Fast Local Compiler'}
                    </span>
                  </div>

                  <button
                    type="button"
                    data-testid="ai-studio-optimize-btn"
                    onClick={() => void runCompile()}
                    disabled={!inputPrompt.trim() || busy}
                    className="ds-btn-primary inline-flex h-8 cursor-pointer items-center gap-1.5 px-3.5 text-xs font-medium disabled:opacity-45"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>{busy ? 'Engineering Prompt with AI…' : 'Optimize Prompt'}</span>
                  </button>
                </div>

                {/* Progressive Disclosure: Advanced Controls */}
                {showAdvanced && (
                  <div className="grid gap-3 border-t border-[var(--ds-line)] bg-[var(--ds-panel-2)]/40 p-4 sm:grid-cols-2 lg:grid-cols-4">
                    <div>
                      <label className="block text-[11px] text-[var(--ds-text-3)]">Tool Mode</label>
                      <select
                        value={mode}
                        onChange={(e) => setMode(e.target.value as PromptToolMode)}
                        className="mt-1 h-8 w-full rounded-md border border-[var(--ds-line)] bg-[var(--ds-panel)] px-2 text-xs text-[var(--ds-text)]"
                      >
                        {(Object.keys(TOOL_MODE_LABELS) as PromptToolMode[]).map((m) => (
                          <option key={m} value={m}>
                            {TOOL_MODE_LABELS[m]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] text-[var(--ds-text-3)]">Target Model Family</label>
                      <select
                        value={targetFamily}
                        onChange={(e) => setTargetFamily(e.target.value as PromptTargetFamily | 'auto')}
                        className="mt-1 h-8 w-full rounded-md border border-[var(--ds-line)] bg-[var(--ds-panel)] px-2 text-xs text-[var(--ds-text)]"
                      >
                        <option value="auto">Automatic (Task-Aware)</option>
                        {ACTIVE_TARGET_FAMILIES.map((f) => (
                          <option key={f} value={f}>
                            {TARGET_FAMILY_LABELS[f]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] text-[var(--ds-text-3)]">Strategy</label>
                      <select
                        value={strategy}
                        onChange={(e) => setStrategy(e.target.value as PromptStrategy)}
                        className="mt-1 h-8 w-full rounded-md border border-[var(--ds-line)] bg-[var(--ds-panel)] px-2 text-xs text-[var(--ds-text)]"
                      >
                        {(['auto', 'concise', 'structured', 'analytical', 'creative', 'technical', 'minimal'] as const).map(
                          (s) => (
                            <option key={s} value={s}>
                              {s.charAt(0).toUpperCase() + s.slice(1)}
                            </option>
                          ),
                        )}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] text-[var(--ds-text-3)]">Optimizer Model</label>
                      <select
                        value={selectedOptimizerId}
                        onChange={(e) => {
                          setSelectedOptimizerId(e.target.value)
                          setUseLiveOptimizer(Boolean(e.target.value))
                        }}
                        className="mt-1 h-8 w-full rounded-md border border-[var(--ds-line)] bg-[var(--ds-panel)] px-2 text-xs text-[var(--ds-text)]"
                      >
                        <option value="">Deterministic Compiler (Fast)</option>
                        {optimizerModels.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.displayName} ({m.providerName})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-2 lg:col-span-4">
                      <label className="block text-[11px] text-[var(--ds-text-3)]">Optional Context / Notes</label>
                      <input
                        value={contextNotes}
                        onChange={(e) => setContextNotes(e.target.value)}
                        placeholder="Attach audience, prior output summary, or domain constraints…"
                        className="mt-1 h-8 w-full rounded-md border border-[var(--ds-line)] bg-[var(--ds-panel)] px-2.5 text-xs text-[var(--ds-text)] outline-none"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Generated Result: Expandable Editor + Semantic Debugger */}
              {result ? (
                <MessageLayoutTransition className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
                  <div
                    data-motion-id="MOTION-000232"
                    data-motion-stage-id="MOTION-000397"
                    data-motion-orbit-id="MOTION-000398"
                    className="relative overflow-hidden rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-4 space-y-3"
                  >
                    {!isStatic && (
                      <div
                        key={`sweep-${result.optimizedPrompt.length}-${result.targetFamily}`}
                        aria-hidden="true"
                        className="omni-spectral-sweep pointer-events-none absolute inset-x-0 top-0 h-[2px]"
                      />
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <StreamingTextReveal streaming={false}>
                          <span className="font-semibold text-[var(--ds-text)]">Compiled Instruction</span>
                        </StreamingTextReveal>
                        <span
                          key={`task-${result.taskCategory}`}
                          style={
                            !isStatic
                              ? { animation: 'omniChipPop 220ms cubic-bezier(0.34, 1.56, 0.64, 1) both' }
                              : undefined
                          }
                          className="rounded border border-[var(--ds-line)] bg-[var(--ds-panel-2)] px-2 py-0.5 text-[11px] text-[var(--ds-text-2)]"
                        >
                          Task: {result.taskCategory}
                        </span>
                        <span
                          key={`fam-${result.targetFamily}`}
                          style={
                            !isStatic
                              ? {
                                  animation: 'omniChipPop 220ms cubic-bezier(0.34, 1.56, 0.64, 1) both',
                                  animationDelay: '45ms',
                                }
                              : undefined
                          }
                          className="rounded border border-[var(--ds-line)] bg-[var(--ds-panel-2)] px-2 py-0.5 text-[11px] text-[var(--ds-text-2)]"
                        >
                          Family: {TARGET_FAMILY_LABELS[result.targetFamily]}
                        </span>
                        <span className="font-mono text-[11px] text-[var(--ds-text-3)]">
                          {result.tokenEstimateBefore} → {result.tokenEstimateAfter} tok
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard.writeText(editableOutput)
                            setCopied(true)
                            window.setTimeout(() => setCopied(false), 1600)
                          }}
                          className="ds-btn-secondary inline-flex h-7 cursor-pointer items-center gap-1 px-2 text-xs"
                        >
                          {copied ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                          <span>{copied ? 'Copied' : 'Copy'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={saveCurrentPrompt}
                          className="ds-btn-secondary inline-flex h-7 cursor-pointer items-center gap-1 px-2 text-xs"
                        >
                          <Save className="h-3 w-3" />
                          <span>Save</span>
                        </button>
                        <button
                          type="button"
                          data-testid="ai-studio-run-live-btn"
                          disabled={evalRunning || !editableOutput.trim()}
                          onClick={() => void runLiveEvaluation()}
                          className="ds-btn-secondary inline-flex h-7 cursor-pointer items-center gap-1 px-2.5 text-xs disabled:opacity-45"
                        >
                          <Play className="h-3 w-3" />
                          <span>{evalRunning ? 'Running…' : 'Run Live Preview'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const encoded = encodeURIComponent(editableOutput)
                            if (workspace === 'image') router.push(`/workspace/image?prompt=${encoded}`)
                            else if (workspace === 'research') router.push(`/workspace/research?q=${encoded}`)
                            else if (workspace === 'workflows') setActiveTab('workflows')
                            else if (workspace === 'data-lab') router.push(`/workspace/data-lab`)
                            else if (workspace === 'agents') router.push(`/workspace/agents`)
                            else router.push(`/workspace/chat?prompt=${encoded}`)
                          }}
                          className="ds-btn-primary inline-flex h-7 cursor-pointer items-center gap-1 px-2.5 text-xs"
                        >
                          <MessageSquare className="h-3 w-3" />
                          <span>Open in {WORKSPACE_LABELS[workspace]}</span>
                        </button>
                      </div>
                    </div>

                    {compileNotice && (
                      <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
                        {compileNotice}
                      </div>
                    )}

                    <textarea
                      rows={9}
                      value={editableOutput}
                      onChange={(e) => setEditableOutput(e.target.value)}
                      aria-label="Optimized prompt editor"
                      data-testid="ai-studio-engineered-output"
                      className="w-full rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-2)] p-3 font-mono text-xs leading-relaxed text-[var(--ds-text)] outline-none focus:border-[var(--ds-line-strong)]"
                    />

                    {/* 1-Click Iterative Prompt Engineering Refinements */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] text-[var(--ds-text-3)] mr-1">Refine with AI:</span>
                      {[
                        { label: 'More Detailed', note: 'Expand with deeper domain specifics, edge cases, and clear rubric.' },
                        { label: 'Shorter & Punchier', note: 'Compress by 40% while keeping every core constraint and output format.' },
                        { label: 'Add Step-by-Step', note: 'Add explicit numbered reasoning steps and verification checkpoints.' },
                        { label: 'Strict JSON Output', note: 'Specify an exact JSON output schema with typed keys and no prose wrapper.' },
                      ].map((chip) => (
                        <button
                          key={chip.label}
                          type="button"
                          disabled={busy}
                          onClick={() => void runCompile(editableOutput || inputPrompt, workspace, chip.note)}
                          className="cursor-pointer rounded-full border border-[var(--ds-line)] bg-[var(--ds-panel-2)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--ds-text-2)] hover:border-[var(--ds-line-strong)] hover:text-[var(--ds-text)] disabled:opacity-45"
                        >
                          {chip.label}
                        </button>
                      ))}
                    </div>

                    {Array.isArray(result.improvements) && result.improvements.length > 0 && (
                      <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/8 px-3 py-2.5 space-y-1">
                        <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                          What AI Prompt Engineering Upgraded
                        </div>
                        <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-[var(--ds-text-2)]">
                          {result.improvements.map((imp, idx) => (
                            <li key={idx}>{imp}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {evalOutput && (
                      <div
                        data-testid="ai-studio-inline-preview"
                        className={`rounded-lg border p-3 text-xs space-y-1.5 ${
                          evalOutput.ok
                            ? 'border-[var(--ds-line-strong)] bg-[var(--ds-panel-2)]'
                            : 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
                          <span>
                            {evalOutput.ok ? `Live AI Output (${evalOutput.modelLabel})` : 'Live Preview Error'}
                          </span>
                          {evalOutput.latencyMs ? (
                            <span className="font-mono text-[var(--ds-text-3)]">{evalOutput.latencyMs}ms</span>
                          ) : null}
                        </div>
                        <div className="max-h-60 overflow-auto whitespace-pre-wrap text-xs leading-relaxed text-[var(--ds-text)]">
                          {evalOutput.ok ? evalOutput.output : evalOutput.error}
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--ds-text-3)]">
                      <span>
                        Engine: {result.source === 'live-model' ? `Live Model (${result.modelUsed})` : 'Deterministic Compiler'} · Validation: {result.validationMode}
                      </span>
                      {result.repairedAutomatically && (
                        <span className="font-medium text-emerald-600 dark:text-emerald-400">
                          Auto-repaired incompatible settings
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Semantic Prompt Debugger & Structured Task Spec */}
                  <div className="space-y-4">
                    <div className="rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-4 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <h2 className="text-xs font-semibold text-[var(--ds-text)]">Semantic Prompt Debugger</h2>
                        <span className="font-mono text-[11px] text-[var(--ds-text-3)]">
                          {result.diagnostics.length} finding{result.diagnostics.length === 1 ? '' : 's'}
                        </span>
                      </div>

                      {result.diagnostics.length === 0 ? (
                        <div
                          style={
                            !isStatic
                              ? { animation: 'omniChipPop 220ms cubic-bezier(0.34, 1.56, 0.64, 1) both' }
                              : undefined
                          }
                          className="flex items-center gap-2 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300"
                        >
                          <CheckCircle2 className="h-4 w-4 shrink-0" />
                          <span>No semantic mismatches, contradictions, or injection patterns detected.</span>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {result.diagnostics.map((d, idx) => (
                            <div
                              key={d.id}
                              style={
                                !isStatic
                                  ? {
                                      animation: 'omniChipPop 220ms cubic-bezier(0.34, 1.56, 0.64, 1) both',
                                      animationDelay: `${Math.min(idx, 6) * 40}ms`,
                                    }
                                  : undefined
                              }
                              className={`rounded-lg border p-2.5 text-xs ${
                                d.severity === 'error'
                                  ? 'border-red-500/25 bg-red-500/8 text-red-700 dark:text-red-300'
                                  : 'border-amber-500/25 bg-amber-500/8 text-amber-700 dark:text-amber-300'
                              }`}
                            >
                              <div className="flex items-center gap-1.5 font-semibold">
                                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                                <span>{d.title}</span>
                              </div>
                              <p className="mt-1 text-[11px] opacity-90">{d.detail}</p>
                              {d.suggestion && (
                                <p className="mt-1 text-[11px] font-medium">Fix: {d.suggestion}</p>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-4 space-y-2">
                      <h2 className="text-xs font-semibold text-[var(--ds-text)]">Task Specification</h2>
                      <dl className="space-y-1.5 text-xs">
                        <div className="flex justify-between gap-2">
                          <dt className="text-[var(--ds-text-3)]">Category</dt>
                          <dd className="font-medium text-[var(--ds-text)]">{result.taskSpec.taskCategory}</dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-[var(--ds-text-3)]">Capabilities</dt>
                          <dd className="text-right font-mono text-[11px] text-[var(--ds-text-2)]">
                            {result.taskSpec.targetCapabilityRequirements.join(', ')}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[var(--ds-text-3)]">Expected Output</dt>
                          <dd className="mt-0.5 text-[11px] text-[var(--ds-text-2)]">
                            {result.taskSpec.outputFormat}
                          </dd>
                        </div>
                      </dl>
                    </div>
                  </div>
                </MessageLayoutTransition>
              ) : (
                <Suspense fallback={null}>
                  <PondRipple intensity={0.45} className="rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)]/70 p-6">
                    <div className="max-w-lg space-y-1.5">
                      <p className="text-sm font-semibold text-[var(--ds-text)]">
                        Start with a single phrase or full brief
                      </p>
                      <p className="text-xs leading-relaxed text-[var(--ds-text-2)]">
                        AI Studio detects the task domain, selects a compatible target model family, checks for semantic contradictions or modality mismatches, and builds a clean instruction ready for Chat, Research, Media, or Workflows.
                      </p>
                    </div>
                  </PondRipple>
                </Suspense>
              )}
            </div>
          )}

          {/* 2. WORKFLOWS VIEW */}
          {activeTab === 'workflows' && (
            <VisualWorkflowCanvas
              availableModels={targetModels.map((m) => ({
                id: m.id,
                displayName: m.displayName,
                providerName: m.providerName,
              }))}
            />
          )}

          {/* 3. ORCHESTRATION VIEW (Paperclip) */}
          {activeTab === 'orchestration' && <PaperclipOrchestrationCenter />}

          {/* 4. LIBRARY VIEW */}
          {activeTab === 'library' && (
            <div className="space-y-4">
              <input
                value={libraryQuery}
                onChange={(e) => setLibraryQuery(e.target.value)}
                placeholder="Search saved prompts and curated templates…"
                className="h-9 w-full max-w-md rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel)] px-3 text-xs text-[var(--ds-text)] outline-none focus:border-[var(--ds-line-strong)]"
              />

              {savedPrompts.length > 0 && (
                <div className="space-y-2">
                  <h2 className="text-xs font-semibold text-[var(--ds-text)]">
                    Saved Prompts ({savedPrompts.length})
                  </h2>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {savedPrompts.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-3.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              const safeWs = normalizeActiveWorkspaceTarget(item.workspace)
                              setInputPrompt(item.originalPrompt)
                              setWorkspace(safeWs)
                              setEditableOutput(item.optimizedPrompt)
                              setActiveTab('create')
                              void runCompile(item.originalPrompt, safeWs)
                            }}
                            className="min-w-0 flex-1 cursor-pointer text-left"
                          >
                            <p className="truncate text-xs font-semibold text-[var(--ds-text)]">{item.title}</p>
                            <p className="mt-0.5 text-[11px] text-[var(--ds-text-3)]">
                              {item.taskCategory} · {item.savedAt}
                            </p>
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteSavedPrompt(item.id)}
                            aria-label="Delete saved prompt"
                            className="cursor-pointer rounded p-1 text-[var(--ds-text-3)] hover:text-red-500"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <h2 className="text-xs font-semibold text-[var(--ds-text)]">
                  Curated Templates ({filteredTemplates.length})
                </h2>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {filteredTemplates.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => {
                        const safeWs = normalizeActiveWorkspaceTarget(tpl.workspace)
                        setInputPrompt(tpl.prompt)
                        setWorkspace(safeWs)
                        setActiveTab('create')
                        void runCompile(tpl.prompt, safeWs)
                      }}
                      className="cursor-pointer rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-4 text-left transition-colors hover:border-[var(--ds-line-strong)]"
                    >
                      <span className="text-[10px] font-medium uppercase tracking-wider text-[var(--ds-text-3)]">
                        {tpl.category}
                      </span>
                      <p className="mt-1 text-xs font-semibold text-[var(--ds-text)]">{tpl.title}</p>
                      <p className="mt-1 line-clamp-2 text-[11px] text-[var(--ds-text-2)]">{tpl.description}</p>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 5. EVALUATE VIEW */}
          {activeTab === 'evaluate' && (
            <PanelResizeSpring
              defaultRatio={56}
              left={
              <div className="rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CharacterStagger as="h2" text="Live Prompt Evaluation" className="text-xs font-semibold text-[var(--ds-text)]" />
                  <select
                    aria-label="Target model for evaluation"
                    value={selectedTargetModelId}
                    onChange={(e) => setSelectedTargetModelId(e.target.value)}
                    className="h-8 rounded-md border border-[var(--ds-line)] bg-[var(--ds-panel-2)] px-2.5 text-xs text-[var(--ds-text)]"
                  >
                    {targetModels.length === 0 ? (
                      <option value="">No operational models configured</option>
                    ) : (
                      targetModels.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.displayName} ({m.providerName})
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <textarea
                  rows={6}
                  value={editableOutput || inputPrompt}
                  onChange={(e) => setEditableOutput(e.target.value)}
                  placeholder="Enter or compile a prompt to evaluate against a configured model…"
                  className="w-full rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-2)] p-3 font-mono text-xs text-[var(--ds-text)] outline-none"
                />

                <button
                  type="button"
                  onClick={() => void runLiveEvaluation()}
                  disabled={evalRunning || !(editableOutput || inputPrompt).trim()}
                  className="ds-btn-primary inline-flex h-8 cursor-pointer items-center gap-1.5 px-3 text-xs font-medium disabled:opacity-45"
                >
                  <Play className="h-3.5 w-3.5" />
                  <span>{evalRunning ? 'Running Evaluation…' : 'Run Live Evaluation'}</span>
                </button>

                {evalOutput && (
                  <div
                    className={`rounded-lg border p-3 text-xs ${
                      evalOutput.ok
                        ? 'border-emerald-500/25 bg-emerald-500/8'
                        : 'border-amber-500/25 bg-amber-500/8'
                    }`}
                  >
                    {evalOutput.ok ? (
                      <>
                        <p className="font-semibold text-[var(--ds-text)]">
                          {evalOutput.modelLabel} · {evalOutput.latencyMs}ms
                        </p>
                        <pre className="mt-2 whitespace-pre-wrap font-sans text-xs text-[var(--ds-text-2)]">
                          {evalOutput.output}
                        </pre>
                      </>
                    ) : (
                      <p className="text-amber-700 dark:text-amber-300">
                        {evalOutput.error || 'Evaluation provider unavailable.'}
                      </p>
                    )}
                  </div>
                )}
              </div>
              }
              right={
              <div className="rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-4 space-y-3">
                <h2 className="text-xs font-semibold text-[var(--ds-text)]">Quality Criteria Checklist</h2>
                {result ? (
                  <div className="space-y-2">
                    {result.evaluation.criteria.map((c) => (
                      <div
                        key={c.id}
                        className="flex items-start justify-between gap-2 rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-2)]/60 p-2.5 text-xs"
                      >
                        <div>
                          <p className="font-medium text-[var(--ds-text)]">{c.label}</p>
                          <p className="text-[11px] text-[var(--ds-text-3)]">{c.evidence}</p>
                        </div>
                        <span
                          className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                            c.passed
                              ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
                              : 'bg-amber-500/12 text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {c.passed ? 'PASS' : 'CHECK'}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[var(--ds-text-2)]">
                    Compile a prompt in the Create tab to inspect measurable quality criteria here.
                  </p>
                )}
              </div>
              }
            />
          )}
        </LiquidMorphTransition>
        </HorizontalPanelWipe>
      </div>
    </div>
  )
}
