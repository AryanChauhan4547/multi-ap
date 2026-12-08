'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useGsapChoreography } from '@/components/motion/useGsapChoreography'
import {
  AlertTriangle,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  Download,
  History,
  Info,
  Maximize2,
  Minimize2,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Play,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Terminal,
  Wand2,
} from 'lucide-react'
import {
  ACTIVE_TARGET_FAMILIES,
  ACTIVE_WORKSPACE_TARGETS,
  compilePrompt,
  interpolatePromptVariables,
  normalizeActiveTargetFamily,
  normalizeActiveWorkspaceTarget,
  PROMPT_LIBRARY_TEMPLATES,
  TARGET_FAMILY_LABELS,
  TOOL_MODE_LABELS,
  WORKSPACE_LABELS,
  type PromptCompileResult,
  type PromptRevision,
  type PromptStrategy,
  type PromptTargetFamily,
  type PromptToolMode,
  type PromptWorkspaceTarget,
} from '@/lib/prompt-intelligence'

const REVISIONS_STORAGE_KEY = 'omniai-prompt-studio-revisions-v1'

type CenterTab = 'optimized' | 'diff' | 'variables' | 'variations'

interface LiveTestOutput {
  status: 'idle' | 'running' | 'done' | 'unavailable'
  modelLabel?: string
  latencyMs?: number
  promptTokensEstimate?: number
  outputTokensEstimate?: number
  output?: string
  error?: string
}

const ALL_WORKSPACES = ACTIVE_WORKSPACE_TARGETS
const ALL_MODES = Object.keys(TOOL_MODE_LABELS) as PromptToolMode[]
const ALL_FAMILIES = ACTIVE_TARGET_FAMILIES
const ALL_STRATEGIES: PromptStrategy[] = ['auto', 'concise', 'structured', 'analytical', 'technical', 'creative', 'minimal']

export function PromptStudioWorkspace() {
  const [title, setTitle] = useState('Untitled Prompt')
  const [originalPrompt, setOriginalPrompt] = useState('Summarize the quarterly roadmap')
  const [workspace, setWorkspace] = useState<PromptWorkspaceTarget>('chat')
  const [mode, setMode] = useState<PromptToolMode>('auto')
  const [targetFamily, setTargetFamily] = useState<PromptTargetFamily>('general')
  const [strategy, setStrategy] = useState<PromptStrategy>('auto')
  const [rawMode, setRawMode] = useState(false)

  // Optional context fields
  const [selectedFile, setSelectedFile] = useState('src/app/api/prompt-intelligence/route.ts')
  const [errorText, setErrorText] = useState('')
  const [previousOutput, setPreviousOutput] = useState('')

  // Editable compiled output + tabs
  const [manualEdit, setManualEdit] = useState<{ base: string; text: string } | null>(null)
  const [centerTab, setCenterTab] = useState<CenterTab>('optimized')
  const [varValues, setVarValues] = useState<Record<string, string>>({})

  // Layout controls
  const [leftOpen, setLeftOpen] = useState(true)
  const [rightOpen, setRightOpen] = useState(true)
  const [bottomOpen, setBottomOpen] = useState(false)
  const [distractionFree, setDistractionFree] = useState(false)
  const [libraryOpen, setLibraryOpen] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [libraryQuery, setLibraryQuery] = useState('')

  // Persistence & feedback
  const [revisions, setRevisions] = useState<PromptRevision[]>([])
  const [saveNotice, setSaveNotice] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [testResult, setTestResult] = useState<LiveTestOutput>({ status: 'idle' })

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(REVISIONS_STORAGE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw) as PromptRevision[]
        // Sync persisted revisions after client hydration.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        if (Array.isArray(parsed)) setRevisions(parsed.slice(0, 40))
      }
    } catch {
      // Ignore storage errors
    }
  }, [])

  const compiled: PromptCompileResult = useMemo(
    () =>
      compilePrompt({
        prompt: originalPrompt || ' ',
        workspace,
        mode,
        targetFamily,
        strategy,
        rawMode,
        context: {
          selectedFile: selectedFile.trim() || undefined,
          errorText: errorText.trim() || undefined,
          previousOutput: previousOutput.trim() || undefined,
        },
      }),
    [errorText, mode, originalPrompt, previousOutput, rawMode, selectedFile, strategy, targetFamily, workspace],
  )

  const editedOutput =
    manualEdit && manualEdit.base === compiled.optimizedPrompt
      ? manualEdit.text
      : compiled.optimizedPrompt

  const setEditedOutput = useCallback(
    (nextText: string) => {
      setManualEdit({ base: compiled.optimizedPrompt, text: nextText })
    },
    [compiled.optimizedPrompt],
  )

  const interpolated = useMemo(
    () => interpolatePromptVariables(editedOutput, compiled.variables, varValues),
    [compiled.variables, editedOutput, varValues],
  )

  const handleSaveRevision = useCallback(() => {
    const rev: PromptRevision = {
      id: `rev-${Date.now()}`,
      promptId: title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'prompt',
      version: revisions.length + 1,
      title: title.trim() || 'Untitled Prompt',
      originalPrompt,
      optimizedPrompt: editedOutput,
      workspace,
      mode,
      targetFamily,
      strategy,
      variables: compiled.variables,
      createdAt: new Date().toISOString(),
    }
    const next = [rev, ...revisions].slice(0, 40)
    setRevisions(next)
    try {
      window.localStorage.setItem(REVISIONS_STORAGE_KEY, JSON.stringify(next))
    } catch {
      // Ignore storage write errors
    }
    setSaveNotice(`Saved v${rev.version}`)
    setTimeout(() => setSaveNotice(null), 2200)
  }, [compiled.variables, editedOutput, mode, originalPrompt, revisions, strategy, targetFamily, title, workspace])

  const handleRestoreRevision = useCallback(
    (rev: PromptRevision) => {
      const nextCompiled = compilePrompt({
        prompt: rev.originalPrompt || ' ',
        workspace: rev.workspace,
        mode: rev.mode,
        targetFamily: rev.targetFamily,
        strategy: rev.strategy,
        rawMode: false,
        context: {
          selectedFile: selectedFile.trim() || undefined,
          errorText: errorText.trim() || undefined,
          previousOutput: previousOutput.trim() || undefined,
        },
      })
      setTitle(rev.title)
      setOriginalPrompt(rev.originalPrompt)
      setWorkspace(normalizeActiveWorkspaceTarget(rev.workspace))
      setMode(rev.mode)
      setTargetFamily(normalizeActiveTargetFamily(rev.targetFamily))
      setStrategy(rev.strategy)
      setRawMode(false)
      setManualEdit(
        rev.optimizedPrompt !== nextCompiled.optimizedPrompt
          ? { base: nextCompiled.optimizedPrompt, text: rev.optimizedPrompt }
          : null,
      )
      setHistoryOpen(false)
    },
    [errorText, previousOutput, selectedFile],
  )

  const handleRunLiveTest = useCallback(async () => {
    setBottomOpen(true)
    setTestResult({ status: 'running' })
    try {
      const res = await fetch('/api/prompt-intelligence', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'test',
          prompt: interpolated.rendered,
          workspace,
          targetFamily,
        }),
      })
      const data = await res.json()
      if (res.ok && data.ok) {
        setTestResult({
          status: 'done',
          modelLabel: data.modelLabel,
          latencyMs: data.latencyMs,
          promptTokensEstimate: data.promptTokensEstimate,
          outputTokensEstimate: data.outputTokensEstimate,
          output: data.output,
        })
      } else {
        setTestResult({
          status: 'unavailable',
          latencyMs: data.latencyMs,
          promptTokensEstimate: data.promptTokensEstimate,
          error: data.error || 'No operational model reachable.',
        })
      }
    } catch {
      setTestResult({
        status: 'unavailable',
        error: 'Unable to reach /api/prompt-intelligence test endpoint.',
      })
    }
  }, [interpolated.rendered, targetFamily, workspace])

  const handleExport = useCallback(() => {
    const payload = {
      title,
      workspace,
      mode,
      targetFamily,
      strategy,
      originalPrompt,
      optimizedPrompt: editedOutput,
      interpolatedPrompt: interpolated.rendered,
      variables: compiled.variables,
      evaluation: compiled.evaluation,
      exportedAt: new Date().toISOString(),
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${(title || 'prompt').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`
    a.click()
    URL.revokeObjectURL(url)
  }, [compiled.evaluation, compiled.variables, editedOutput, interpolated.rendered, mode, originalPrompt, strategy, targetFamily, title, workspace])

  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(interpolated.rendered)
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch {
      // Ignore
    }
  }, [interpolated.rendered])

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey
      if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault()
        handleSaveRevision()
      } else if (mod && e.key === 'Enter') {
        e.preventDefault()
        void handleRunLiveTest()
      } else if (mod && e.shiftKey && e.key.toLowerCase() === 'd') {
        e.preventDefault()
        setDistractionFree((prev) => !prev)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [handleRunLiveTest, handleSaveRevision])

  const filteredTemplates = useMemo(() => {
    const q = libraryQuery.trim().toLowerCase()
    if (!q) return PROMPT_LIBRARY_TEMPLATES
    return PROMPT_LIBRARY_TEMPLATES.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q),
    )
  }, [libraryQuery])

  const showLeft = !distractionFree && leftOpen
  const showRight = !distractionFree && rightOpen
  const studioRef = useRef<HTMLDivElement>(null)
  useGsapChoreography(studioRef, 'gsap-stagger-list-cascade')

  return (
    <div
      ref={studioRef}
      data-motion-id="MOTION-000354"
      className="omni-section-settle flex h-full min-h-[calc(100vh-3.5rem)] flex-col bg-[var(--ds-bg)] text-[var(--ds-text)]"
    >
      {/* Top Toolbar */}
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--ds-line)] bg-[var(--ds-panel)] px-4 py-2.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--ds-panel-2)] text-[var(--ds-ai)]">
            <Sparkles className="h-4 w-4" />
          </div>
          <input
            aria-label="Prompt title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-44 rounded-md border border-transparent bg-transparent px-1.5 py-1 text-sm font-semibold text-[var(--ds-text)] hover:border-[var(--ds-line)] focus:border-[var(--ds-accent)] focus:bg-[var(--ds-bg)] focus:outline-none sm:w-56"
          />
          {saveNotice && (
            <span
              data-motion-id="MOTION-000355"
              className="omni-tab-enter rounded-md bg-[var(--ds-panel-2)] px-2 py-0.5 text-[11px] font-medium text-[var(--ds-success)]"
            >
              {saveNotice}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setLibraryOpen((p) => !p)}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--ds-line)] bg-[var(--ds-panel-2)] px-2.5 text-xs font-medium text-[var(--ds-text)] hover:bg-[var(--ds-hover)]"
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>Library</span>
          </button>

          <button
            type="button"
            onClick={() => setHistoryOpen((p) => !p)}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--ds-line)] bg-[var(--ds-panel-2)] px-2.5 text-xs font-medium text-[var(--ds-text)] hover:bg-[var(--ds-hover)]"
          >
            <History className="h-3.5 w-3.5" />
            <span>History ({revisions.length})</span>
          </button>

          <button
            type="button"
            onClick={handleSaveRevision}
            title="Save revision (Cmd/Ctrl+S)"
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--ds-line)] px-2.5 text-xs font-medium text-[var(--ds-text-2)] hover:bg-[var(--ds-hover)] hover:text-[var(--ds-text)]"
          >
            <Save className="h-3.5 w-3.5" />
            <span>Save</span>
          </button>

          <button
            type="button"
            onClick={handleExport}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--ds-line)] px-2.5 text-xs font-medium text-[var(--ds-text-2)] hover:bg-[var(--ds-hover)] hover:text-[var(--ds-text)]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export</span>
          </button>

          <div className="mx-1 h-4 w-px bg-[var(--ds-line)]" />

          <button
            type="button"
            onClick={() => setLeftOpen((p) => !p)}
            aria-label="Toggle input panel"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--ds-text-2)] hover:bg-[var(--ds-hover)]"
          >
            {showLeft ? <PanelLeftClose className="h-4 w-4" /> : <PanelLeftOpen className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={() => setRightOpen((p) => !p)}
            aria-label="Toggle evaluation inspector"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--ds-text-2)] hover:bg-[var(--ds-hover)]"
          >
            {showRight ? <PanelRightClose className="h-4 w-4" /> : <PanelRightOpen className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={() => setDistractionFree((p) => !p)}
            aria-label="Toggle distraction-free mode"
            title="Distraction-free mode (Cmd/Ctrl+Shift+D)"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--ds-text-2)] hover:bg-[var(--ds-hover)]"
          >
            {distractionFree ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={() => void handleRunLiveTest()}
            title="Run prompt test against configured model (Cmd/Ctrl+Enter)"
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[var(--ds-accent)] px-3 text-xs font-semibold text-white transition-opacity hover:opacity-95"
          >
            <Play className="h-3.5 w-3.5" />
            <span>Test Prompt</span>
          </button>
        </div>
      </header>

      {/* Template Library Drawer */}
      {libraryOpen && (
        <div className="border-b border-[var(--ds-line)] bg-[var(--ds-panel-2)] px-4 py-3">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <div className="relative flex-1 max-w-sm">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[var(--ds-text-3)]" />
              <input
                value={libraryQuery}
                onChange={(e) => setLibraryQuery(e.target.value)}
                placeholder="Search prompt templates..."
                className="h-8 w-full rounded-md border border-[var(--ds-line)] bg-[var(--ds-panel)] pl-8 pr-3 text-xs text-[var(--ds-text)] focus:border-[var(--ds-accent)] focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => setLibraryOpen(false)}
              className="text-xs text-[var(--ds-text-2)] hover:text-[var(--ds-text)]"
            >
              Close
            </button>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {filteredTemplates.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => {
                  setTitle(tpl.title)
                  setOriginalPrompt(tpl.prompt)
                  setWorkspace(normalizeActiveWorkspaceTarget(tpl.workspace))
                  setTargetFamily(normalizeActiveTargetFamily(tpl.targetFamily))
                  setStrategy(tpl.strategy)
                  setMode('generate')
                  setLibraryOpen(false)
                }}
                className="rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel)] p-3 text-left transition-colors hover:border-[var(--ds-line-strong)] hover:bg-[var(--ds-hover)]"
              >
                <div className="mb-1 flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--ds-text)]">{tpl.title}</span>
                  <span className="rounded bg-[var(--ds-panel-2)] px-1.5 py-0.5 text-[10px] text-[var(--ds-text-2)]">
                    {tpl.category}
                  </span>
                </div>
                <p className="text-[11px] text-[var(--ds-text-2)]">{tpl.description}</p>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Version History Drawer */}
      {historyOpen && (
        <div className="border-b border-[var(--ds-line)] bg-[var(--ds-panel-2)] px-4 py-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--ds-text)]">Saved Revisions</span>
            <button
              type="button"
              onClick={() => setHistoryOpen(false)}
              className="text-xs text-[var(--ds-text-2)] hover:text-[var(--ds-text)]"
            >
              Close
            </button>
          </div>
          {revisions.length === 0 ? (
            <p className="text-xs text-[var(--ds-text-3)]">
              No saved revisions yet. Click Save (or press Cmd/Ctrl+S) to snapshot your current prompt.
            </p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {revisions.slice(0, 9).map((rev) => (
                <div
                  key={rev.id}
                  className="flex items-center justify-between rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel)] p-2.5"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-[var(--ds-text)]">
                      v{rev.version} · {rev.title}
                    </div>
                    <div className="text-[11px] text-[var(--ds-text-3)]">
                      {rev.workspace} · {rev.targetFamily}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRestoreRevision(rev)}
                    className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md border border-[var(--ds-line)] px-2 text-[11px] font-medium text-[var(--ds-text)] hover:bg-[var(--ds-hover)]"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Restore
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Main 3-Pane Workspace */}
      <div className="grid flex-1 min-h-0 grid-cols-1 lg:grid-cols-12">
        {/* LEFT PANE: Original Input, Context, Tool & Model Controls */}
        {showLeft && (
          <section
            aria-label="Original Prompt and Configuration"
            className="flex flex-col gap-3 border-b border-[var(--ds-line)] bg-[var(--ds-sidebar)] p-4 lg:col-span-4 lg:border-b-0 lg:border-r"
          >
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label htmlFor="prompt-studio-input" className="text-xs font-semibold text-[var(--ds-text)]">
                  Original Instruction
                </label>
                <span className="font-mono text-[11px] tabular-nums text-[var(--ds-text-3)]">
                  ~{compiled.tokenEstimateBefore} est. tokens · {compiled.detectedLanguage.language}
                </span>
              </div>
              <textarea
                id="prompt-studio-input"
                value={originalPrompt}
                onChange={(e) => setOriginalPrompt(e.target.value)}
                rows={5}
                placeholder='Type a single word ("Car", "Fix"), Hinglish ("mujhe ek dashboard chahiye"), or a full specification...'
                className="w-full resize-y rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel)] p-3 text-sm text-[var(--ds-text)] focus:border-[var(--ds-accent)] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="ps-workspace" className="mb-1 block text-[11px] font-medium text-[var(--ds-text-2)]">
                  Workspace
                </label>
                <select
                  id="ps-workspace"
                  value={workspace}
                  onChange={(e) => setWorkspace(e.target.value as PromptWorkspaceTarget)}
                  className="h-8 w-full rounded-md border border-[var(--ds-line)] bg-[var(--ds-panel)] px-2 text-xs text-[var(--ds-text)]"
                >
                  {ALL_WORKSPACES.map((ws) => (
                    <option key={ws} value={ws}>
                      {WORKSPACE_LABELS[ws]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="ps-mode" className="mb-1 block text-[11px] font-medium text-[var(--ds-text-2)]">
                  Intelligence Tool
                </label>
                <select
                  id="ps-mode"
                  value={mode}
                  onChange={(e) => {
                    const nextMode = e.target.value as PromptToolMode
                    setMode(nextMode)
                    if (nextMode === 'variations') setCenterTab('variations')
                  }}
                  className="h-8 w-full rounded-md border border-[var(--ds-line)] bg-[var(--ds-panel)] px-2 text-xs text-[var(--ds-text)]"
                >
                  {ALL_MODES.map((m) => (
                    <option key={m} value={m}>
                      {TOOL_MODE_LABELS[m]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="ps-family" className="mb-1 block text-[11px] font-medium text-[var(--ds-text-2)]">
                  Target Model Family
                </label>
                <select
                  id="ps-family"
                  value={targetFamily}
                  onChange={(e) => setTargetFamily(e.target.value as PromptTargetFamily)}
                  className="h-8 w-full rounded-md border border-[var(--ds-line)] bg-[var(--ds-panel)] px-2 text-xs text-[var(--ds-text)]"
                >
                  {ALL_FAMILIES.map((f) => (
                    <option key={f} value={f}>
                      {TARGET_FAMILY_LABELS[f]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="ps-strategy" className="mb-1 block text-[11px] font-medium text-[var(--ds-text-2)]">
                  Strategy
                </label>
                <select
                  id="ps-strategy"
                  value={strategy}
                  onChange={(e) => setStrategy(e.target.value as PromptStrategy)}
                  className="h-8 w-full rounded-md border border-[var(--ds-line)] bg-[var(--ds-panel)] px-2 text-xs text-[var(--ds-text)]"
                >
                  {ALL_STRATEGIES.map((s) => (
                    <option key={s} value={s}>
                      {s.charAt(0).toUpperCase() + s.slice(1)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <label className="flex cursor-pointer items-center justify-between rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel)] px-3 py-2 text-xs">
              <span className="font-medium text-[var(--ds-text)]">Raw Prompt Mode (Pass-Through)</span>
              <input
                type="checkbox"
                checked={rawMode}
                onChange={(e) => setRawMode(e.target.checked)}
                className="h-4 w-4 accent-[var(--ds-accent)]"
              />
            </label>

            {/* Scoped Context Inputs */}
            <details className="rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel)] p-3">
              <summary className="cursor-pointer text-xs font-semibold text-[var(--ds-text)]">
                Optional Authorized Context (File, Error, Prior Output)
              </summary>
              <div className="mt-2.5 space-y-2">
                <input
                  value={selectedFile}
                  onChange={(e) => setSelectedFile(e.target.value)}
                  placeholder="Selected file path (e.g., src/components/chat-composer.tsx)"
                  className="h-8 w-full rounded-md border border-[var(--ds-line)] bg-[var(--ds-bg)] px-2.5 text-xs text-[var(--ds-text)]"
                />
                <input
                  value={errorText}
                  onChange={(e) => setErrorText(e.target.value)}
                  placeholder="Observed error or stack snippet"
                  className="h-8 w-full rounded-md border border-[var(--ds-line)] bg-[var(--ds-bg)] px-2.5 text-xs text-[var(--ds-text)]"
                />
                <textarea
                  value={previousOutput}
                  onChange={(e) => setPreviousOutput(e.target.value)}
                  rows={2}
                  placeholder="Previous AI response (used when refining with 'Better')"
                  className="w-full rounded-md border border-[var(--ds-line)] bg-[var(--ds-bg)] p-2 text-xs text-[var(--ds-text)]"
                />
              </div>
            </details>
          </section>
        )}

        {/* CENTER PANE: Editable Optimized Prompt, Diff, Variables, Variations */}
        <section
          aria-label="Optimized Prompt Editor"
          className={`flex flex-col p-4 ${
            showLeft && showRight
              ? 'lg:col-span-5'
              : showLeft || showRight
                ? 'lg:col-span-8'
                : 'lg:col-span-12'
          }`}
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-2)] p-0.5">
              {(
                [
                  { id: 'optimized', label: 'Optimized' },
                  { id: 'diff', label: 'Diff' },
                  { id: 'variables', label: `Variables (${compiled.variables.length})` },
                  { id: 'variations', label: 'Variations' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setCenterTab(tab.id)
                    if (tab.id === 'variations' && mode !== 'variations') {
                      setMode('variations')
                    }
                  }}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    centerTab === tab.id
                      ? 'bg-[var(--ds-panel)] text-[var(--ds-text)] shadow-sm'
                      : 'text-[var(--ds-text-2)] hover:text-[var(--ds-text)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <span className="font-mono text-[11px] tabular-nums text-[var(--ds-text-3)]">
                ~{compiled.tokenEstimateAfter} est. tokens
              </span>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--ds-line)] bg-[var(--ds-panel)] px-2.5 text-xs font-medium text-[var(--ds-text)] hover:bg-[var(--ds-hover)]"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-[var(--ds-success)]" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          </div>

          {compiled.passThrough && (
            <div className="mb-3 rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-2)] px-3 py-2 text-xs text-[var(--ds-text-2)]">
              <span className="font-semibold text-[var(--ds-text)]">Pass-through active:</span>{' '}
              {compiled.passThroughReason}
            </div>
          )}

          {centerTab === 'optimized' && (
            <div className="flex flex-1 flex-col gap-3">
              <textarea
                aria-label="Editable optimized prompt"
                value={editedOutput}
                onChange={(e) => setEditedOutput(e.target.value)}
                rows={14}
                className="min-h-[260px] flex-1 resize-y rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-3.5 font-mono text-xs leading-relaxed text-[var(--ds-text)] focus:border-[var(--ds-accent)] focus:outline-none"
              />
              {compiled.sections.length > 1 && (
                <div className="flex flex-wrap gap-1.5">
                  {compiled.sections.map((sec, idx) => (
                    <span
                      key={`${sec.heading}-${idx}`}
                      className="rounded-md border border-[var(--ds-line)] bg-[var(--ds-panel-2)] px-2 py-0.5 text-[11px] text-[var(--ds-text-2)]"
                    >
                      {sec.heading}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {centerTab === 'diff' && (
            <div className="flex-1 overflow-auto rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-4 font-mono text-xs leading-relaxed">
              {compiled.diff.map((seg, i) => (
                <span
                  key={i}
                  className={
                    seg.type === 'added'
                      ? 'rounded bg-emerald-500/15 px-0.5 text-emerald-700 dark:text-emerald-300'
                      : seg.type === 'removed'
                        ? 'rounded bg-rose-500/15 px-0.5 text-rose-700 line-through dark:text-rose-300'
                        : 'text-[var(--ds-text)]'
                  }
                >
                  {seg.text}
                </span>
              ))}
            </div>
          )}

          {centerTab === 'variables' && (
            <div className="flex flex-1 flex-col gap-3">
              {compiled.variables.length === 0 ? (
                <div className="rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-4 text-xs text-[var(--ds-text-2)]">
                  No template variables found. Add placeholders like <code className="font-mono">{'{{audience}}'}</code>{' '}
                  or <code className="font-mono">{'{{file_path}}'}</code> to parameterize your prompt.
                </div>
              ) : (
                <>
                  <div className="space-y-2">
                    {compiled.variables.map((v) => (
                      <div key={v.name} className="grid grid-cols-3 items-center gap-2">
                        <label htmlFor={`var-${v.name}`} className="font-mono text-xs text-[var(--ds-text)]">
                          {`{{${v.name}}}`}
                        </label>
                        <input
                          id={`var-${v.name}`}
                          value={varValues[v.name] ?? v.defaultValue}
                          onChange={(e) =>
                            setVarValues((prev) => ({ ...prev, [v.name]: e.target.value }))
                          }
                          placeholder={v.description || `Enter ${v.name}`}
                          className="col-span-2 h-8 rounded-md border border-[var(--ds-line)] bg-[var(--ds-panel)] px-2.5 text-xs text-[var(--ds-text)]"
                        />
                      </div>
                    ))}
                  </div>
                  <div className="rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel-2)] p-3">
                    <div className="mb-1 text-[11px] font-semibold text-[var(--ds-text-2)]">
                      Interpolated Preview
                    </div>
                    <pre className="whitespace-pre-wrap font-mono text-xs text-[var(--ds-text)]">
                      {interpolated.rendered}
                    </pre>
                  </div>
                </>
              )}
            </div>
          )}

          {centerTab === 'variations' && (
            <div className="space-y-2.5 overflow-auto">
              {(compiled.variations.length > 0
                ? compiled.variations
                : compilePrompt({
                    prompt: originalPrompt || ' ',
                    workspace,
                    mode: 'variations',
                    targetFamily,
                  }).variations
              ).map((v) => (
                <div
                  key={v.id}
                  className="rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-3"
                >
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-semibold text-[var(--ds-text)]">{v.label}</span>
                      <span className="ml-2 font-mono text-[11px] text-[var(--ds-text-3)]">
                        ~{v.tokenEstimate} tokens
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setEditedOutput(v.prompt)
                        setCenterTab('optimized')
                      }}
                      className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--ds-line)] px-2 text-[11px] font-medium text-[var(--ds-text)] hover:bg-[var(--ds-hover)]"
                    >
                      <Wand2 className="h-3 w-3" />
                      Use variation
                    </button>
                  </div>
                  <p className="mb-2 text-[11px] text-[var(--ds-text-2)]">{v.rationale}</p>
                  <pre className="max-h-36 overflow-auto whitespace-pre-wrap rounded-lg bg-[var(--ds-bg)] p-2.5 font-mono text-[11px] text-[var(--ds-text)]">
                    {v.prompt}
                  </pre>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* RIGHT PANE: Evaluation & Diagnostics Inspector */}
        {showRight && (
          <aside
            aria-label="Prompt Diagnostics and Evaluation Inspector"
            className="flex flex-col gap-3 border-t border-[var(--ds-line)] bg-[var(--ds-sidebar)] p-4 lg:col-span-3 lg:border-l lg:border-t-0"
          >
            {/* Measurable Evaluation Criteria */}
            <div className="rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--ds-text)]">Structural Evaluation</span>
                <span className="font-mono text-xs font-semibold tabular-nums text-[var(--ds-accent)]">
                  {compiled.evaluation.passedCount}/{compiled.evaluation.totalCount}
                </span>
              </div>
              <ul className="space-y-1.5">
                {compiled.evaluation.criteria.map((c) => (
                  <li key={c.id} className="flex items-start gap-2 text-[11px]">
                    {c.passed ? (
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--ds-success)]" />
                    ) : (
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--ds-warning)]" />
                    )}
                    <div>
                      <div className="font-medium text-[var(--ds-text)]">{c.label}</div>
                      <div className="text-[var(--ds-text-3)]">{c.evidence}</div>
                    </div>
                  </li>
                ))}
              </ul>
              <p className="mt-2.5 border-t border-[var(--ds-line)] pt-2 text-[10px] text-[var(--ds-text-3)]">
                {compiled.evaluation.clarityNote}
              </p>
            </div>

            {/* Debugger Diagnostics */}
            <div className="rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-3">
              <div className="mb-2 text-xs font-semibold text-[var(--ds-text)]">
                Debugger Findings ({compiled.diagnostics.length})
              </div>
              {compiled.diagnostics.length === 0 ? (
                <p className="text-[11px] text-[var(--ds-text-3)]">
                  No conflicts, ambiguity, or capability mismatches detected.
                </p>
              ) : (
                <div className="space-y-2">
                  {compiled.diagnostics.map((d) => (
                    <div
                      key={d.id}
                      className="rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-2)] p-2 text-[11px]"
                    >
                      <div className="flex items-center gap-1.5 font-semibold text-[var(--ds-text)]">
                        {d.severity === 'error' ? (
                          <AlertTriangle className="h-3.5 w-3.5 text-[var(--ds-danger)]" />
                        ) : (
                          <Info className="h-3.5 w-3.5 text-[var(--ds-warning)]" />
                        )}
                        <span>{d.title}</span>
                      </div>
                      <p className="mt-0.5 text-[var(--ds-text-2)]">{d.detail}</p>
                      {d.suggestion && (
                        <p className="mt-1 text-[var(--ds-accent)]">{d.suggestion}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Compatibility & Assumptions */}
            <div className="rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-3">
              <div className="mb-1.5 text-xs font-semibold text-[var(--ds-text)]">
                Compatibility & Assumptions
              </div>
              <ul className="space-y-1 text-[11px] text-[var(--ds-text-2)]">
                {compiled.compatibilityNotes.map((note, idx) => (
                  <li key={idx}>• {note}</li>
                ))}
                {compiled.assumptions.map((a, idx) => (
                  <li key={`a-${idx}`}>• {a}</li>
                ))}
              </ul>
            </div>
          </aside>
        )}
      </div>

      {/* Bottom Contextual Test Panel */}
      <div className="border-t border-[var(--ds-line)] bg-[var(--ds-panel)]">
        <button
          type="button"
          onClick={() => setBottomOpen((p) => !p)}
          className="flex w-full items-center justify-between px-4 py-2 text-xs font-medium text-[var(--ds-text-2)] hover:bg-[var(--ds-hover)]"
        >
          <span className="inline-flex items-center gap-2">
            <Terminal className="h-3.5 w-3.5" />
            Prompt Testing Console
            {testResult.status === 'done' && testResult.latencyMs !== undefined && (
              <span className="font-mono text-[11px] text-[var(--ds-success)]">
                {testResult.modelLabel} · {testResult.latencyMs}ms
              </span>
            )}
          </span>
          <span>{bottomOpen ? 'Hide' : 'Show'}</span>
        </button>

        {bottomOpen && (
          <div className="border-t border-[var(--ds-line)] px-4 py-3 text-xs">
            {testResult.status === 'idle' && (
              <p className="text-[var(--ds-text-3)]">
                Click <strong>Test Prompt</strong> (or press Cmd/Ctrl+Enter) to execute the compiled prompt against a configured operational model.
              </p>
            )}
            {testResult.status === 'running' && (
              <p className="text-[var(--ds-text-2)]">Running controlled prompt test...</p>
            )}
            {testResult.status === 'unavailable' && (
              <div className="rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-2)] p-3 text-[var(--ds-text-2)]">
                <div className="font-semibold text-[var(--ds-text)]">Live Model Unavailable</div>
                <p className="mt-1">{testResult.error}</p>
                {testResult.promptTokensEstimate !== undefined && (
                  <p className="mt-1 font-mono text-[11px] text-[var(--ds-text-3)]">
                    Prompt estimate: ~{testResult.promptTokensEstimate} tokens · Elapsed: {testResult.latencyMs ?? 0}ms
                  </p>
                )}
              </div>
            )}
            {testResult.status === 'done' && (
              <div className="space-y-2">
                <div className="flex flex-wrap gap-3 font-mono text-[11px] text-[var(--ds-text-3)]">
                  <span>Model: {testResult.modelLabel}</span>
                  <span>Latency: {testResult.latencyMs}ms</span>
                  <span>Prompt est.: ~{testResult.promptTokensEstimate} tok</span>
                  <span>Output est.: ~{testResult.outputTokensEstimate} tok</span>
                </div>
                <pre className="max-h-48 overflow-auto whitespace-pre-wrap rounded-lg border border-[var(--ds-line)] bg-[var(--ds-bg)] p-3 font-mono text-xs text-[var(--ds-text)]">
                  {testResult.output}
                </pre>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
