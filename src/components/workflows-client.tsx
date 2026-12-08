'use client'

import { useEffect, useState } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Download,
  FolderOpen,
  Play,
  Plus,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wand2,
  Workflow,
} from 'lucide-react'
import { AutomationHubCard } from '@/components/AutomationHubCard'
import { PaperclipPanel } from '@/components/paperclip-panel'

const WorkflowPromptBuilder = dynamic(
  () => import('@/components/WorkflowPromptBuilder').then((module) => module.WorkflowPromptBuilder),
  { loading: () => <p role="status">Loading Prompt Builder…</p> },
)

interface Step {
  id: string
  title: string
  promptTemplate: string
  requiresApproval?: boolean
}

interface SavedWorkflow {
  id: string
  name: string
  description?: string
  steps: Step[]
}

interface StepResult {
  stepId: string
  title: string
  output: string
  durationMs: number
}

const WORKFLOW_TEMPLATES: SavedWorkflow[] = [
  {
    id: 'tpl-storyboard',
    name: 'Research to Storyboard',
    description: 'Narrative arc, visual shot prompts, and timed voiceover script.',
    steps: [
      { id: 's1', title: 'Concept & Narrative Arc', promptTemplate: 'Create a 4-beat narrative arc for a short explainer video about: {{input}}' },
      { id: 's2', title: 'Visual Shot List & Prompts', promptTemplate: 'Convert this narrative arc into 4 shot-by-shot visual generation prompts (camera, lighting, subject):\n\n{{prev}}', requiresApproval: true },
      { id: 's3', title: 'Narration Script', promptTemplate: 'Write a 60-second voiceover script timed to these 4 shots:\n\n{{prev}}' },
    ],
  },
  {
    id: 'tpl-podcast',
    name: 'Article to Podcast Script',
    description: 'Distill key takeaways into a natural two-host dialogue.',
    steps: [
      { id: 'p1', title: 'Extract Key Takeaways', promptTemplate: 'Extract the 5 sharpest insights and counterpoints from:\n\n{{input}}' },
      { id: 'p2', title: 'Two-Host Podcast Dialogue', promptTemplate: 'Turn these insights into a natural, engaging 2-speaker podcast script with [Host] and [Guest] cues:\n\n{{prev}}' },
    ],
  },
  {
    id: 'tpl-meeting',
    name: 'Meeting to Action Items',
    description: 'Summarize decisions and generate an owner-assigned action table.',
    steps: [
      { id: 'm1', title: 'Executive Summary & Decisions', promptTemplate: 'Summarize key decisions and open questions from this transcript:\n\n{{input}}' },
      { id: 'm2', title: 'Owner & Deadline Action Table', promptTemplate: 'Create a Markdown table of Action Items, Owners, Priority, and Dependencies based on:\n\n{{prev}}', requiresApproval: true },
    ],
  },
  {
    id: 'tpl-url-brief',
    name: 'URL to Research Brief',
    description: 'Audit claims and metrics, then synthesize an executive brief.',
    steps: [
      { id: 'u1', title: 'Key Claims & Evidence Audit', promptTemplate: 'Extract main claims, metrics, and caveats from the source text/URL:\n\n{{input}}' },
      { id: 'u2', title: 'Structured Executive Brief', promptTemplate: 'Synthesize a concise research brief with risks and open questions:\n\n{{prev}}' },
    ],
  },
  {
    id: 'tpl-doc-chat',
    name: 'Document to Chat QA Prep',
    description: 'Extract core entities and generate high-value Q&A pairs.',
    steps: [
      { id: 'd1', title: 'Document Glossary & Entities', promptTemplate: 'Extract core entities, definitions, and sections from:\n\n{{input}}' },
      { id: 'd2', title: 'Suggested Q&A Prompts', promptTemplate: 'Generate 5 high-value Q&A pairs grounded in this digest:\n\n{{prev}}' },
    ],
  },
  {
    id: 'tpl-localize',
    name: 'Multilingual Localization',
    description: 'Preserve tone and idioms across Spanish and Hindi scripts.',
    steps: [
      { id: 'l1', title: 'Glossary & Tone Preservation', promptTemplate: 'Identify idioms, proper nouns, and tone rules for localization:\n\n{{input}}' },
      { id: 'l2', title: 'Localized Script & Subtitles', promptTemplate: 'Translate into Spanish and Hindi while keeping timing cues concise:\n\n{{input}}\n\nRules:\n{{prev}}' },
    ],
  },
  {
    id: 'tpl-unified-creative',
    name: 'Unified Creative Engine',
    description: 'End-to-end brief, visual scenes, and audio voiceover package.',
    steps: [
      { id: 'c1', title: 'Research Brief', promptTemplate: 'Produce a factual creative brief and angle for: {{input}}' },
      { id: 'c2', title: 'Storyboard & Visual Prompts', promptTemplate: 'Turn this brief into 3 visual scenes and image/animation prompts:\n\n{{prev}}', requiresApproval: true },
      { id: 'c3', title: 'Audio Voiceover & Final Package', promptTemplate: 'Write matching narration + subtitle cues ready for Audio/Video studios:\n\n{{prev}}' },
    ],
  },
  {
    id: 'tpl-resume',
    name: 'Resume & Portfolio Assistant',
    description: 'Structure verified impact metrics into an ATS-clean bio.',
    steps: [
      { id: 'r1', title: 'Verified Skills & Impact Extraction', promptTemplate: 'Organize only the explicitly stated experience, metrics, and projects (never invent credentials) from:\n\n{{input}}' },
      { id: 'r2', title: 'Structured Resume & Portfolio Bio', promptTemplate: 'Format into an ATS-clean Markdown resume summary and 2-sentence portfolio bio:\n\n{{prev}}' },
    ],
  },
  {
    id: 'tpl-presentation',
    name: 'Presentation Story Builder',
    description: 'Build a 6-slide narrative outline with speaker notes.',
    steps: [
      { id: 'pr1', title: 'Slide Narrative Outline', promptTemplate: 'Create a 6-slide narrative outline with key points and visual suggestions for: {{input}}' },
      { id: 'pr2', title: 'Slide Deck & Speaker Notes', promptTemplate: 'Format as slide-by-slide Markdown separated by `---` including `Speaker Notes:` per slide:\n\n{{prev}}' },
    ],
  },
]

export function WorkflowsClient() {
  const [name, setName] = useState('Research & Summarize Pipeline')
  const [input, setInput] = useState('')
  const [steps, setSteps] = useState<Step[]>([
    { id: '1', title: 'Outline Key Points', promptTemplate: 'List 5 key facts about: {{input}}' },
    { id: '2', title: 'Executive Summary', promptTemplate: 'Turn these points into a concise executive summary:\n\n{{prev}}' },
  ])
  const [saved, setSaved] = useState<SavedWorkflow[]>([])
  const [results, setResults] = useState<StepResult[]>([])
  const [pausedStep, setPausedStep] = useState<{ id: string; title: string } | null>(null)
  const [approvedStepIds, setApprovedStepIds] = useState<string[]>([])
  const [running, setRunning] = useState(false)
  const [saving, setSaving] = useState(false)
  const editingLocked = running || Boolean(pausedStep)
  const [status, setStatus] = useState('')
  const [activeTab, setActiveTab] = useState<'pipelines' | 'prompt-builder'>('pipelines')
  const [libraryTab, setLibraryTab] = useState<'templates' | 'saved'>('templates')

  useEffect(() => {
    let active = true
    void Promise.resolve().then(() => {
      if (active && new URLSearchParams(window.location.search).get('tab') === 'prompt-builder') {
        setActiveTab('prompt-builder')
      }
    })
    fetch('/api/workflows')
      .then((r) => r.json())
      .then((d) => {
        if (active && Array.isArray(d.workflows)) setSaved(d.workflows)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  function addStep() {
    if (steps.length >= 6) return
    const nextId = crypto.randomUUID()
    setSteps((cur) => [
      ...cur,
      {
        id: nextId,
        title: `Step ${cur.length + 1}`,
        promptTemplate: 'Refine the following:\n\n{{prev}}',
        requiresApproval: false,
      },
    ])
  }

  function insertVariable(stepId: string, token: '{{input}}' | '{{prev}}') {
    setSteps((cur) =>
      cur.map((s) => {
        if (s.id !== stepId) return s
        const spacer = s.promptTemplate.endsWith(' ') || s.promptTemplate.endsWith('\n') || !s.promptTemplate ? '' : ' '
        return { ...s, promptTemplate: `${s.promptTemplate}${spacer}${token}` }
      })
    )
  }

  async function saveWorkflow() {
    if (saving || editingLocked) return
    setSaving(true)
    setStatus('')
    try {
      const res = await fetch('/api/workflows', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name, steps }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Could not save workflow.')
      setSaved(data.workflows)
      setStatus('Workflow saved.')
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Could not save workflow.')
    } finally {
      setSaving(false)
    }
  }

  async function executeWorkflow(extraApprovedIds: string[] = [], prior: StepResult[] = []) {
    if (!input.trim() || running) return
    setRunning(true)
    setStatus('')
    if (prior.length === 0) setResults([])
    try {
      const res = await fetch('/api/workflows/run', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          input: input.trim(),
          steps,
          approvedStepIds: extraApprovedIds,
          priorResults: prior,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Workflow failed.')
      setApprovedStepIds(extraApprovedIds)
      setResults(data.results ?? [])
      if (data.status === 'awaiting_approval' && data.pausedAtStepId) {
        setPausedStep({ id: data.pausedAtStepId, title: data.pausedAtStepTitle ?? 'Approval Gate' })
        setStatus(`Paused at human approval gate: ${data.pausedAtStepTitle ?? data.pausedAtStepId}`)
      } else {
        setPausedStep(null)
        setStatus('Workflow completed.')
      }
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'Execution failed.')
    } finally {
      setRunning(false)
    }
  }

  function approveAndContinue() {
    if (!pausedStep) return
    const nextApproved = [...new Set([...approvedStepIds, pausedStep.id])]
    void executeWorkflow(nextApproved, results)
  }

  function exportMarkdown() {
    if (!results.length) return
    const md =
      `# ${name}\n\n## Input\n${input}\n\n` +
      results.map((r) => `## ${r.title} (${r.durationMs}ms)\n\n${r.output}`).join('\n\n')
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `workflow-output-${Date.now()}.md`
    a.click()
    URL.revokeObjectURL(url)
  }

  function exportProjectJson() {
    if (!results.length) return
    const bundle = {
      schema: 'omniai-universal-project/v1',
      name,
      exportedAt: new Date().toISOString(),
      input,
      steps,
      results,
    }
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `omni-project-${Date.now()}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  function loadWorkflow(wf: SavedWorkflow) {
    setName(wf.name)
    setSteps(wf.steps)
    setPausedStep(null)
    setApprovedStepIds([])
    setResults([])
    setStatus(`Loaded "${wf.name}".`)
  }


  return (
    <div className="min-h-screen overflow-x-hidden bg-[var(--ds-bg)] text-[var(--ds-text)]">
      <header className="sticky top-0 z-20 flex h-13 items-center justify-between gap-3 border-b border-[var(--ds-line)] bg-[var(--ds-bg)] px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href="/workspace"
            className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-[var(--omni-text-muted)] transition-colors hover:bg-[var(--omni-surface-2)] hover:text-[var(--omni-text)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Overview</span>
          </Link>
          <span className="h-4 w-px bg-[var(--omni-border-strong)]" aria-hidden="true" />
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--omni-section-accent-soft)] text-[var(--omni-section-accent)] ring-1 ring-inset ring-[var(--omni-section-accent)]/25">
              <Workflow className="h-3.5 w-3.5" />
            </span>
            <h1 className="truncate text-sm font-semibold tracking-tight text-[var(--omni-text)]">
              Workflows &amp; Automation
            </h1>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {results.length > 0 && (
            <>
              <button type="button" onClick={exportMarkdown} className="omni-btn-secondary h-8 px-2.5 sm:px-3 text-xs">
                <Download className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Export .md</span>
              </button>
              <button type="button" onClick={exportProjectJson} className="omni-btn-secondary h-8 px-2.5 sm:px-3 text-xs">
                <Download className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Project .json</span>
              </button>
            </>
          )}
          <button type="button" disabled={activeTab !== 'pipelines' || saving || editingLocked} onClick={() => void saveWorkflow()} className="omni-btn-secondary h-8 px-2.5 sm:px-3 text-xs">
            <Save className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Save Workflow</span>
          </button>
        </div>
      </header>

      <div data-motion-id="MOTION-000292" className="omni-section-settle mx-auto max-w-7xl space-y-5 px-4 py-5 sm:px-6 sm:py-6">
        <PaperclipPanel variant="workflow" />

        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--omni-border)] pb-3">
          <button
            type="button"
            disabled={running || Boolean(pausedStep)}
            onClick={() => setActiveTab(activeTab === 'pipelines' ? 'prompt-builder' : 'pipelines')}
            className="omni-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs disabled:opacity-50"
          >
            <Wand2 className="h-3.5 w-3.5" />
            {activeTab === 'pipelines' ? 'Prompt Builder' : 'Back to Workflows'}
          </button>
          <p className="text-xs text-[var(--omni-text-muted)]">
            Chain AI steps with{' '}
            <code className="rounded-md border border-[var(--omni-section-accent)]/25 bg-[var(--omni-section-accent-soft)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--omni-section-accent)]">
              {'{{input}}'}
            </code>{' '}
            and{' '}
            <code className="rounded-md border border-[var(--omni-section-accent)]/25 bg-[var(--omni-section-accent-soft)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--omni-section-accent)]">
              {'{{prev}}'}
            </code>{' '}
            variables.
          </p>
        </div>

        {activeTab === 'prompt-builder' ? (
          <WorkflowPromptBuilder
            onInsertIntoWorkflow={(promptText) => {
              setInput(promptText)
              setActiveTab('pipelines')
              setStatus('Loaded engineered prompt into workflow input.')
            }}
          />
        ) : (
          <>
            {(status || pausedStep) && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--omni-section-accent)]/30 bg-[var(--omni-section-accent-soft)] px-4 py-2.5 text-xs text-[var(--omni-text)]">
                <span role="status" className="font-medium">{status}</span>
                {pausedStep && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={approveAndContinue}
                      disabled={running}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--omni-section-accent)] px-3 text-xs font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-50 dark:text-slate-950"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Approve &amp; Continue ({pausedStep.title})
                    </button>
                    <button type="button" disabled={running} className="omni-btn-secondary px-3" onClick={() => {
                      setPausedStep(null)
                      setApprovedStepIds([])
                      setResults([])
                      setStatus('Paused run discarded.')
                    }}>
                      Discard paused run
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="grid gap-6 lg:grid-cols-[minmax(0,1.45fr)_minmax(300px,0.75fr)]">
              <fieldset disabled={editingLocked} className="min-w-0 space-y-5">
                {/* Pipeline Header & Source Input */}
                <div className="omni-ambient-panel space-y-4 p-4 sm:p-5">
                  <div className="omni-top-hairline" aria-hidden="true" />
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                    <label className="block flex-1 text-xs font-medium text-[var(--omni-text-muted)]">
                      Workflow name
                      <input
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className="omni-recessed-input mt-1.5 w-full rounded-xl px-3 py-2 text-sm font-medium"
                      />
                    </label>
                    <div className="flex items-center gap-2 text-[11px] text-[var(--omni-text-muted)]">
                      <span className="inline-flex items-center gap-1 rounded-full border border-[var(--omni-section-border)] bg-[var(--omni-section-accent-soft)] px-2.5 py-1 font-mono text-[var(--omni-section-accent)]">
                        {steps.length} / 6 steps
                      </span>
                    </div>
                  </div>
                  <label className="block text-xs font-medium text-[var(--omni-text-muted)]">
                    Initial Input (<code className="font-mono text-[var(--omni-section-accent)]">{'{{input}}'}</code>)
                    <textarea
                      rows={3}
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      placeholder="Enter a topic, brief, URL, or source transcript to start the workflow…"
                      className="omni-recessed-input mt-1.5 w-full rounded-xl px-3 py-2 text-sm"
                    />
                  </label>
                </div>

                <div className="space-y-3">
                  <h2 className="text-sm font-semibold">Workflow steps</h2>
                  {steps.map((step, idx) => {
                    const stepResult = results.find((r) => r.stepId === step.id)
                    const isPausedHere = pausedStep?.id === step.id
                    const usesInput = step.promptTemplate.includes('{{input}}')
                    const usesPrev = step.promptTemplate.includes('{{prev}}')

                    return (
                      <div key={step.id} className="relative">
                        <div className="omni-tinted-card space-y-3 p-4">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex min-w-0 flex-1 items-center gap-2.5">
                              <span className="inline-flex h-6 min-w-[28px] items-center justify-center rounded-md bg-[var(--omni-section-accent-soft)] px-1.5 font-mono text-[11px] font-semibold text-[var(--omni-section-accent)] ring-1 ring-inset ring-[var(--omni-section-accent)]/25">
                                {String(idx + 1).padStart(2, '0')}
                              </span>
                              <input
                                aria-label={`Step ${idx + 1} title`}
                                value={step.title}
                                onChange={(e) =>
                                  setSteps((cur) =>
                                    cur.map((s) => (s.id === step.id ? { ...s, title: e.target.value } : s))
                                  )
                                }
                                className="min-w-0 flex-1 bg-transparent text-sm font-semibold text-[var(--omni-text)] outline-none"
                              />
                            </div>

                            <div className="flex items-center gap-3">
                              {stepResult && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                                  <CheckCircle2 className="h-3 w-3" />
                                  {stepResult.durationMs}ms
                                </span>
                              )}
                              {isPausedHere && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-medium text-amber-600 dark:text-amber-400">
                                  <Clock className="h-3 w-3" />
                                  Awaiting Approval
                                </span>
                              )}

                              {/* Approval Gate Switch */}
                              <div
                                className="flex items-center gap-2"
                              >
                                <span className="inline-flex items-center gap-1 text-[11px] text-[var(--omni-text-muted)]">
                                  <ShieldCheck className="h-3.5 w-3.5 text-[var(--omni-section-accent)]" />
                                  <span className="hidden sm:inline">Approval gate</span>
                                </span>
                                <button
                                  type="button"
                                  role="switch"
                                  aria-checked={Boolean(step.requiresApproval)}
                                  aria-label={`Toggle approval gate for ${step.title}`}
                                  onClick={() =>
                                    setSteps((cur) =>
                                      cur.map((s) =>
                                        s.id === step.id ? { ...s, requiresApproval: !s.requiresApproval } : s
                                      )
                                    )
                                  }
                                  className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
                                    step.requiresApproval
                                      ? 'border-[var(--omni-section-accent)] bg-[var(--omni-section-accent)]'
                                      : 'border-[var(--omni-border-strong)] bg-[var(--omni-surface-2)]'
                                  }`}
                                >
                                  <span
                                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                                      step.requiresApproval ? 'translate-x-4' : 'translate-x-0.5'
                                    }`}
                                  />
                                </button>
                              </div>

                              {steps.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSteps((cur) => cur.filter((s) => s.id !== step.id))
                                  }}
                                  className="rounded-lg p-1 text-[var(--omni-text-muted)] transition-colors hover:bg-rose-500/10 hover:text-rose-500"
                                  aria-label={`Remove ${step.title}`}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </div>

                          <textarea
                            rows={2}
                            aria-label={`Step ${idx + 1} prompt`}
                            value={step.promptTemplate}
                            onChange={(e) =>
                              setSteps((cur) =>
                                cur.map((s) => (s.id === step.id ? { ...s, promptTemplate: e.target.value } : s))
                              )
                            }
                            className="omni-recessed-input w-full rounded-xl p-3 font-mono text-xs leading-relaxed"
                          />

                          {/* Inline variable chips */}
                          <div
                            className="flex flex-wrap items-center justify-between gap-2 pt-0.5"
                          >
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-[10px] font-medium uppercase tracking-wider text-[var(--omni-text-subtle)]">
                                Variables:
                              </span>
                              <button
                                type="button"
                                onClick={() => insertVariable(step.id, '{{input}}')}
                                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[11px] transition-colors ${
                                  usesInput
                                    ? 'border-[var(--omni-section-accent)]/40 bg-[var(--omni-section-accent-soft)] text-[var(--omni-section-accent)]'
                                    : 'border-[var(--omni-border)] bg-[var(--omni-surface-2)] text-[var(--omni-text-muted)] hover:border-[var(--omni-section-accent)]/40 hover:text-[var(--omni-section-accent)]'
                                }`}
                                title="Insert {{input}} variable"
                              >
                                {'{{input}}'}
                              </button>
                              {idx > 0 && (
                                <button
                                  type="button"
                                  onClick={() => insertVariable(step.id, '{{prev}}')}
                                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[11px] transition-colors ${
                                    usesPrev
                                      ? 'border-[var(--omni-section-accent)]/40 bg-[var(--omni-section-accent-soft)] text-[var(--omni-section-accent)]'
                                      : 'border-[var(--omni-border)] bg-[var(--omni-surface-2)] text-[var(--omni-text-muted)] hover:border-[var(--omni-section-accent)]/40 hover:text-[var(--omni-section-accent)]'
                                  }`}
                                  title="Insert {{prev}} variable"
                                >
                                  {'{{prev}}'}
                                </button>
                              )}
                            </div>
                            {step.requiresApproval && (
                              <span className="text-[11px] text-[var(--omni-section-accent)]">
                                Pauses for review before running
                              </span>
                            )}
                          </div>
                        </div>

                      </div>
                    )
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <button
                    type="button"
                    onClick={addStep}
                    disabled={steps.length >= 6}
                    className="omni-btn-secondary h-9 px-3.5 text-xs disabled:opacity-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Step
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setApprovedStepIds([])
                      void executeWorkflow([], [])
                    }}
                    disabled={running || !input.trim()}
                    className="omni-gradient-btn h-10 px-5 text-xs"
                  >
                    <Play className="h-3.5 w-3.5" />
                    {running ? 'Running workflow…' : 'Run Workflow'}
                  </button>
                </div>
              </fieldset>

              {/* Right: Templates, Saved Workflows & Execution Output Inspector */}
              <aside className="min-w-0 space-y-4">
                <div className="omni-ambient-panel">
                  <div className="omni-top-hairline" aria-hidden="true" />
                  <div className="flex items-center justify-between border-b border-[var(--omni-border)] bg-[var(--omni-surface-2)]/60 px-3 py-2.5">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setLibraryTab('templates')}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                          libraryTab === 'templates'
                            ? 'bg-[var(--omni-section-accent-soft)] text-[var(--omni-section-accent)]'
                            : 'text-[var(--omni-text-muted)] hover:text-[var(--omni-text)]'
                        }`}
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        Curated Templates
                      </button>
                      <button
                        type="button"
                        onClick={() => setLibraryTab('saved')}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                          libraryTab === 'saved'
                            ? 'bg-[var(--omni-section-accent-soft)] text-[var(--omni-section-accent)]'
                            : 'text-[var(--omni-text-muted)] hover:text-[var(--omni-text)]'
                        }`}
                      >
                        <FolderOpen className="h-3.5 w-3.5" />
                        Saved ({saved.length})
                      </button>
                    </div>
                  </div>

                  <div className="max-h-[420px] space-y-2 overflow-y-auto p-3 omni-scrollbar-subtle">
                    {libraryTab === 'templates' ? (
                      WORKFLOW_TEMPLATES.map((tpl) => (
                        <button
                          key={tpl.id}
                          type="button"
                          disabled={editingLocked}
                          onClick={() => loadWorkflow(tpl)}
                          className="omni-tinted-card group block w-full p-3 text-left hover:border-[var(--omni-section-accent)]/50"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-xs font-semibold text-[var(--omni-text)] group-hover:text-[var(--omni-section-accent)]">
                              {tpl.name}
                            </span>
                            <span className="shrink-0 rounded-full bg-[var(--omni-section-accent-soft)] px-2 py-0.5 font-mono text-[10px] font-medium text-[var(--omni-section-accent)]">
                              {tpl.steps.length} steps
                            </span>
                          </div>
                          {tpl.description && (
                            <p className="mt-1 line-clamp-2 text-[11px] text-[var(--omni-text-muted)]">
                              {tpl.description}
                            </p>
                          )}
                        </button>
                      ))
                    ) : saved.length === 0 ? (
                      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--omni-border-strong)] px-4 py-8 text-center">
                        <FolderOpen className="h-6 w-6 text-[var(--omni-text-subtle)]" />
                        <p className="mt-2 text-xs font-medium text-[var(--omni-text)]">No saved workflows yet</p>
                        <p className="mt-1 text-[11px] text-[var(--omni-text-muted)]">
                          Customize any workflow and click Save Workflow in the header.
                        </p>
                      </div>
                    ) : (
                      saved.map((w) => (
                        <button
                          key={w.id}
                          type="button"
                          disabled={editingLocked}
                          onClick={() => loadWorkflow(w)}
                          className="omni-tinted-card group block w-full p-3 text-left hover:border-[var(--omni-section-accent)]/50"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-xs font-semibold text-[var(--omni-text)] group-hover:text-[var(--omni-section-accent)]">
                              {w.name}
                            </span>
                            <span className="shrink-0 rounded-full bg-[var(--omni-surface-2)] px-2 py-0.5 font-mono text-[10px] text-[var(--omni-text-muted)]">
                              {w.steps.length} steps
                            </span>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>

                {/* Execution Output Inspector */}
                <div className="omni-ambient-panel space-y-3 p-4">
                  <div className="omni-top-hairline" aria-hidden="true" />
                  <div className="flex items-center justify-between">
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--omni-text-muted)]">
                      Execution Output
                    </h2>
                    {results.length > 0 && (
                      <span className="rounded-full bg-[var(--omni-section-accent-soft)] px-2 py-0.5 font-mono text-[10px] font-medium text-[var(--omni-section-accent)]">
                        {results.length} completed
                      </span>
                    )}
                  </div>

                  {results.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[var(--omni-border)] px-3 py-6 text-center">
                      <p className="text-xs text-[var(--omni-text-muted)]">
                        Run the workflow to inspect step-by-step outputs here.
                      </p>
                    </div>
                  ) : (
                    <div className="max-h-[420px] space-y-2.5 overflow-y-auto omni-scrollbar-subtle">
                      {results.map((r, i) => (
                        <div
                          key={r.stepId}
                          className="omni-tinted-card p-3"
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[var(--omni-text)]">
                            <span className="flex items-center gap-1.5 truncate">
                              <span className="font-mono text-[10px] text-[var(--omni-section-accent)]">
                                {String(i + 1).padStart(2, '0')}
                              </span>
                              <span className="truncate">{r.title}</span>
                            </span>
                            <span className="shrink-0 font-mono text-[10px] text-[var(--omni-text-muted)]">
                              {r.durationMs}ms
                            </span>
                          </div>
                          <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-[var(--omni-text-muted)]">
                            {r.output}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </aside>
            </div>

            <AutomationHubCard />
          </>
        )}
      </div>
    </div>
  )
}
