'use client'

import styles from './studio-navigation.module.css'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { requiresTrainingConsent } from '@/lib/flagship-models'
import { ArrowPathIcon, CheckCircleIcon, ScaleIcon, XCircleIcon } from '@heroicons/react/24/outline'

type Model = { id: string; displayName: string; providerModelId: string; provider: { key: string; name: string; costCurrency: string } }
type Result = {
  comparisonId?: string
  resultId?: string
  modelId: string
  model: string
  provider: string
  text: string
  status: 'SUCCESS' | 'ERROR' | 'RUNNING'
  error: string | null
  latencyMs: number
  usage: { inputTokens: number | string; outputTokens: number | string; estimated: boolean }
  providerCost: string | null
  providerCostCurrency: string | null
  rating?: number | null
  kind?: 'MODEL' | 'SYNTHESIS'
}
type SavedComparison = { id: string; prompt: string; createdAt: string; selectedModelIds: string[]; results: Result[] }

export default function CompareWorkspace({ canStartComparisons }: { canStartComparisons: boolean }) {
  const [models, setModels] = useState<Model[]>([])
  const [selected, setSelected] = useState<string[]>([])
  const [prompt, setPrompt] = useState('')
  const [consensusMode, setConsensusMode] = useState(false)
  const [consensusModelId, setConsensusModelId] = useState('')
  const [activeComparisonId, setActiveComparisonId] = useState('')
  const [activeSourceModelIds, setActiveSourceModelIds] = useState<string[]>([])
  const [synthesizing, setSynthesizing] = useState(false)
  const [results, setResults] = useState<Result[]>([])
  const [history, setHistory] = useState<SavedComparison[]>([])
  const [historyHasMore, setHistoryHasMore] = useState(false)
  const [loadingMoreHistory, setLoadingMoreHistory] = useState(false)
  const [loadingModels, setLoadingModels] = useState(canStartComparisons)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState('')
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    if (!canStartComparisons) {
      return
    }
    let active = true
    fetch('/api/models', { cache: 'no-store' })
      .then(async (response) => {
        const payload = await response.json()
        if (!response.ok) throw new Error(payload.error || 'Could not load available models.')
        if (active) setModels((payload.models ?? []).filter((model: Model) => !requiresTrainingConsent(model.provider.key, model.providerModelId)))
      })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : 'Could not load available models.') })
      .finally(() => { if (active) setLoadingModels(false) })
    return () => { active = false }
  }, [canStartComparisons])

  useEffect(() => {
    let active = true
    fetch('/api/compare?limit=10', { cache: 'no-store' })
      .then(async (response) => {
        const payload = await response.json()
        if (!response.ok) throw new Error(payload.error || 'Could not load comparison history.')
        if (active) {
          setHistory(payload.comparisons ?? [])
          setHistoryHasMore(Boolean(payload.hasMore))
        }
      })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : 'Could not load comparison history.') })
    return () => { active = false }
  }, [])

  const selectedModels = useMemo(() => models.filter((model) => selected.includes(model.id)), [models, selected])
  function toggleModel(id: string) {
    const max = consensusMode ? 5 : 4
    setSelected((current) => current.includes(id) ? current.filter((item) => item !== id) : current.length < max ? [...current, id] : current)
  }

  function toggleConsensusMode(enabled: boolean) {
    setConsensusMode(enabled)
    if (!enabled) setSelected((current) => current.slice(0, 4))
  }

  async function compare() {
    setRunning(true)
    setError('')
    setActiveComparisonId('')
    setActiveSourceModelIds([...selected])
    setConsensusModelId('')
    setResults(selectedModels.map((model) => ({
      modelId: model.id, model: model.displayName, provider: model.provider.name, text: '',
      status: 'RUNNING', error: null, latencyMs: 0,
      usage: { inputTokens: 0, outputTokens: 0, estimated: true }, providerCost: null,
      providerCostCurrency: null,
    })))
    const abort = new AbortController()
    abortRef.current = abort
    try {
      const response = await fetch('/api/compare', {
        method: 'POST',
        signal: abort.signal,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ requestId: crypto.randomUUID(), prompt, modelIds: selected, maxOutputTokens: 1024 }),
      })
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}))
        throw new Error(payload.error || 'The comparison could not be started.')
      }
      if (!response.body) throw new Error('Streaming is unavailable for this comparison.')
      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      let receivedDone = false
      while (true) {
        const { value, done } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n')
        let boundary = buffer.indexOf('\n\n')
        while (boundary >= 0) {
          const frame = buffer.slice(0, boundary)
          buffer = buffer.slice(boundary + 2)
          const data = frame.split('\n').filter((line) => line.startsWith('data:')).map((line) => line.slice(5).trimStart()).join('\n')
          if (data) {
            const event = JSON.parse(data)
            if (event.type === 'start' && typeof event.comparisonId === 'string') {
              setActiveComparisonId(event.comparisonId)
            } else if (event.type === 'delta' && typeof event.modelId === 'string' && typeof event.text === 'string') {
              setResults((current) => current.map((item) => item.modelId === event.modelId ? { ...item, text: item.text + event.text } : item))
            } else if (event.type === 'result') {
              setResults((current) => current.map((item) => item.modelId === event.result.modelId ? event.result : item))
            } else if (event.type === 'error') {
              throw new Error('The comparison could not finish. Completed model results are retained.')
            } else if (event.type === 'done') receivedDone = true
          }
          boundary = buffer.indexOf('\n\n')
        }
      }
      if (!receivedDone) throw new Error('The comparison stream ended before all models finished. Completed results are retained.')
      const historyResponse = await fetch('/api/compare?limit=10', { cache: 'no-store' })
      if (historyResponse.ok) {
        const historyPayload = await historyResponse.json()
        setHistory(historyPayload.comparisons ?? [])
        setHistoryHasMore(Boolean(historyPayload.hasMore))
      }
    } catch (reason) {
      const wasCanceled = reason instanceof Error && reason.name === 'AbortError'
      setError(wasCanceled ? 'Comparison canceled. Completed results and partial responses are retained.' : reason instanceof Error ? reason.message : 'The comparison failed.')
      setResults((current) => current.map((item) => item.status === 'RUNNING' ? { ...item, status: 'ERROR', error: wasCanceled ? 'CLIENT_CANCELLED' : 'STREAM_INTERRUPTED' } : item))
    } finally {
      abortRef.current = null
      setRunning(false)
    }
  }

  function reopenComparison(comparison: SavedComparison) {
    setPrompt(comparison.prompt)
    setResults(comparison.results)
    setActiveComparisonId(comparison.id)
    setActiveSourceModelIds(comparison.selectedModelIds)
    setConsensusMode(comparison.selectedModelIds.length >= 3)
    setConsensusModelId('')
    setError('')
  }

  async function synthesizeConsensus() {
    if (!activeComparisonId || !consensusModelId || synthesizing) return
    const synthesisModel = models.find((model) => model.id === consensusModelId)
    if (!synthesisModel) return
    setSynthesizing(true)
    setError('')
    setResults((current) => [...current.filter((result) => result.kind !== 'SYNTHESIS'), {
      modelId: synthesisModel.id, model: `${synthesisModel.displayName} — Consensus synthesis`, provider: synthesisModel.provider.name,
      text: '', status: 'RUNNING', error: null, latencyMs: 0,
      usage: { inputTokens: 0, outputTokens: 0, estimated: true }, providerCost: null, providerCostCurrency: null, kind: 'SYNTHESIS',
    }])
    const abort = new AbortController()
    abortRef.current = abort
    try {
      const response = await fetch(`/api/compare/${encodeURIComponent(activeComparisonId)}/consensus`, {
        method: 'POST', signal: abort.signal, headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ requestId: crypto.randomUUID(), modelId: consensusModelId, maxOutputTokens: 1200 }),
      })
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}))
        throw new Error(payload.error || 'Consensus synthesis could not be started.')
      }
      if (!response.body) throw new Error('Streaming is unavailable for this synthesis.')
      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      let receivedDone = false
      while (true) {
        const { value, done } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n')
        let boundary = buffer.indexOf('\n\n')
        while (boundary >= 0) {
          const frame = buffer.slice(0, boundary)
          buffer = buffer.slice(boundary + 2)
          const data = frame.split('\n').filter((line) => line.startsWith('data:')).map((line) => line.slice(5).trimStart()).join('\n')
          if (data) {
            const event = JSON.parse(data)
            if (event.type === 'delta' && event.modelId === consensusModelId && typeof event.text === 'string') {
              setResults((current) => current.map((item) => item.kind === 'SYNTHESIS' ? { ...item, text: item.text + event.text } : item))
            } else if (event.type === 'result') {
              setResults((current) => [...current.filter((item) => item.kind !== 'SYNTHESIS'), event.result])
            } else if (event.type === 'done') receivedDone = true
          }
          boundary = buffer.indexOf('\n\n')
        }
      }
      if (!receivedDone) throw new Error('The synthesis stream ended before completion.')
      const historyResponse = await fetch('/api/compare?limit=10', { cache: 'no-store' })
      if (historyResponse.ok) {
        const historyPayload = await historyResponse.json()
        setHistory(historyPayload.comparisons ?? [])
      }
    } catch (reason) {
      const wasCanceled = reason instanceof Error && reason.name === 'AbortError'
      setError(wasCanceled ? 'Synthesis canceled.' : reason instanceof Error ? reason.message : 'Consensus synthesis failed.')
      setResults((current) => current.map((item) => item.kind === 'SYNTHESIS' && item.status === 'RUNNING' ? { ...item, status: 'ERROR', error: wasCanceled ? 'CLIENT_CANCELLED' : 'SYNTHESIS_FAILED' } : item))
    } finally {
      abortRef.current = null
      setSynthesizing(false)
    }
  }

  async function loadOlderComparisons() {
    const before = history.at(-1)?.id
    if (!before || loadingMoreHistory) return
    setLoadingMoreHistory(true)
    try {
      const response = await fetch(`/api/compare?limit=10&before=${encodeURIComponent(before)}`, { cache: 'no-store' })
      const payload = await response.json()
      if (!response.ok) throw new Error(payload.error || 'Could not load older comparisons.')
      setHistory((current) => [...current, ...(payload.comparisons ?? [])])
      setHistoryHasMore(Boolean(payload.hasMore))
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not load older comparisons.')
    } finally {
      setLoadingMoreHistory(false)
    }
  }

  async function rateResult(resultId: string, rating: number) {
    const active = results.find((item) => item.resultId === resultId)
    const comparison = history.find((item) => item.results.some((result) => result.resultId === resultId))
    const comparisonId = active?.comparisonId ?? comparison?.id
    if (!comparisonId) return
    try {
      const response = await fetch(`/api/compare/${encodeURIComponent(comparisonId)}/results/${encodeURIComponent(resultId)}/rating`, {
        method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ rating }),
      })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) {
        setError(payload.error || 'Could not save this rating.')
        return
      }
      setHistory((current) => current.map((item) => item.id !== comparisonId ? item : {
        ...item, results: item.results.map((entry) => entry.resultId === resultId ? { ...entry, rating } : entry),
      }))
      setResults((current) => current.map((entry) => entry.resultId === resultId ? { ...entry, rating } : entry))
      setError('')
    } catch {
      setError('Could not save this rating. Check your connection and try again.')
    }
  }

  return (
    <div className={`dark ${styles.compare} px-4 py-6 sm:px-8 sm:py-8`}>
      <div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"><ScaleIcon className="h-5 w-5" /></span><div><p className="text-sm text-[var(--text-secondary)]">Run one prompt across {consensusMode ? '3–5' : '2–4'} operational models</p><h2 className="text-2xl font-semibold tracking-[-0.03em]">{consensusMode ? 'Consensus mode' : 'Compare models'}</h2></div></div>
      {canStartComparisons ? <div className="mt-7 rounded-2xl border border-[var(--border)] bg-[var(--sidebar)] p-5 sm:p-6">
        <label className="mb-5 flex items-start gap-3 rounded-xl border border-[var(--border)] bg-[var(--background)] p-3 text-sm"><input type="checkbox" checked={consensusMode} onChange={(event) => toggleConsensusMode(event.target.checked)} className="mt-0.5 accent-[var(--primary)]" /><span><span className="block font-semibold">Consensus mode</span><span className="mt-1 block text-xs leading-5 text-[var(--text-secondary)]">Collect 3–5 model answers, then send them to a separate synthesis model. That additional provider request may incur additional cost.</span></span></label>
        <label htmlFor="compare-prompt" className="text-sm font-semibold">Your prompt</label>
        <textarea id="compare-prompt" value={prompt} onChange={(event) => setPrompt(event.target.value)} maxLength={8000} rows={5} placeholder="Ask the same question to every selected model…" className="mt-2 w-full resize-y rounded-xl border border-[var(--border)] bg-[var(--background)] p-3 text-sm outline-none focus:border-[var(--primary)]" />
        <div className="mt-5 flex items-center justify-between gap-3"><p className="text-sm font-medium">Choose source models <span className="font-normal text-[var(--text-secondary)]">({selected.length}/{consensusMode ? 5 : 4} selected)</span></p><p className="text-xs text-[var(--text-secondary)]">Only verified, configured models appear.</p></div>
        {loadingModels ? <p className="mt-3 text-sm text-[var(--text-secondary)]">Loading available models…</p> : models.length === 0 ? <p className="mt-3 rounded-lg bg-[var(--background)] p-3 text-sm text-[var(--text-secondary)]">No configured operational models are available for this account.</p> : <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{models.map((model) => <label key={model.id} className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition-colors ${selected.includes(model.id) ? 'border-[var(--primary)] bg-indigo-50/60 dark:bg-indigo-950/20' : 'border-[var(--border)] hover:border-slate-400'}`}><input type="checkbox" checked={selected.includes(model.id)} disabled={!selected.includes(model.id) && selected.length >= (consensusMode ? 5 : 4)} onChange={() => toggleModel(model.id)} className="accent-[var(--primary)]" /><span className="min-w-0"><span className="block truncate text-sm font-medium">{model.displayName}</span><span className="block truncate text-xs text-[var(--text-secondary)]">{model.provider.name}</span></span></label>)}</div>}
        {error && <p role="alert" className="mt-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-300">{error}</p>}
        <div className="mt-5 flex flex-wrap items-center gap-3"><button type="button" disabled={running || loadingModels || selected.length < (consensusMode ? 3 : 2) || !prompt.trim()} onClick={compare} className="btn-primary disabled:cursor-not-allowed disabled:opacity-50">{running ? <><ArrowPathIcon className="mr-2 h-4 w-4 animate-spin" /> Running…</> : consensusMode ? 'Collect consensus answers' : 'Run comparison'}</button>{running && <button type="button" onClick={() => abortRef.current?.abort()} className="btn-outline">Stop run</button>}<p className="text-xs text-[var(--text-secondary)]">{consensusMode ? 'Source and synthesis models make separate, metered provider requests.' : 'Each selected model makes a separate provider request.'}</p></div>
      </div> : <section className="mt-7 rounded-2xl border border-[var(--border)] bg-[var(--sidebar)] p-5 sm:p-6"><h3 className="font-semibold">New comparisons are unavailable</h3><p className="mt-2 text-sm leading-6 text-[var(--text-secondary)]">Your saved comparison history remains available. Start a trial or choose a plan with model comparison access to run new requests.</p><Link href="/billing?feature=compare" className="btn-primary mt-4 inline-flex">View plans</Link></section>}
      {results.length > 0 && <section className="mt-8"><div className="mb-3 flex items-center justify-between"><h3 className="font-semibold">Responses</h3><p className="text-xs text-[var(--text-secondary)]">Provider-reported usage when available; otherwise token counts are estimates.</p></div><div className={styles.answers}>{results.map((result) => <article key={result.modelId} className="min-w-0 rounded-2xl border border-[var(--border)] bg-[var(--sidebar)]"><div className="flex items-start justify-between gap-3 border-b border-[var(--border)] p-4"><div className="min-w-0"><h4 className="truncate text-sm font-semibold">{result.model}</h4><p className="mt-1 text-xs text-[var(--text-secondary)]">{result.provider}{result.latencyMs ? ` · ${result.latencyMs} ms` : ''}{result.kind === 'SYNTHESIS' ? ' · synthesis' : ''}</p></div>{result.status === 'RUNNING' ? <ArrowPathIcon className="h-5 w-5 shrink-0 animate-spin text-[var(--primary)]" /> : result.status === 'SUCCESS' ? <CheckCircleIcon className="h-5 w-5 shrink-0 text-emerald-600" /> : <XCircleIcon className="h-5 w-5 shrink-0 text-rose-600" />}</div><div className="max-h-[28rem] overflow-auto p-4">{result.kind === 'SYNTHESIS' && <p className="mb-3 text-xs text-[var(--text-secondary)]">Any agreement is heuristic and does not establish factual accuracy. This synthesis is not externally fact-checked.</p>}{result.status === 'ERROR' && <p role="status" className="mb-3 text-sm text-rose-700 dark:text-rose-300">This model failed ({result.error}). Other results remain available.</p>}{result.text ? <pre className={`whitespace-pre-wrap break-words font-sans text-sm leading-6 ${result.status === 'ERROR' ? 'text-[var(--text-secondary)]' : ''}`}>{result.text}</pre> : result.status === 'RUNNING' ? <p className="text-sm text-[var(--text-secondary)]">Waiting for response…</p> : null}</div><footer className="flex flex-wrap gap-x-4 gap-y-1 border-t border-[var(--border)] px-4 py-3 text-xs text-[var(--text-secondary)]"><span>Input: {result.usage.inputTokens}{result.usage.estimated ? ' est.' : ''}</span><span>Output: {result.usage.outputTokens}{result.usage.estimated ? ' est.' : ''}</span>{result.providerCost && <span>Provider cost: {result.providerCost} {result.providerCostCurrency}</span>}</footer>{result.resultId && result.status === 'SUCCESS' && result.kind !== 'SYNTHESIS' && <div className="flex items-center gap-1 border-t border-[var(--border)] px-4 py-3" aria-label="Rate this model response"> <span className="mr-2 text-xs text-[var(--text-secondary)]">Your rating</span>{[1, 2, 3, 4, 5].map((rating) => <button key={rating} type="button" onClick={() => rateResult(result.resultId!, rating)} aria-label={`Rate ${rating} out of 5`} aria-pressed={result.rating === rating} className={`rounded px-1 text-lg leading-none ${result.rating && result.rating >= rating ? 'text-amber-500' : 'text-slate-300 hover:text-amber-400'}`}>★</button>)}</div>}</article>)}</div></section>}
      {consensusMode && activeComparisonId && activeSourceModelIds.length >= 3 && results.filter((result) => result.kind !== 'SYNTHESIS' && result.status === 'SUCCESS').length >= 3 && <section className="mt-6 rounded-2xl border border-[var(--border)] bg-[var(--sidebar)] p-5"><h3 className="font-semibold">Synthesize consensus</h3><p className="mt-1 text-sm leading-6 text-[var(--text-secondary)]">A separate model will identify shared conclusions, disagreements, missing information, and potentially unsupported claims from the saved answers. It does not perform external fact-checking.</p><div className="mt-4 flex flex-wrap items-center gap-3"><select aria-label="Consensus synthesis model" value={consensusModelId} onChange={(event) => setConsensusModelId(event.target.value)} className="min-w-64 rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm"><option value="">Choose a synthesis model</option>{models.filter((model) => !activeSourceModelIds.includes(model.id)).map((model) => <option key={model.id} value={model.id}>{model.displayName} · {model.provider.name}</option>)}</select><button type="button" disabled={!consensusModelId || synthesizing || running} onClick={synthesizeConsensus} className="btn-primary disabled:opacity-50">{synthesizing ? 'Synthesizing…' : 'Generate synthesis'}</button>{synthesizing && <button type="button" onClick={() => abortRef.current?.abort()} className="btn-outline">Stop synthesis</button>}</div></section>}
      <section className="mt-8 rounded-2xl border border-[var(--border)] bg-[var(--sidebar)] p-5"><div className="flex items-center justify-between gap-3"><div><h3 className="font-semibold">Saved comparisons</h3><p className="mt-1 text-xs text-[var(--text-secondary)]">Your comparison runs are saved to your account.</p></div></div>{history.length ? <><ul className="mt-4 divide-y divide-[var(--border)]">{history.map((comparison) => <li key={comparison.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div className="min-w-0 flex-1"><p className="truncate text-sm">{comparison.prompt}</p><p className="mt-1 text-xs text-[var(--text-secondary)]">{comparison.results.length} model results · {new Date(comparison.createdAt).toLocaleString()}</p></div><button type="button" onClick={() => reopenComparison(comparison)} className="btn-outline">View</button></li>)}</ul>{historyHasMore && <button type="button" onClick={loadOlderComparisons} disabled={loadingMoreHistory} className="btn-outline mt-4">{loadingMoreHistory ? 'Loading…' : 'Load older comparisons'}</button>}</> : <p className="mt-4 text-sm text-[var(--text-secondary)]">No saved comparisons yet.</p>}</section>
      {selectedModels.length > 0 && <p className="sr-only" aria-live="polite">Selected {selectedModels.length} models.</p>}
    </div>
  )
}
