'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import ChatMarkdown from '@/components/chat-markdown'
import { chatModelLabel } from '@/components/model-selector'
import {
  AlertCircle,
  Check,
  Clock,
  Copy,
  Crown,
  History,
  MessageSquare,
  Play,
  Plus,
  Scale,
  Search,
  Sparkles,
  Square,
  Trophy,
  X,
} from 'lucide-react'

type Model = {
  id: string
  displayName: string
  providerModelId: string
  contextWindow: number | null
  maxOutputTokens: number | null
  capabilities: unknown
  provider: { key: string; name: string; costCurrency: string }
}

type ColumnState = {
  modelId: string
  modelName: string
  providerKey: string
  providerName: string
  status: 'idle' | 'running' | 'success' | 'error'
  text: string
  error: string | null
  latencyMs: number | null
  inputTokens: number | null
  outputTokens: number | null
}

type SavedRun = {
  id: string
  requestId: string
  prompt: string
  maxOutputTokens: number
  selectedModelIds: string[]
  createdAt: string
  results: Array<{
    id: string
    modelId: string | null
    providerKey: string
    providerModelId: string
    modelName: string
    providerName: string
    responseText: string
    status: string
    error: string | null
    inputTokens: number | null
    outputTokens: number | null
    latencyMs: number
    kind: string
  }>
}

const SAMPLE_PROMPTS = [
  {
    label: 'Architecture Trade-off',
    prompt: 'Compare PostgreSQL JSONB vs normalized relational tables for multi-tenant SaaS audit logs. Be concise and list clear pros/cons.',
  },
  {
    label: 'Code & Bug Fix',
    prompt: 'Write a debounced TypeScript React hook with cleanup on unmount and explain any stale-closure edge cases.',
  },
  {
    label: 'Reasoning Check',
    prompt: 'A team of 4 engineers deploys 3 microservices in parallel, each taking 12 minutes with 1 shared 4-minute DB migration lock. What is the minimum total wall-clock time and why?',
  },
]

export default function CompareWorkspace({ canCompare }: { canCompare: boolean }) {
  const [models, setModels] = useState<Model[]>([])
  const [loadingModels, setLoadingModels] = useState(true)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [pickerOpen, setPickerOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [providerFilter, setProviderFilter] = useState<string>('all')

  const [prompt, setPrompt] = useState('')
  const [maxTokens, setMaxTokens] = useState(1024)
  const [synthesize, setSynthesize] = useState(true)
  const [running, setRunning] = useState(false)
  const [errorBanner, setErrorBanner] = useState('')
  const [columns, setColumns] = useState<ColumnState[]>([])
  const [synthesisText, setSynthesisText] = useState('')
  const [synthesisLatencyMs, setSynthesisLatencyMs] = useState<number | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)

  const [historyRuns, setHistoryRuns] = useState<SavedRun[]>([])
  const [historyOpen, setHistoryOpen] = useState(false)
  const abortRef = useRef<AbortController | null>(null)

  const loadInitialData = useCallback(async () => {
    try {
      const [modelsRes, historyRes] = await Promise.all([
        fetch('/api/models', { cache: 'no-store' }),
        fetch('/api/compare', { cache: 'no-store' }),
      ])
      if (modelsRes.ok) {
        const data = (await modelsRes.json()) as { models?: Model[] }
        const loaded = data.models ?? []
        setModels(loaded)

        // Pre-pick 3 diverse unflagged live models across different providers cleanly
        setSelectedIds((prev) => {
          if (prev.length >= 2) return prev
          const ordered = [...loaded].sort((a, b) => {
            const af = Boolean((a.capabilities as Record<string, unknown> | null)?.flagged === true)
            const bf = Boolean((b.capabilities as Record<string, unknown> | null)?.flagged === true)
            return Number(af) - Number(bf)
          })
          const picks: Model[] = []
          const usedProviders = new Set<string>()
          for (const m of ordered) {
            if (!usedProviders.has(m.provider.key)) {
              picks.push(m)
              usedProviders.add(m.provider.key)
              if (picks.length === 3) break
            }
          }
          return picks.map((p) => p.id)
        })
      }
      if (historyRes.ok) {
        const hData = (await historyRes.json()) as { runs?: SavedRun[] }
        setHistoryRuns(hData.runs ?? [])
      }
    } finally {
      setLoadingModels(false)
    }
  }, [])

  useEffect(() => {
    void loadInitialData()
  }, [loadInitialData])

  const modelMap = useMemo(() => new Map(models.map((m) => [m.id, m])), [models])

  const selectedModels = useMemo(
    () => selectedIds.map((id) => modelMap.get(id)).filter((m): m is Model => Boolean(m)),
    [modelMap, selectedIds],
  )

  const providers = useMemo(() => {
    const map = new Map<string, string>()
    for (const m of models) map.set(m.provider.key, m.provider.name)
    return [...map.entries()]
  }, [models])

  const filteredModels = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return models.filter((m) => {
      if (providerFilter !== 'all' && m.provider.key !== providerFilter) return false
      if (!q) return true
      return (
        chatModelLabel(m.displayName).toLowerCase().includes(q) ||
        m.provider.name.toLowerCase().includes(q) ||
        m.providerModelId.toLowerCase().includes(q)
      )
    })
  }, [models, providerFilter, searchQuery])

  const toggleModel = (id: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) {
        return prev.length > 2 ? prev.filter((x) => x !== id) : prev
      }
      if (prev.length >= 8) return [...prev.slice(1), id]
      return [...prev, id]
    })
  }

  const pickPresetDiverse = (count: number) => {
    const ordered = [...models].sort((a, b) => {
      const af = Boolean((a.capabilities as Record<string, unknown> | null)?.flagged === true)
      const bf = Boolean((b.capabilities as Record<string, unknown> | null)?.flagged === true)
      return Number(af) - Number(bf)
    })
    const picks: string[] = []
    const seen = new Set<string>()
    for (const m of ordered) {
      if (!seen.has(m.provider.key)) {
        picks.push(m.id)
        seen.add(m.provider.key)
        if (picks.length >= count) break
      }
    }
    if (picks.length >= 2) setSelectedIds(picks)
  }

  const stopComparison = () => {
    abortRef.current?.abort()
    abortRef.current = null
    setRunning(false)
  }

  const runComparison = async () => {
    const trimmed = prompt.trim()
    if (!trimmed || selectedModels.length < 2 || running || !canCompare) return

    setErrorBanner('')
    setSynthesisText('')
    setSynthesisLatencyMs(null)
    setColumns(
      selectedModels.map((m) => ({
        modelId: m.id,
        modelName: chatModelLabel(m.displayName),
        providerKey: m.provider.key,
        providerName: m.provider.name,
        status: 'running',
        text: '',
        error: null,
        latencyMs: null,
        inputTokens: null,
        outputTokens: null,
      })),
    )

    const controller = new AbortController()
    abortRef.current = controller
    setRunning(true)

    try {
      const response = await fetch('/api/compare', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          requestId: crypto.randomUUID(),
          prompt: trimmed,
          modelIds: selectedModels.map((m) => m.id),
          maxOutputTokens: maxTokens,
          synthesize: synthesize && selectedModels.length >= 3,
        }),
      })

      if (!response.ok || !response.body) {
        const errBody = (await response.json().catch(() => ({}))) as { error?: string }
        setErrorBanner(errBody.error || `Comparison failed (HTTP ${response.status}).`)
        setColumns((prev) =>
          prev.map((col) => ({
            ...col,
            status: 'error',
            error: errBody.error || 'Comparison failed to start.',
          })),
        )
        return
      }

      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''

      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        const frames = buffer.split('\n\n')
        buffer = frames.pop() ?? ''

        for (const frame of frames) {
          for (const line of frame.split('\n')) {
            if (!line.startsWith('data: ')) continue
            let ev: Record<string, unknown>
            try {
              ev = JSON.parse(line.slice(6)) as Record<string, unknown>
            } catch {
              continue
            }
            const type = ev.type
            if (type === 'model_delta' && typeof ev.modelId === 'string' && typeof ev.text === 'string') {
              const targetId = ev.modelId
              const delta = ev.text
              setColumns((prev) =>
                prev.map((c) => (c.modelId === targetId ? { ...c, text: c.text + delta } : c)),
              )
            } else if (type === 'model_done' && typeof ev.modelId === 'string') {
              const targetId = ev.modelId
              setColumns((prev) =>
                prev.map((c) =>
                  c.modelId === targetId
                    ? {
                        ...c,
                        status: 'success',
                        latencyMs: typeof ev.latencyMs === 'number' ? ev.latencyMs : c.latencyMs,
                        inputTokens: typeof ev.inputTokens === 'number' ? ev.inputTokens : c.inputTokens,
                        outputTokens: typeof ev.outputTokens === 'number' ? ev.outputTokens : c.outputTokens,
                      }
                    : c,
                ),
              )
            } else if (type === 'model_error' && typeof ev.modelId === 'string') {
              const targetId = ev.modelId
              setColumns((prev) =>
                prev.map((c) =>
                  c.modelId === targetId
                    ? {
                        ...c,
                        status: 'error',
                        latencyMs: typeof ev.latencyMs === 'number' ? ev.latencyMs : c.latencyMs,
                        error: typeof ev.error === 'string' ? ev.error : 'Request failed.',
                      }
                    : c,
                ),
              )
            } else if (type === 'synthesis_delta' && typeof ev.text === 'string') {
              setSynthesisText((prev) => prev + String(ev.text))
            } else if (type === 'synthesis_done' && typeof ev.latencyMs === 'number') {
              setSynthesisLatencyMs(ev.latencyMs)
            }
          }
        }
      }

      // Refresh comparison history silently
      const histRes = await fetch('/api/compare', { cache: 'no-store' })
      if (histRes.ok) {
        const hData = (await histRes.json()) as { runs?: SavedRun[] }
        setHistoryRuns(hData.runs ?? [])
      }
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        setErrorBanner(err instanceof Error ? err.message : 'Comparison interrupted.')
      }
    } finally {
      abortRef.current = null
      setRunning(false)
    }
  }

  const loadSavedRun = (run: SavedRun) => {
    setPrompt(run.prompt)
    setMaxTokens(run.maxOutputTokens)
    const modelCols = run.results
      .filter((r) => r.kind === 'MODEL')
      .map((r): ColumnState => ({
        modelId: r.modelId ?? `${r.providerKey}:${r.providerModelId}`,
        modelName: chatModelLabel(r.modelName),
        providerKey: r.providerKey,
        providerName: r.providerName,
        status: r.status === 'SUCCESS' ? 'success' : r.status === 'ERROR' ? 'error' : 'idle',
        text: r.responseText,
        error: r.error,
        latencyMs: r.latencyMs,
        inputTokens: r.inputTokens,
        outputTokens: r.outputTokens,
      }))
    setColumns(modelCols)
    const synth = run.results.find((r) => r.kind === 'SYNTHESIS')
    setSynthesisText(synth?.responseText ?? '')
    setSynthesisLatencyMs(synth?.latencyMs ?? null)
    setHistoryOpen(false)
  }

  const fastestModelId = useMemo(() => {
    const okCols = columns.filter((c) => c.status === 'success' && typeof c.latencyMs === 'number')
    if (okCols.length < 2) return null
    return okCols.reduce((best, cur) => ((cur.latencyMs ?? Infinity) < (best.latencyMs ?? Infinity) ? cur : best)).modelId
  }, [columns])

  const copyResponse = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedId(id)
      setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1500)
    } catch {}
  }

  const columnMinWidthPx = columns.length <= 2 ? 320 : columns.length <= 4 ? 270 : 290

  return (
    <div data-section="compare" className="mx-auto flex w-full max-w-[1680px] flex-col gap-5 px-4 py-5 sm:px-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--ds-line)] pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--ds-acc-border,rgba(217,119,6,0.35))] bg-[var(--ds-acc-soft,rgba(217,119,6,0.12))] text-[#d97706] dark:text-[#f5a623]">
            <Scale className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-[var(--ds-text)]">Compare Models</h1>
            <p className="text-xs text-[var(--ds-text-3)]">
              Run 2 to 8 verified AI models in parallel side-by-side with latency, token metrics, and consensus synthesis.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setHistoryOpen((v) => !v)}
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel)] px-3 text-xs font-medium text-[var(--ds-text-2)] transition-colors hover:bg-[var(--ds-hover)] hover:text-[var(--ds-text)]"
          >
            <History className="h-3.5 w-3.5" />
            History ({historyRuns.length})
          </button>
          <button
            type="button"
            onClick={() => pickPresetDiverse(3)}
            disabled={loadingModels || running}
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel)] px-3 text-xs font-medium text-[var(--ds-text-2)] transition-colors hover:bg-[var(--ds-hover)] hover:text-[var(--ds-text)] disabled:opacity-50"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#d97706] dark:text-[#f5a623]" />
            3-Provider Trio
          </button>
          <button
            type="button"
            onClick={() => pickPresetDiverse(8)}
            disabled={loadingModels || running}
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel)] px-3 text-xs font-medium text-[var(--ds-text-2)] transition-colors hover:bg-[var(--ds-hover)] hover:text-[var(--ds-text)] disabled:opacity-50"
          >
            All Providers
          </button>
        </div>
      </div>

      {!canCompare && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-900 dark:text-amber-200">
          <div className="flex items-center gap-2">
            <Crown className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>Multi-model side-by-side comparison requires a Pro or Ultra plan.</span>
          </div>
          <Link
            href="/workspace/premium"
            className="rounded-lg bg-amber-600 px-3 py-1.5 font-semibold text-white hover:bg-amber-500"
          >
            Upgrade Plan
          </Link>
        </div>
      )}

      {/* History drawer */}
      {historyOpen && (
        <div className="rounded-2xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-4 shadow-lg">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--ds-text-3)]">
              Recent Comparison Runs
            </h2>
            <button
              type="button"
              onClick={() => setHistoryOpen(false)}
              className="rounded-md p-1 text-[var(--ds-text-3)] hover:bg-[var(--ds-hover)] hover:text-[var(--ds-text)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          {historyRuns.length === 0 ? (
            <p className="text-xs text-[var(--ds-text-3)]">No saved comparisons yet. Run your first prompt below.</p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {historyRuns.map((run) => (
                <button
                  key={run.id}
                  type="button"
                  onClick={() => loadSavedRun(run)}
                  className="flex cursor-pointer flex-col items-start gap-1 rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel-2)] p-3 text-left transition-colors hover:border-[var(--ds-line-strong)] hover:bg-[var(--ds-hover)]"
                >
                  <p className="line-clamp-2 text-xs font-medium text-[var(--ds-text)]">{run.prompt}</p>
                  <span className="text-[11px] text-[var(--ds-text-3)]">
                    {run.results.filter((r) => r.kind === 'MODEL').length} models ·{' '}
                    {new Date(run.createdAt).toLocaleString()}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Selected Models & Prompt Composer */}
      <div className="rounded-2xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-4 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--ds-text-3)]">
              Models ({selectedModels.length}/8)
            </span>
            {selectedModels.map((m) => (
              <span
                key={m.id}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--ds-line-strong)] bg-[var(--ds-panel-2)] px-2.5 py-1 text-xs font-medium text-[var(--ds-text)]"
              >
                <span className="truncate max-w-[190px]">{chatModelLabel(m.displayName)}</span>
                {selectedModels.length > 2 && (
                  <button
                    type="button"
                    disabled={running}
                    onClick={() => toggleModel(m.id)}
                    aria-label={`Remove ${chatModelLabel(m.displayName)}`}
                    className="cursor-pointer rounded p-0.5 text-[var(--ds-text-3)] hover:text-[var(--ds-text)] disabled:opacity-40"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </span>
            ))}
            <button
              type="button"
              disabled={running || loadingModels}
              onClick={() => setPickerOpen((v) => !v)}
              className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border border-dashed border-[var(--ds-line-strong)] px-2.5 text-xs font-medium text-[var(--ds-text-2)] transition-colors hover:bg-[var(--ds-hover)] hover:text-[var(--ds-text)] disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              {pickerOpen ? 'Close Picker' : 'Select Models'}
            </button>
          </div>

          <div className="flex items-center gap-3 text-xs text-[var(--ds-text-2)]">
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={synthesize}
                onChange={(e) => setSynthesize(e.target.checked)}
                disabled={selectedModels.length < 3}
                className="rounded border-[var(--ds-line-strong)]"
              />
              <span className={selectedModels.length < 3 ? 'opacity-50' : ''}>Consensus verdict (3+)</span>
            </label>
            <select
              value={maxTokens}
              onChange={(e) => setMaxTokens(Number(e.target.value))}
              aria-label="Max output tokens per model"
              className="h-7 rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-2)] px-2 text-xs text-[var(--ds-text)]"
            >
              <option value={512}>512 tokens</option>
              <option value={1024}>1024 tokens</option>
              <option value={2048}>2048 tokens</option>
            </select>
          </div>
        </div>

        {/* Searchable Model Picker */}
        {pickerOpen && (
          <div className="mb-4 rounded-xl border border-[var(--ds-line-strong)] bg-[var(--ds-panel-2)] p-3">
            <div className="mb-2.5 flex flex-wrap items-center gap-2">
              <div className="relative min-w-[220px] flex-1">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ds-text-3)]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={`Filter ${models.length} verified models...`}
                  className="h-8 w-full rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel)] pl-8 pr-3 text-xs text-[var(--ds-text)] placeholder:text-[var(--ds-text-3)] focus:border-[#d97706] focus:outline-none"
                />
              </div>
              <div className="flex flex-wrap gap-1">
                <button
                  type="button"
                  onClick={() => setProviderFilter('all')}
                  className={`h-7 cursor-pointer rounded-md px-2 text-[11px] font-medium ${
                    providerFilter === 'all'
                      ? 'bg-[#d97706] text-white'
                      : 'border border-[var(--ds-line)] bg-[var(--ds-panel)] text-[var(--ds-text-2)]'
                  }`}
                >
                  All
                </button>
                {providers.map(([k, name]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setProviderFilter(k)}
                    className={`h-7 cursor-pointer rounded-md px-2 text-[11px] font-medium ${
                      providerFilter === k
                        ? 'bg-[#d97706] text-white'
                        : 'border border-[var(--ds-line)] bg-[var(--ds-panel)] text-[var(--ds-text-2)]'
                    }`}
                  >
                    {name}
                  </button>
                ))}
              </div>
            </div>

            <div className="omni-scrollbar-subtle grid max-h-56 grid-cols-1 gap-1.5 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
              {filteredModels.map((m) => {
                const picked = selectedIds.includes(m.id)
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => toggleModel(m.id)}
                    className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left text-xs transition-colors ${
                      picked
                        ? 'border-[#d97706] bg-[rgba(217,119,6,0.12)] text-[var(--ds-text)]'
                        : 'border-[var(--ds-line)] bg-[var(--ds-panel)] text-[var(--ds-text-2)] hover:bg-[var(--ds-hover)]'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-[var(--ds-text)]">{chatModelLabel(m.displayName)}</p>
                      <p className="truncate text-[10px] text-[var(--ds-text-3)]">{m.provider.name}</p>
                    </div>
                    {picked && <Check className="h-3.5 w-3.5 shrink-0 text-[#d97706] dark:text-[#f5a623]" />}
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {/* Prompt Input */}
        <textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
              e.preventDefault()
              void runComparison()
            }
          }}
          rows={3}
          placeholder="Enter a prompt to test all selected models simultaneously (Cmd/Ctrl + Enter to run)..."
          className="w-full resize-y rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel-2)] p-3 text-sm text-[var(--ds-text)] placeholder:text-[var(--ds-text-3)] focus:border-[#d97706] focus:outline-none"
        />

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {SAMPLE_PROMPTS.map((s) => (
              <button
                key={s.label}
                type="button"
                disabled={running}
                onClick={() => setPrompt(s.prompt)}
                className="cursor-pointer rounded-md border border-[var(--ds-line)] bg-[var(--ds-panel-2)] px-2.5 py-1 text-[11px] text-[var(--ds-text-2)] hover:bg-[var(--ds-hover)] hover:text-[var(--ds-text)] disabled:opacity-50"
              >
                {s.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            {running ? (
              <button
                type="button"
                onClick={stopComparison}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-red-600 px-4 text-xs font-semibold text-white hover:bg-red-500"
              >
                <Square className="h-3.5 w-3.5" />
                Stop Run
              </button>
            ) : (
              <button
                type="button"
                disabled={!canCompare || selectedModels.length < 2 || !prompt.trim()}
                onClick={() => void runComparison()}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-[#d97706] px-4 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#b45309] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Play className="h-3.5 w-3.5" />
                Compare {selectedModels.length} Models
              </button>
            )}
          </div>
        </div>
      </div>

      {errorBanner && (
        <div className="flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-700 dark:text-red-300">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorBanner}</span>
        </div>
      )}

      {/* Side-by-Side Output Columns — Always Horizontal */}
      {columns.length > 0 && (
        <div className="omni-scrollbar-subtle w-full overflow-x-auto pb-2" data-testid="compare-side-by-side-track">
          <div
            className="grid grid-flow-col items-stretch gap-3.5"
            style={{
              gridTemplateColumns: `repeat(${columns.length}, minmax(${columnMinWidthPx}px, 1fr))`,
            }}
          >
            {columns.map((col) => {
              const isFastest = fastestModelId === col.modelId
              return (
                <section
                  key={col.modelId}
                  aria-label={`${col.modelName} comparison output`}
                  className="flex min-h-[320px] max-h-[600px] min-w-0 flex-col overflow-hidden rounded-2xl border border-[var(--ds-line)] bg-[var(--ds-panel)] shadow-sm"
                >
                <header className="flex items-center justify-between gap-2 border-b border-[var(--ds-line)] bg-[var(--ds-panel-2)] px-3.5 py-2.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h2 className="truncate text-xs font-semibold text-[var(--ds-text)]">{col.modelName}</h2>
                      {isFastest && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                          <Trophy className="h-2.5 w-2.5" /> Fastest
                        </span>
                      )}
                    </div>
                    <p className="truncate text-[10px] text-[var(--ds-text-3)]">{col.providerName}</p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {col.status === 'running' ? (
                      <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                        Streaming...
                      </span>
                    ) : col.latencyMs !== null ? (
                      <span className="inline-flex items-center gap-1 rounded-md border border-[var(--ds-line)] bg-[var(--ds-panel)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--ds-text-2)]">
                        <Clock className="h-2.5 w-2.5" />
                        {col.latencyMs}ms
                        {col.outputTokens !== null ? ` · ${col.outputTokens} tok` : ''}
                      </span>
                    ) : null}

                    {col.text && (
                      <button
                        type="button"
                        onClick={() => void copyResponse(col.modelId, col.text)}
                        title="Copy response"
                        className="cursor-pointer rounded-md p-1 text-[var(--ds-text-3)] hover:bg-[var(--ds-hover)] hover:text-[var(--ds-text)]"
                      >
                        {copiedId === col.modelId ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                      </button>
                    )}
                  </div>
                </header>

                <div className="omni-scrollbar-subtle flex-1 overflow-y-auto p-3.5">
                  {col.error ? (
                    <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-700 dark:text-red-300">
                      {col.error}
                    </div>
                  ) : col.text ? (
                    <ChatMarkdown content={col.text} isStreaming={col.status === 'running'} />
                  ) : (
                    <p className="text-xs text-[var(--ds-text-3)]">Waiting for first token...</p>
                  )}
                </div>

                {col.status === 'success' && prompt.trim() && (
                  <footer className="border-t border-[var(--ds-line)] bg-[var(--ds-panel-2)]/60 px-3.5 py-2">
                    <Link
                      href={`/workspace/chat?prompt=${encodeURIComponent(prompt.trim())}`}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--ds-text-2)] hover:text-[#d97706] dark:hover:text-[#f5a623]"
                    >
                      <MessageSquare className="h-3 w-3" />
                      Continue in Chat
                    </Link>
                  </footer>
                )}
              </section>
            )
          })}
          </div>
        </div>
      )}

      {/* Optional Consensus Verdict */}
      {synthesisText && (
        <section className="rounded-2xl border border-[var(--ds-acc-border,rgba(217,119,6,0.35))] bg-[var(--ds-panel)] p-4 shadow-sm">
          <header className="mb-2.5 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#d97706] dark:text-[#f5a623]" />
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--ds-text)]">
                Consolidated Comparison Verdict
              </h2>
            </div>
            {synthesisLatencyMs !== null && (
              <span className="font-mono text-[10px] text-[var(--ds-text-3)]">{synthesisLatencyMs}ms</span>
            )}
          </header>
          <ChatMarkdown content={synthesisText} isStreaming={running} />
        </section>
      )}
    </div>
  )
}
