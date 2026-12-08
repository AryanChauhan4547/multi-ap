'use client'

import { useEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Download,
  GitBranch,
  Play,
  Plus,
  Save,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react'
import { compilePrompt } from '@/lib/prompt-intelligence'
import { NodeConnectionDrawing } from '@/components/motion/ai-workflow/NodeConnectionDrawing'
import { WorkflowSignalPropagation } from '@/components/motion/ai-workflow/WorkflowSignalPropagation'
import { TaskCompletionMorph } from '@/components/motion/ai-workflow/TaskCompletionMorph'
import { ApprovalGateTransition } from '@/components/motion/ai-workflow/ApprovalGateTransition'
import { DragAndDropInertia } from '@/components/motion/app-interactions/DragAndDropInertia'
import { useMotion } from '@/providers/MotionProvider'
import { usePresenceState } from '@/lib/motion/presence'

export interface WorkflowNodeStep {
  id: string
  title: string
  promptTemplate: string
  requiresApproval?: boolean
  nodeType?: 'prompt' | 'condition' | 'approval' | 'dataset'
  modelId?: string
  conditionExpr?: string
  retryCount?: number
}

export interface SavedWorkflowRecord {
  id: string
  name: string
  description?: string
  steps: WorkflowNodeStep[]
  createdAt?: string
}

interface StepResult {
  stepId: string
  title: string
  output: string
  durationMs: number
}

interface ExecutionHistoryEntry {
  id: string
  workflowName: string
  ranAt: string
  status: 'completed' | 'cancelled' | 'error'
  model?: string
  stepCount: number
}

export const WORKFLOW_TEMPLATES: SavedWorkflowRecord[] = [
  {
    id: 'tpl-research-brief',
    name: 'Research to Executive Brief',
    description: 'Audit claims, verify caveats, and produce a decision-ready brief.',
    steps: [
      { id: 'n1', title: 'Claims & Evidence Extraction', nodeType: 'prompt', promptTemplate: 'Extract the primary claims, quantitative figures, and caveats from:\n\n{{input}}' },
      { id: 'n2', title: 'Review Gate', nodeType: 'approval', requiresApproval: true, promptTemplate: 'Verify the extracted claims and flag any unsupported statements:\n\n{{prev}}' },
      { id: 'n3', title: 'Executive Brief', nodeType: 'prompt', promptTemplate: 'Synthesize a concise executive brief with clear recommendations based on:\n\n{{prev}}' },
    ],
  },
  {
    id: 'tpl-support-triage',
    name: 'Ticket Triage & Response',
    description: 'Classify severity, branch on urgency, and draft a scoped reply.',
    steps: [
      { id: 't1', title: 'Classify & Extract Metadata', nodeType: 'prompt', promptTemplate: 'Classify urgency, category, and customer sentiment for this ticket:\n\n{{input}}' },
      { id: 't2', title: 'Escalation Condition', nodeType: 'condition', conditionExpr: 'severity == high', promptTemplate: 'If urgent, outline escalation steps; otherwise summarize standard resolution:\n\n{{prev}}' },
      { id: 't3', title: 'Draft Customer Reply', nodeType: 'prompt', requiresApproval: true, promptTemplate: 'Draft a clear, empathetic, accurate response grounded in:\n\n{{prev}}' },
    ],
  },
  {
    id: 'tpl-localize',
    name: 'Multilingual Localization',
    description: 'Extract glossary rules and produce natural Hindi and Spanish versions.',
    steps: [
      { id: 'l1', title: 'Glossary & Tone Rules', nodeType: 'prompt', promptTemplate: 'Extract proper nouns, domain terms, and tone constraints from:\n\n{{input}}' },
      { id: 'l2', title: 'Localized Output', nodeType: 'prompt', promptTemplate: 'Translate faithfully into Hindi and Spanish following these rules:\n{{prev}}\n\nSource:\n{{input}}' },
    ],
  },
]

export function VisualWorkflowCanvas({
  availableModels = [],
  initialWorkflowGoal = '',
}: {
  availableModels?: Array<{ id: string; displayName: string; providerName: string }>
  initialWorkflowGoal?: string
}) {
  const [workflowName, setWorkflowName] = useState('Research to Executive Brief')
  const [steps, setSteps] = useState<WorkflowNodeStep[]>(WORKFLOW_TEMPLATES[0].steps)
  const [selectedStepId, setSelectedStepId] = useState<string>(WORKFLOW_TEMPLATES[0].steps[0].id)
  const [nlGoal, setNlGoal] = useState(initialWorkflowGoal)
  const [runInput, setRunInput] = useState('')
  const [savedWorkflows, setSavedWorkflows] = useState<SavedWorkflowRecord[]>([])
  const [results, setResults] = useState<StepResult[]>([])
  const [history, setHistory] = useState<ExecutionHistoryEntry[]>([])
  const [running, setRunning] = useState(false)
  const [awaitingApproval, setAwaitingApproval] = useState<{ stepId: string; title: string } | null>(null)
  const [approvedStepIds, setApprovedStepIds] = useState<string[]>([])
  const [statusMessage, setStatusMessage] = useState('')
  const [draggedId, setDraggedId] = useState<string | null>(null)
  const [inspectorOpen, setInspectorOpen] = useState(true)
  const abortRef = useRef<AbortController | null>(null)
  const importInputRef = useRef<HTMLInputElement>(null)
  const { effectiveQuality } = useMotion()
  const isStatic = effectiveQuality === 'static'

  useEffect(() => {
    let active = true
    fetch('/api/workflows', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data && Array.isArray(data.workflows)) {
          setSavedWorkflows(data.workflows)
        }
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  const selectedStep = steps.find((s) => s.id === selectedStepId) ?? steps[0] ?? null
  const inspectorPresence = usePresenceState(inspectorOpen && Boolean(selectedStep), 210)
  const activeExecutionStepId = running
    ? (steps.find((s) => !results.some((r) => r.stepId === s.id))?.id ?? steps[steps.length - 1]?.id ?? null)
    : awaitingApproval?.stepId ?? null

  function updateStep(id: string, patch: Partial<WorkflowNodeStep>) {
    setSteps((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)))
  }

  function addNode(nodeType: WorkflowNodeStep['nodeType'] = 'prompt') {
    if (steps.length >= 6) {
      setStatusMessage('Workflows support up to 6 connected stages.')
      return
    }
    const id = `node-${Date.now().toString(36)}`
    const labelMap = {
      prompt: `Prompt Stage ${steps.length + 1}`,
      condition: 'Conditional Branch',
      approval: 'Approval Gate',
      dataset: 'Document / Dataset Input',
    }
    const newStep: WorkflowNodeStep = {
      id,
      title: labelMap[nodeType ?? 'prompt'],
      nodeType,
      requiresApproval: nodeType === 'approval',
      promptTemplate:
        nodeType === 'condition'
          ? 'Evaluate the condition against the previous stage output and route accordingly:\n\n{{prev}}'
          : nodeType === 'dataset'
            ? 'Inspect the supplied document or dataset input and extract structured records:\n\n{{input}}'
            : 'Process the previous stage output and produce the next deliverable:\n\n{{prev}}',
      retryCount: 1,
    }
    setSteps((prev) => [...prev, newStep])
    setSelectedStepId(id)
  }

  function removeNode(id: string) {
    if (steps.length <= 1) return
    const next = steps.filter((s) => s.id !== id)
    setSteps(next)
    if (selectedStepId === id) {
      setSelectedStepId(next[0]?.id ?? '')
    }
  }

  function moveNode(index: number, direction: -1 | 1) {
    const target = index + direction
    if (target < 0 || target >= steps.length) return
    const next = [...steps]
    const [moved] = next.splice(index, 1)
    next.splice(target, 0, moved)
    setSteps(next)
  }

  function handleDropOn(targetId: string) {
    if (!draggedId || draggedId === targetId) return
    const fromIdx = steps.findIndex((s) => s.id === draggedId)
    const toIdx = steps.findIndex((s) => s.id === targetId)
    if (fromIdx < 0 || toIdx < 0) return
    const next = [...steps]
    const [moved] = next.splice(fromIdx, 1)
    next.splice(toIdx, 0, moved)
    setSteps(next)
    setDraggedId(null)
  }

  function generateFromNaturalLanguage() {
    const goal = nlGoal.trim()
    if (!goal) return
    const compiled = compilePrompt({ prompt: goal, workspace: 'workflows', mode: 'auto' })
    const generated: WorkflowNodeStep[] = [
      {
        id: 'gen-1',
        title: '1. Ingest & Scope',
        nodeType: 'dataset',
        promptTemplate: `Extract requirements, inputs, and constraints for "${goal}" from:\n\n{{input}}`,
        retryCount: 1,
      },
      {
        id: 'gen-2',
        title: '2. Primary Synthesis',
        nodeType: 'prompt',
        promptTemplate: `${compiled.optimizedPrompt}\n\nPrevious Stage Context:\n{{prev}}`,
        retryCount: 1,
      },
      {
        id: 'gen-3',
        title: '3. Human Approval & QA Gate',
        nodeType: 'approval',
        requiresApproval: true,
        promptTemplate: `Audit the draft output against all constraints for "${goal}" and highlight any gaps:\n\n{{prev}}`,
        retryCount: 0,
      },
      {
        id: 'gen-4',
        title: '4. Final Deliverable',
        nodeType: 'prompt',
        promptTemplate: 'Produce the polished final deliverable incorporating all QA checks:\n\n{{prev}}',
        retryCount: 1,
      },
    ]
    setWorkflowName(goal.slice(0, 64))
    setSteps(generated)
    setSelectedStepId(generated[0].id)
    setResults([])
    setStatusMessage(`Generated a 4-stage editable workflow for "${goal.slice(0, 48)}".`)
  }

  async function saveWorkflow() {
    if (!workflowName.trim() || steps.length === 0) return
    setStatusMessage('Saving workflow…')
    try {
      const res = await fetch('/api/workflows', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: workflowName.trim(), steps }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Could not save workflow.')
      if (Array.isArray(data.workflows)) setSavedWorkflows(data.workflows)
      setStatusMessage(`Saved "${workflowName.trim()}" to your workspace library.`)
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Save failed.')
    }
  }

  async function deleteSaved(id: string) {
    try {
      const res = await fetch(`/api/workflows?id=${encodeURIComponent(id)}`, { method: 'DELETE' })
      const data = await res.json()
      if (res.ok && Array.isArray(data.workflows)) {
        setSavedWorkflows(data.workflows)
        setStatusMessage('Deleted saved workflow.')
      }
    } catch {
      // ignore
    }
  }

  async function runWorkflow(extraApprovedIds: string[] = [], prior: StepResult[] = []) {
    if (!runInput.trim()) {
      setStatusMessage('Provide an input payload or document text before running the workflow.')
      return
    }
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller
    setRunning(true)
    setAwaitingApproval(null)
    setStatusMessage('Running workflow stages…')

    const nextApproved = Array.from(new Set([...approvedStepIds, ...extraApprovedIds]))
    setApprovedStepIds(nextApproved)

    try {
      const res = await fetch('/api/workflows/run', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          input: runInput.trim(),
          steps,
          approvedStepIds: nextApproved,
          priorResults: prior,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Workflow execution failed.')

      if (Array.isArray(data.results)) setResults(data.results)

      if (data.status === 'awaiting_approval') {
        setAwaitingApproval({
          stepId: data.pausedAtStepId,
          title: data.pausedAtStepTitle,
        })
        setStatusMessage(`Paused at approval gate: ${data.pausedAtStepTitle}. Review output and approve to continue.`)
      } else {
        setStatusMessage(
          `Workflow completed (${data.results?.length ?? steps.length} stages · ${data.model ?? 'Execution Engine'}).`,
        )
        setHistory((prev) => [
          {
            id: crypto.randomUUID(),
            workflowName,
            ranAt: new Date().toLocaleTimeString(),
            status: 'completed',
            model: data.model,
            stepCount: data.results?.length ?? steps.length,
          },
          ...prev.slice(0, 9),
        ])
      }
    } catch (err) {
      if ((err as Error).name === 'AbortError') {
        setStatusMessage('Workflow execution cancelled.')
        setHistory((prev) => [
          {
            id: crypto.randomUUID(),
            workflowName,
            ranAt: new Date().toLocaleTimeString(),
            status: 'cancelled',
            stepCount: results.length,
          },
          ...prev.slice(0, 9),
        ])
      } else {
        setStatusMessage(err instanceof Error ? err.message : 'Workflow execution error.')
      }
    } finally {
      setRunning(false)
    }
  }

  function exportJson() {
    const blob = new Blob([JSON.stringify({ name: workflowName, steps }, null, 2)], {
      type: 'application/json',
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${workflowName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'workflow'}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  function importJson(file: File | undefined) {
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result))
        if (parsed && typeof parsed.name === 'string' && Array.isArray(parsed.steps) && parsed.steps.length > 0) {
          setWorkflowName(parsed.name)
          setSteps(parsed.steps.slice(0, 6))
          setSelectedStepId(parsed.steps[0].id)
          setStatusMessage(`Imported "${parsed.name}".`)
        } else {
          setStatusMessage('Invalid workflow JSON file.')
        }
      } catch {
        setStatusMessage('Could not parse workflow JSON.')
      }
    }
    reader.readAsText(file)
  }

  return (
    <div className="space-y-4">
      {/* Natural-Language Workflow Generator + Toolbar */}
      <div className="rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-4">
        <div className="flex flex-wrap items-center gap-2">
          <Sparkles className="h-4 w-4 text-[var(--ds-text-2)]" />
          <input
            value={nlGoal}
            onChange={(e) => setNlGoal(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                generateFromNaturalLanguage()
              }
            }}
            placeholder="Describe a workflow in plain English (e.g. triage customer feedback, verify facts, draft reply)…"
            className="h-9 min-w-[240px] flex-1 rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-2)] px-3 text-xs text-[var(--ds-text)] outline-none placeholder:text-[var(--ds-text-3)] focus:border-[var(--ds-line-strong)]"
          />
          <button
            type="button"
            onClick={generateFromNaturalLanguage}
            disabled={!nlGoal.trim()}
            className="ds-btn-primary inline-flex h-9 cursor-pointer items-center gap-1.5 px-3 text-xs font-medium disabled:opacity-45"
          >
            <Wand2 className="h-3.5 w-3.5" />
            <span>Generate Workflow</span>
          </button>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--ds-line)] pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <input
              value={workflowName}
              onChange={(e) => setWorkflowName(e.target.value)}
              aria-label="Workflow name"
              className="h-8 w-56 rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-2)] px-2.5 text-xs font-medium text-[var(--ds-text)] outline-none focus:border-[var(--ds-line-strong)]"
            />
            <button
              type="button"
              onClick={() => addNode('prompt')}
              className="ds-btn-secondary inline-flex h-8 cursor-pointer items-center gap-1 px-2.5 text-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              Prompt Node
            </button>
            <button
              type="button"
              onClick={() => addNode('condition')}
              className="ds-btn-secondary inline-flex h-8 cursor-pointer items-center gap-1 px-2.5 text-xs"
            >
              <GitBranch className="h-3.5 w-3.5" />
              Branch
            </button>
            <button
              type="button"
              onClick={() => addNode('approval')}
              className="ds-btn-secondary inline-flex h-8 cursor-pointer items-center gap-1 px-2.5 text-xs"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Approval Gate
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={saveWorkflow}
              className="ds-btn-secondary inline-flex h-8 cursor-pointer items-center gap-1 px-2.5 text-xs"
            >
              <Save className="h-3.5 w-3.5" />
              Save
            </button>
            <button
              type="button"
              onClick={exportJson}
              className="ds-btn-secondary inline-flex h-8 cursor-pointer items-center gap-1 px-2.5 text-xs"
            >
              <Download className="h-3.5 w-3.5" />
              Export
            </button>
            <input
              ref={importInputRef}
              type="file"
              accept="application/json,.json"
              hidden
              onChange={(e) => {
                importJson(e.target.files?.[0])
                e.currentTarget.value = ''
              }}
            />
            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              className="ds-btn-secondary inline-flex h-8 cursor-pointer items-center gap-1 px-2.5 text-xs"
            >
              <Upload className="h-3.5 w-3.5" />
              Import
            </button>
          </div>
        </div>
      </div>

      {/* Main Split: Visual Node Canvas + Compact Node Inspector */}
      <div className="grid gap-4 lg:grid-cols-[1.35fr_1fr]">
        {/* Visual Connected Node Canvas */}
        <div className="rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-4">
          <div className="mb-3 flex items-center justify-between">
            <p className="text-xs font-semibold text-[var(--ds-text)]">
              Visual Execution Canvas ({steps.length}/6 nodes)
            </p>
            <span className="text-[11px] text-[var(--ds-text-3)]">Drag nodes to reorder · Click to inspect</span>
          </div>

          <div
            className="rounded-lg border border-dashed border-[var(--ds-line-strong)] bg-[var(--ds-panel-2)]/40 p-4"
            style={{
              backgroundImage: 'radial-gradient(circle, var(--ds-line) 1px, transparent 1px)',
              backgroundSize: '18px 18px',
            }}
          >
            <div className="mx-auto flex max-w-lg flex-col items-center">
              {steps.map((step, index) => {
                const isSelected = step.id === selectedStep?.id
                const stepResult = results.find((r) => r.stepId === step.id)
                const isPausedHere = awaitingApproval?.stepId === step.id
                const isDragged = draggedId === step.id
                const isActiveStep = activeExecutionStepId === step.id
                return (
                  <div key={step.id} className="flex w-full flex-col items-center">
                    <DragAndDropInertia
                      className="w-full"
                      onMoveUp={index > 0 ? () => moveNode(index, -1) : undefined}
                      onMoveDown={index < steps.length - 1 ? () => moveNode(index, 1) : undefined}
                    >
                    <div
                      draggable
                      data-motion-id="MOTION-000225"
                      onDragStart={() => setDraggedId(step.id)}
                      onDragEnd={() => setDraggedId(null)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => handleDropOn(step.id)}
                      onClick={() => {
                        setSelectedStepId(step.id)
                        setInspectorOpen(true)
                      }}
                      className={`relative w-full cursor-pointer overflow-hidden rounded-xl border p-3.5 ${
                        !isStatic
                          ? 'transition-[transform,box-shadow,border-color] duration-200 ease-[cubic-bezier(0.34,1.56,0.64,1)]'
                          : 'transition-colors'
                      } ${
                        isDragged && !isStatic
                          ? 'z-10 -translate-y-1 scale-[1.02] border-[var(--ds-accent)] bg-[var(--ds-panel)] shadow-[0_14px_30px_-8px_rgba(99,102,241,0.35)] ring-2 ring-[var(--ds-accent)]/45'
                          : isActiveStep
                            ? 'border-[var(--ds-accent)]/70 bg-[var(--ds-panel)] shadow-[0_0_24px_-6px_rgba(99,102,241,0.42)] ring-2 ring-[var(--ds-accent)]/35'
                            : isSelected
                              ? 'border-[var(--ds-text)] bg-[var(--ds-panel)] shadow-sm'
                              : 'border-[var(--ds-line-strong)] bg-[var(--ds-panel)]/95 hover:border-[var(--ds-text-3)]'
                      }`}
                    >
                      {isActiveStep && (
                        <div
                          data-motion-id="MOTION-000228"
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-0 top-0 h-[2px] overflow-hidden bg-[var(--ds-accent)]/25"
                        >
                          {!isStatic && (
                            <span className="omni-progress-silk block h-full w-2/5 bg-gradient-to-r from-transparent via-[var(--ds-accent)] to-transparent" />
                          )}
                        </div>
                      )}
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-[var(--ds-panel-2)] font-mono text-[10px] font-semibold text-[var(--ds-text-2)]">
                              {index + 1}
                            </span>
                            <span className="truncate text-xs font-semibold text-[var(--ds-text)]">
                              {step.title}
                            </span>
                            <span className="rounded border border-[var(--ds-line)] bg-[var(--ds-panel-2)] px-1.5 py-0.5 text-[10px] text-[var(--ds-text-3)]">
                              {step.nodeType || 'prompt'}
                            </span>
                            {step.requiresApproval && (
                              <ApprovalGateTransition
                                status={approvedStepIds.includes(step.id) ? 'approved' : isPausedHere ? 'pending' : 'pending'}
                                label={approvedStepIds.includes(step.id) ? 'Approved' : isPausedHere ? 'Awaiting approval' : 'Approval Gate'}
                              />
                            )}
                          </div>
                          <p className="mt-1.5 line-clamp-2 text-[11px] text-[var(--ds-text-2)]">
                            {step.promptTemplate}
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-0.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              moveNode(index, -1)
                            }}
                            disabled={index === 0}
                            aria-label="Move node up"
                            className="flex h-6 w-6 cursor-pointer items-center justify-center rounded text-[var(--ds-text-3)] hover:bg-[var(--ds-hover)] hover:text-[var(--ds-text)] disabled:opacity-30"
                          >
                            <ArrowUp className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              moveNode(index, 1)
                            }}
                            disabled={index === steps.length - 1}
                            aria-label="Move node down"
                            className="flex h-6 w-6 cursor-pointer items-center justify-center rounded text-[var(--ds-text-3)] hover:bg-[var(--ds-hover)] hover:text-[var(--ds-text)] disabled:opacity-30"
                          >
                            <ArrowDown className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              removeNode(step.id)
                            }}
                            disabled={steps.length <= 1}
                            aria-label="Remove node"
                            className="flex h-6 w-6 cursor-pointer items-center justify-center rounded text-[var(--ds-text-3)] hover:bg-red-500/10 hover:text-red-500 disabled:opacity-30"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>

                      <div className="mt-2 flex items-center justify-between border-t border-[var(--ds-line)] pt-2 text-[10px]">
                        {isPausedHere ? (
                          <ApprovalGateTransition
                            status={approvedStepIds.includes(step.id) ? 'approved' : 'pending'}
                            label="Awaiting approval"
                          />
                        ) : (
                          <TaskCompletionMorph
                            completed={Boolean(stepResult)}
                            label={stepResult ? `Completed in ${stepResult.durationMs}ms` : 'Ready'}
                          />
                        )}
                        <span className="font-mono text-[var(--ds-text-3)]">
                          {index === 0 ? '{{input}}' : '{{prev}}'}
                        </span>
                      </div>
                    </div>
                    </DragAndDropInertia>

                    {index < steps.length - 1 && (
                      <div data-motion-id="MOTION-000226" className="flex flex-col items-center">
                        <svg width="28" height="24" viewBox="0 0 28 24" className="text-[var(--ds-line-strong)]" aria-hidden="true">
                          <NodeConnectionDrawing d="M14 0 C14 7 14 13 14 19 M9 14 L14 20 L19 14" active={running} />
                          {running && !isStatic && (
                            <path
                              d="M14 0 C14 7 14 13 14 19"
                              fill="none"
                              stroke="var(--ds-accent)"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeDasharray="4 6"
                            >
                              <animate
                                attributeName="stroke-dashoffset"
                                from="20"
                                to="0"
                                dur="0.7s"
                                repeatCount="indefinite"
                              />
                            </path>
                          )}
                        </svg>
                        <WorkflowSignalPropagation running={running} orientation="vertical" />
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>

          {/* Execution Runner */}
          <div className="mt-4 space-y-2.5 border-t border-[var(--ds-line)] pt-4">
            <div
              data-motion-id={!activeExecutionStepId ? 'MOTION-000228' : undefined}
              className="h-1 w-full overflow-hidden rounded-full bg-[var(--ds-panel-2)]"
              aria-hidden="true"
            >
              <div
                className={`relative h-full overflow-hidden rounded-full bg-[var(--ds-accent)] ${
                  !isStatic ? 'transition-[width] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]' : ''
                }`}
                style={{
                  width: running
                    ? `${Math.max(18, Math.round((results.length / Math.max(steps.length, 1)) * 100))}%`
                    : results.length > 0
                      ? `${Math.round((results.length / Math.max(steps.length, 1)) * 100)}%`
                      : '0%',
                }}
              >
                {running && !isStatic && (
                  <span className="omni-progress-silk pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/45 to-transparent" />
                )}
              </div>
            </div>
            <label className="block text-xs font-medium text-[var(--ds-text)]">
              Workflow Input (<code>{'{{input}}'}</code>)
            </label>
            <textarea
              rows={2}
              value={runInput}
              onChange={(e) => setRunInput(e.target.value)}
              placeholder="Paste text, topic, or dataset excerpt to run through the visual graph…"
              className="w-full rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-2)] p-2.5 text-xs text-[var(--ds-text)] outline-none placeholder:text-[var(--ds-text-3)] focus:border-[var(--ds-line-strong)]"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {!running ? (
                  <button
                    type="button"
                    onClick={() => void runWorkflow([], [])}
                    className="ds-btn-primary inline-flex h-8 cursor-pointer items-center gap-1.5 px-3 text-xs font-medium"
                  >
                    <Play className="h-3.5 w-3.5" />
                    <span>Run Workflow</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => abortRef.current?.abort()}
                    className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-red-500/30 bg-red-500/10 px-3 text-xs font-medium text-red-600 dark:text-red-400"
                  >
                    <Square className="h-3 w-3" />
                    <span>Cancel Run</span>
                  </button>
                )}

                {awaitingApproval && (
                  <button
                    type="button"
                    onClick={() => void runWorkflow([awaitingApproval.stepId], results)}
                    className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/12 px-3 text-xs font-medium text-emerald-700 dark:text-emerald-300"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>Approve &amp; Continue</span>
                  </button>
                )}
              </div>

              {statusMessage && (
                <p role="status" className="text-[11px] text-[var(--ds-text-2)]">
                  {statusMessage}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Compact Node Inspector & Templates */}
        <div className="space-y-4">
          {inspectorPresence.rendered && selectedStep ? (
            <div
              data-motion-id="MOTION-000227"
              className={`rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-4 space-y-3 ${
                isStatic
                  ? ''
                  : `transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      inspectorPresence.phase === 'entered'
                        ? 'translate-x-0 opacity-100'
                        : 'translate-x-3 opacity-0'
                    }`
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-[var(--ds-text)]">Node Inspector</h3>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const optimized = compilePrompt({
                        prompt: selectedStep.promptTemplate,
                        workspace: 'workflows',
                        mode: 'enhance',
                      })
                      updateStep(selectedStep.id, { promptTemplate: optimized.optimizedPrompt })
                      setStatusMessage(`Enhanced prompt for "${selectedStep.title}".`)
                    }}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[var(--ds-line)] bg-[var(--ds-panel-2)] px-2 py-1 text-[11px] font-medium text-[var(--ds-text-2)] hover:text-[var(--ds-text)]"
                  >
                    <Sparkles className="h-3 w-3" />
                    Optimize Step
                  </button>
                  <button
                    type="button"
                    onClick={() => setInspectorOpen(false)}
                    aria-label="Close node inspector"
                    className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-[var(--ds-text-3)] transition-colors hover:bg-[var(--ds-hover)] hover:text-[var(--ds-text)]"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-[11px] text-[var(--ds-text-3)]">Stage Title</label>
                <input
                  value={selectedStep.title}
                  onChange={(e) => updateStep(selectedStep.id, { title: e.target.value })}
                  className="h-8 w-full rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-2)] px-2.5 text-xs text-[var(--ds-text)] outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-[var(--ds-text-3)]">Node Type</label>
                  <select
                    value={selectedStep.nodeType || 'prompt'}
                    onChange={(e) =>
                      updateStep(selectedStep.id, {
                        nodeType: e.target.value as WorkflowNodeStep['nodeType'],
                        requiresApproval: e.target.value === 'approval' ? true : selectedStep.requiresApproval,
                      })
                    }
                    className="mt-1 h-8 w-full rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-2)] px-2 text-xs text-[var(--ds-text)] outline-none"
                  >
                    <option value="prompt">Prompt Step</option>
                    <option value="condition">Conditional Branch</option>
                    <option value="approval">Approval Gate</option>
                    <option value="dataset">Document / Dataset</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--ds-text-3)]">Retry Policy</label>
                  <select
                    value={selectedStep.retryCount ?? 1}
                    onChange={(e) => updateStep(selectedStep.id, { retryCount: Number(e.target.value) })}
                    className="mt-1 h-8 w-full rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-2)] px-2 text-xs text-[var(--ds-text)] outline-none"
                  >
                    <option value={0}>No retries</option>
                    <option value={1}>1 retry</option>
                    <option value={2}>2 retries</option>
                    <option value={3}>3 retries</option>
                  </select>
                </div>
              </div>

              {availableModels.length > 0 && (
                <div>
                  <label className="block text-[11px] text-[var(--ds-text-3)]">Step Model</label>
                  <select
                    value={selectedStep.modelId || ''}
                    onChange={(e) => updateStep(selectedStep.id, { modelId: e.target.value || undefined })}
                    className="mt-1 h-8 w-full rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-2)] px-2 text-xs text-[var(--ds-text)] outline-none"
                  >
                    <option value="">Workspace default</option>
                    {availableModels.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.displayName} ({m.providerName})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-[11px] text-[var(--ds-text-3)]">
                  Prompt Template (supports <code>{'{{input}}'}</code> and <code>{'{{prev}}'}</code>)
                </label>
                <textarea
                  rows={4}
                  value={selectedStep.promptTemplate}
                  onChange={(e) => updateStep(selectedStep.id, { promptTemplate: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-2)] p-2.5 text-xs leading-relaxed text-[var(--ds-text)] outline-none focus:border-[var(--ds-line-strong)]"
                />
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--ds-text-2)]">
                <input
                  type="checkbox"
                  checked={Boolean(selectedStep.requiresApproval)}
                  onChange={(e) => updateStep(selectedStep.id, { requiresApproval: e.target.checked })}
                />
                <span>Require human approval before executing this stage</span>
              </label>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setInspectorOpen(true)}
              className="ds-btn-secondary flex w-full cursor-pointer items-center justify-between rounded-xl px-4 py-3 text-xs font-medium"
            >
              <span>Node Inspector closed</span>
              <span className="text-[var(--ds-accent)]">Open Inspector</span>
            </button>
          )}

          {/* Templates & Saved Workflows */}
          <div className="rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-4 space-y-3">
            <h3 className="text-xs font-semibold text-[var(--ds-text)]">Templates &amp; Saved Workflows</h3>
            <div className="space-y-1.5">
              {WORKFLOW_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    setWorkflowName(tpl.name)
                    setSteps(tpl.steps)
                    setSelectedStepId(tpl.steps[0].id)
                    setResults([])
                  }}
                  className="flex w-full cursor-pointer items-center justify-between rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-2)]/60 px-3 py-2 text-left text-xs transition-colors hover:border-[var(--ds-line-strong)]"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-[var(--ds-text)]">{tpl.name}</p>
                    <p className="truncate text-[11px] text-[var(--ds-text-3)]">{tpl.description}</p>
                  </div>
                  <span className="shrink-0 text-[10px] text-[var(--ds-text-3)]">{tpl.steps.length} steps</span>
                </button>
              ))}
              {savedWorkflows.map((wf) => (
                <div
                  key={wf.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-2)] px-3 py-2 text-xs"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setWorkflowName(wf.name)
                      setSteps(wf.steps)
                      setSelectedStepId(wf.steps[0]?.id ?? '')
                    }}
                    className="min-w-0 flex-1 cursor-pointer text-left"
                  >
                    <p className="truncate font-medium text-[var(--ds-text)]">{wf.name}</p>
                    <p className="text-[10px] text-[var(--ds-text-3)]">{wf.steps.length} saved steps</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteSaved(wf.id)}
                    aria-label={`Delete ${wf.name}`}
                    className="cursor-pointer rounded p-1 text-[var(--ds-text-3)] hover:text-red-500"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Execution History */}
          {history.length > 0 && (
            <div className="rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-4 space-y-2">
              <h3 className="text-xs font-semibold text-[var(--ds-text)]">Session Execution History</h3>
              <div className="divide-y divide-[var(--ds-line)] text-xs">
                {history.map((h) => (
                  <div key={h.id} className="flex items-center justify-between py-1.5">
                    <span className="truncate text-[var(--ds-text)]">{h.workflowName}</span>
                    <span className="shrink-0 font-mono text-[10px] text-[var(--ds-text-3)]">
                      {h.status} · {h.ranAt}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Stage Outputs */}
      {results.length > 0 && (
        <div className="rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-4 space-y-3">
          <h3 className="text-xs font-semibold text-[var(--ds-text)]">Execution Outputs</h3>
          <div className="space-y-3">
            {results.map((r) => (
              <div key={r.stepId} className="rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-2)] p-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[var(--ds-text)]">{r.title}</span>
                  <span className="font-mono text-[10px] text-[var(--ds-text-3)]">{r.durationMs}ms</span>
                </div>
                <pre className="mt-2 whitespace-pre-wrap font-sans text-xs leading-relaxed text-[var(--ds-text-2)]">
                  {r.output}
                </pre>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
