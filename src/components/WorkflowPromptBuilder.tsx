'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, Check, Copy, Sparkles, Wand2 } from 'lucide-react'
import { InlineAutoEnhance } from '@/components/prompt-intelligence/InlineAutoEnhance'

type PromptMode = 'generate' | 'improve' | 'expand' | 'shorten'
type PromptPreset = 'image' | 'video' | 'research' | 'coding' | 'chat'

interface PromptRevision {
  id: string
  mode: PromptMode
  preset: PromptPreset
  input: string
  output: string
  negativePrompt?: string
  timestamp: string
}

const PRESET_INSTRUCTIONS: Record<PromptPreset, { label: string; guide: string }> = {
  image: {
    label: 'Image Generation',
    guide: 'Optimize for visual composition, subject clarity, lighting, camera lens, material detail, and style.',
  },
  video: {
    label: 'Video Prompt',
    guide: 'Optimize for temporal motion, camera movement, subject action over time, lighting, and atmosphere.',
  },
  research: {
    label: 'Deep Research',
    guide: 'Optimize for structured inquiry, source verification requirements, edge cases, and evidence formatting.',
  },
  coding: {
    label: 'Coding & Architecture',
    guide: 'Optimize for technical constraints, inputs/outputs, error handling, edge cases, and maintainability.',
  },
  chat: {
    label: 'General Chat',
    guide: 'Optimize for clear role, context, constraints, and expected response format.',
  },
}

const MODE_LABELS: Record<PromptMode, string> = {
  generate: 'Generate from Idea',
  improve: 'Improve Prompt',
  expand: 'Expand Detail',
  shorten: 'Shorten & Tighten',
}

export function WorkflowPromptBuilder({
  onInsertIntoWorkflow,
}: {
  onInsertIntoWorkflow?: (prompt: string) => void
}) {
  const [mode, setMode] = useState<PromptMode>('generate')
  const [preset, setPreset] = useState<PromptPreset>('video')
  const [idea, setIdea] = useState('')
  const [variables, setVariables] = useState('')
  const [includeNegative, setIncludeNegative] = useState(true)
  const [output, setOutput] = useState('')
  const [negativeOutput, setNegativeOutput] = useState('')
  const [history, setHistory] = useState<PromptRevision[]>([])

  useEffect(() => {
    let active = true
    void Promise.resolve().then(() => {
      if (!active) return
      try {
        const raw = localStorage.getItem('omni_workflow_prompt_history')
        if (raw) {
          const parsed = JSON.parse(raw)
          if (Array.isArray(parsed)) setHistory(parsed)
        }
      } catch {}
    })
    return () => { active = false }
  }, [])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)

  async function runPromptBuilder() {
    if (!idea.trim() || loading) return
    setLoading(true)
    setError('')
    try {
      const instruction = [
        `Task: ${MODE_LABELS[mode]} for ${PRESET_INSTRUCTIONS[preset].label}.`,
        PRESET_INSTRUCTIONS[preset].guide,
        variables.trim() ? `Include or respect these variables/constraints: ${variables.trim()}` : '',
        includeNegative && (preset === 'image' || preset === 'video')
          ? 'Return the primary prompt first, then on a new line write "NEGATIVE_PROMPT:" followed by concise things to avoid.'
          : 'Return only the final ready-to-use prompt without preamble.',
      ]
        .filter(Boolean)
        .join('\n')

      const res = await fetch('/api/workflows/run', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          input: idea.trim(),
          steps: [
            {
              id: 'prompt-build',
              title: `${MODE_LABELS[mode]} (${PRESET_INSTRUCTIONS[preset].label})`,
              promptTemplate: `${instruction}\n\nUser input:\n{{input}}`,
            },
          ],
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'Prompt generation failed.')
      }

      const raw = String(data.finalOutput || '').trim()
      const negSplit = raw.split(/\nNEGATIVE_PROMPT:\s*/i)
      const mainPrompt = negSplit[0]?.trim() || raw
      const negPrompt = negSplit[1]?.trim() || ''

      setOutput(mainPrompt)
      setNegativeOutput(negPrompt)

      const entry: PromptRevision = {
        id: `${Date.now()}`,
        mode,
        preset,
        input: idea.trim(),
        output: mainPrompt,
        ...(negPrompt ? { negativePrompt: negPrompt } : {}),
        timestamp: new Date().toISOString(),
      }
      const nextHistory = [entry, ...history].slice(0, 15)
      setHistory(nextHistory)
      try {
        localStorage.setItem('omni_workflow_prompt_history', JSON.stringify(nextHistory))
      } catch {}
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Prompt generation failed.')
    } finally {
      setLoading(false)
    }
  }

  async function copyPrompt() {
    if (!output) return
    const text = negativeOutput ? `${output}\n\nNegative prompt: ${negativeOutput}` : output
    await navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 1800)
  }

  return (
    <div className="space-y-5">
      <div className="omni-card space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--omni-text)]">
              <Wand2 className="h-4 w-4 text-[var(--omni-accent)]" />
              AI Prompt Builder
            </h2>
            <p className="mt-0.5 text-xs text-[var(--omni-text-muted)]">
              Engineer model-aware prompts using live AI inference, then send directly to Chat, Image, Video, or workflow steps.
            </p>
          </div>
          <div data-motion-id="MOTION-000291" className="omni-card-stagger flex flex-wrap gap-1.5">
            {(Object.keys(MODE_LABELS) as PromptMode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-all duration-150 active:scale-[0.97] ${
                  mode === m
                    ? 'border-[var(--omni-accent)] bg-[var(--omni-accent-soft)] text-[var(--omni-accent)] shadow-xs'
                    : 'border-[var(--omni-border)] bg-[var(--omni-surface-2)]/50 text-[var(--omni-text-muted)] hover:-translate-y-px'
                }`}
              >
                {MODE_LABELS[m]}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--omni-text-muted)]">Target Preset</label>
              <select
                value={preset}
                onChange={(e) => setPreset(e.target.value as PromptPreset)}
                className="omni-input w-full text-xs"
              >
                {(Object.keys(PRESET_INSTRUCTIONS) as PromptPreset[]).map((key) => (
                  <option key={key} value={key}>
                    {PRESET_INSTRUCTIONS[key].label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <label className="block text-xs font-medium text-[var(--omni-text-muted)]">
                  Idea or Draft Prompt
                </label>
                <InlineAutoEnhance
                  value={idea}
                  onApply={setIdea}
                  workspace={
                    preset === 'image'
                      ? 'image'
                      : preset === 'research'
                        ? 'research'
                        : preset === 'coding'
                          ? 'coding'
                          : 'workflows'
                  }
                  compact
                  disabled={loading}
                />
              </div>
              <textarea
                value={idea}
                onChange={(e) => setIdea(e.target.value)}
                rows={5}
                placeholder="e.g. A cybernetic owl flying through rain in slow motion, cinematic neon reflections..."
                className="omni-input w-full text-xs leading-5"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--omni-text-muted)]">
                Optional Variables / Constraints
              </label>
              <input
                value={variables}
                onChange={(e) => setVariables(e.target.value)}
                placeholder="e.g. {{subject}}, 35mm lens, formal tone, max 120 words"
                className="omni-input w-full text-xs"
              />
            </div>

            {(preset === 'image' || preset === 'video') && (
              <label className="flex items-center gap-2 text-xs text-[var(--omni-text-muted)]">
                <input
                  type="checkbox"
                  checked={includeNegative}
                  onChange={(e) => setIncludeNegative(e.target.checked)}
                />
                Generate negative prompt
              </label>
            )}

            <button
              type="button"
              onClick={runPromptBuilder}
              disabled={loading || !idea.trim()}
              className="omni-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {loading ? 'Engineering Prompt…' : 'Generate Engineered Prompt'}
            </button>

            {error && (
              <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-400">
                {error}
              </p>
            )}
          </div>

          <div className="flex flex-col justify-between rounded-xl border border-[var(--omni-border)] bg-[var(--omni-canvas)] p-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-[var(--omni-text-muted)]">
                  Engineered Output
                </span>
                {output && (
                  <button
                    type="button"
                    onClick={copyPrompt}
                    className="inline-flex items-center gap-1 rounded-md border border-[var(--omni-border)] px-2 py-1 text-[11px] text-[var(--omni-text-muted)] hover:text-[var(--omni-text)]"
                  >
                    {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                )}
              </div>
              {output ? (
                <>
                  <div className="whitespace-pre-wrap rounded-lg border border-[var(--omni-border)] bg-[var(--omni-surface)] p-3 text-xs leading-relaxed text-[var(--omni-text)]">
                    {output}
                  </div>
                  {negativeOutput && (
                    <div className="rounded-lg border border-amber-500/20 bg-amber-500/5 p-3">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-amber-400">
                        Negative Prompt
                      </p>
                      <p className="mt-1 text-xs text-[var(--omni-text-muted)]">{negativeOutput}</p>
                    </div>
                  )}
                </>
              ) : (
                <p className="py-12 text-center text-xs text-[var(--omni-text-subtle)]">
                  Your AI-engineered prompt will appear here.
                </p>
              )}
            </div>

            {output && (
              <div className="mt-4 flex flex-wrap gap-2 border-t border-[var(--omni-border)] pt-3">
                {onInsertIntoWorkflow && (
                  <button
                    type="button"
                    onClick={() => onInsertIntoWorkflow(output)}
                    className="omni-btn-secondary inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px]"
                  >
                    Use in Workflows
                    <ArrowRight className="h-3 w-3" />
                  </button>
                )}
                <Link
                  href="/workspace/chat"
                  className="omni-btn-secondary inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px]"
                >
                  Open Chat
                </Link>
                <Link
                  href="/workspace/media?tab=image-gen"
                  className="omni-btn-secondary inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px]"
                >
                  Image Studio
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>

      {history.length > 0 && (
        <div className="omni-card space-y-2 p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--omni-text-muted)]">
            Recent Revisions ({history.length})
          </h3>
          <div className="grid gap-2 sm:grid-cols-2">
            {history.slice(0, 6).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setIdea(item.input)
                  setOutput(item.output)
                  setNegativeOutput(item.negativePrompt ?? '')
                  setMode(item.mode)
                  setPreset(item.preset)
                }}
                className="rounded-lg border border-[var(--omni-border)] bg-[var(--omni-canvas)] p-2.5 text-left transition-colors hover:border-[var(--omni-accent)]"
              >
                <p className="text-[10px] font-medium uppercase text-[var(--omni-accent)]">
                  {PRESET_INSTRUCTIONS[item.preset].label} · {MODE_LABELS[item.mode]}
                </p>
                <p className="mt-1 line-clamp-2 text-xs text-[var(--omni-text)]">{item.output}</p>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
