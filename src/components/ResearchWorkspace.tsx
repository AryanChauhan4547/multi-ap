'use client'

import { useState, useRef, useEffect, FormEvent } from 'react'
import { MagnifyingGlassIcon, AcademicCapIcon, DocumentTextIcon, ArrowPathIcon, XMarkIcon, SparklesIcon, ChevronDownIcon, ChevronUpIcon } from '@heroicons/react/24/outline'

import { consumeMediaStream } from '@/lib/media-stream'
import ChatMarkdown from '@/components/chat-markdown'
import type { ResearchMedia } from '@/lib/research-media'
import type { ResearchSource } from '@/lib/research-search'

interface ResearchFinding {
  iteration: number
  query: string
  response: string
  subQuestions: string[]
}

interface ResearchState {
  phase: 'idle' | 'running' | 'complete' | 'error'
  currentIteration: number
  totalIterations: number
  message: string
  findings: ResearchFinding[]
  finalReport: string
  error: string | null
}

const DEPTH_OPTIONS = [
  { value: 'quick', label: 'Quick (2 iterations)', description: 'Fast overview, 2 research rounds' },
  { value: 'standard', label: 'Standard (3 iterations)', description: 'Balanced depth, 3 research rounds' },
  { value: 'deep', label: 'Deep (4 iterations)', description: 'Comprehensive, 4 research rounds' },
]

export function ResearchWorkspace() {
  const [mode, setMode] = useState<'research' | 'search'>('research')
  const [models, setModels] = useState<Array<{id: string; displayName: string; provider: {name: string}}>>([])
  const [sources, setSources] = useState<ResearchSource[]>([])
  const [media, setMedia] = useState<ResearchMedia[]>([])
  const [coverage, setCoverage] = useState('')
  const [topic, setTopic] = useState('')
  const [depth, setDepth] = useState<'quick' | 'standard' | 'deep'>('standard')
  const [modelId, setModelId] = useState('')
  const [state, setState] = useState<ResearchState>({
    phase: 'idle',
    currentIteration: 0,
    totalIterations: 0,
    message: '',
    findings: [],
    finalReport: '',
    error: null,
  })
  const [showReport, setShowReport] = useState(false)
  const [showFindings, setShowFindings] = useState(true)
  const eventSourceRef = useRef<AbortController | null>(null)
  const reportRef = useRef<HTMLDivElement>(null)

  const abortResearch = () => {
    if (eventSourceRef.current) {
      eventSourceRef.current.abort()
      eventSourceRef.current = null
    }
    setState(prev => ({ ...prev, phase: 'idle', message: 'Research cancelled.' }))
  }

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!topic.trim()) return

    if (eventSourceRef.current) {
      eventSourceRef.current.abort()
    }

    setState({
      phase: 'running',
      currentIteration: 0,
      totalIterations: 0,
      message: 'Starting research...',
      findings: [],
      finalReport: '',
      error: null,
    })
    setShowReport(false)
    setShowFindings(true)

    const abort = new AbortController()
    eventSourceRef.current = abort
    setSources([])
    setMedia([])
    setCoverage('')

    try {
      const response = await fetch('/api/research', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ topic: topic.trim(), modelId: modelId || undefined, depth, mode }),
        signal: abort.signal,
      })

      if (!response.ok) {
        const err = await response.json().catch(() => ({ error: 'Research failed' }))
        throw new Error(err.error || 'Research request failed')
      }
      await consumeMediaStream(response, handleStreamEvent)
    } catch (error) {
      if (abort.signal.aborted) return
      setState(prev => ({ ...prev, phase: 'error', error: error instanceof Error ? error.message : 'Failed to start research' }))
      return
    }

  }

  const handleStreamEvent = (data: any) => {
    if (data.type === 'media' && Array.isArray(data.media)) setMedia(data.media)
    if (data.sources) setSources(data.sources)
    if (data.coverage) setCoverage(data.coverage)
    setState(prev => {
      switch (data.type) {
        case 'phase':
          return {
            ...prev,
            currentIteration: data.iteration,
            totalIterations: data.totalIterations,
            message: data.message,
          }
        case 'finding':
          return {
            ...prev,
            findings: [...prev.findings, {
              iteration: data.iteration,
              query: data.query,
              response: data.response,
              subQuestions: data.subQuestions || [],
            }],
          }
        case 'complete':
          eventSourceRef.current = null
          return {
            ...prev,
            phase: 'complete',
            currentIteration: data.iterations,
            totalIterations: data.iterations,
            message: 'Research complete!',
            findings: data.findings,
            finalReport: data.report,
          }
        case 'error':
          eventSourceRef.current = null
          return {
            ...prev,
            phase: 'error',
            error: data.message,
          }
        default:
          return prev
      }
    })

    if (data.type === 'complete') {
      setShowReport(true)
      setShowFindings(false)
    }
  }

  const startNewResearch = () => {
    setMedia([])
    setState({
      phase: 'idle',
      currentIteration: 0,
      totalIterations: 0,
      message: '',
      findings: [],
      finalReport: '',
      error: null,
    })
    setTopic('')
    setShowReport(false)
    setShowFindings(true)
  }

  const copyReport = async () => {
    if (state.finalReport) {
      await navigator.clipboard.writeText(state.finalReport)
    }
  }

  useEffect(() => {
    const abort = new AbortController()
    fetch('/api/models', { signal: abort.signal }).then(r => r.json()).then(data => setModels(data.models ?? [])).catch(() => {})
    return () => {
      abort.abort()
      eventSourceRef.current?.abort()
    }
  }, [])

  const isRunning = state.phase === 'running'

  return (
    <div className="flex h-full flex-col bg-background">
      <div className="flex-shrink-0 border-b border-border bg-background/80 backdrop-blur-sm sticky top-0 z-10">
        <div className="mx-auto max-w-4xl px-4 py-3">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-xl bg-primary/10 text-primary">
                <AcademicCapIcon className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h1 className="text-lg font-semibold text-text-primary">Deep Research</h1>
                <p className="text-xs text-text-tertiary">Evidence analysis, cited reports and online source discovery</p>
              </div>
            </div>
            {state.phase === 'complete' && state.finalReport && (
              <button
                onClick={copyReport}
                className="btn-ghost btn-sm h-9 gap-1.5 text-text-secondary hover:text-primary"
                aria-label="Copy report"
              >
                <DocumentTextIcon className="h-4 w-4" />
                <span className="hidden sm:inline">Copy</span>
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto mx-auto max-w-4xl w-full px-4 py-4">
        {media.length > 0 && (
          <section className="card mb-4 space-y-3 p-4" aria-label="Image and video references">
            <h2 className="font-semibold">Image and video references</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {media.map(item => (
                <figure className="min-w-0 overflow-hidden rounded-lg border border-border" key={item.source}>
                  {item.kind === 'video' ? (
                    <video controls playsInline preload="none" src={item.url} aria-label={item.title} className="aspect-video w-full bg-black" />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element -- Commons supplies a thumbnail URL.
                    <img src={item.url} alt={item.title} loading="lazy" className="aspect-video w-full object-contain" />
                  )}
                  <figcaption className="p-3 text-sm">
                    <a href={item.source} target="_blank" rel="noopener noreferrer" className="break-words text-primary underline">{item.title}</a>
                    <p className="text-xs text-text-secondary">Wikimedia Commons · source and license</p>
                  </figcaption>
                </figure>
              ))}
            </div>
          </section>
        )}
        {sources.length > 0 && <section className="card mb-4 space-y-3 p-4" aria-label="Retrieved sources">
          <h2 className="font-semibold">Sources ({sources.length})</h2><p className="text-xs text-text-tertiary">{coverage}</p>
          {sources.map(source => <details key={source.url} className="rounded-lg border border-border p-3"><summary className="cursor-pointer"><a className="text-primary underline" href={source.url} target="_blank" rel="noopener noreferrer">[{source.id}] {source.title}</a><span className="block text-xs text-text-tertiary">{source.origin}</span></summary><p className="mt-2 whitespace-pre-wrap text-sm">{source.text}</p></details>)}
        </section>}
        {(state.phase === 'idle' || state.phase === 'error') && (
          <form onSubmit={handleSubmit} className="space-y-4 animate-fade-in">
            <div className="grid grid-cols-2 gap-3" aria-label="Research mode">
              <button type="button" aria-pressed={mode === 'research'} onClick={() => setMode('research')} className={mode === 'research' ? 'btn-primary' : 'btn-outline'}>Deep Research</button>
              <button type="button" aria-pressed={mode === 'search'} onClick={() => setMode('search')} className={mode === 'search' ? 'btn-primary' : 'btn-outline'}>Online Search</button>
            </div>
            <p className="text-sm text-text-secondary">{mode === 'research' ? 'AI plans questions, searches evidence, compares claims and synthesizes a cited report.' : 'Find web sources, images and videos.'} Search includes Wikipedia, academic databases and technology news. General web results are available when Brave Search is configured.</p>
            <div className="card p-4 rounded-xl border border-card-border bg-card shadow-sm">
              <label htmlFor="topic" className="block text-sm font-medium text-text-primary mb-2">
                Research Topic
              </label>
              <textarea
                id="topic"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                rows={3}
                className="w-full min-h-[80px] max-h-[120px] resize-none bg-background px-3 py-2 text-sm leading-6 rounded-lg border border-border outline-none placeholder:text-text-tertiary transition-colors focus:border-primary focus:ring-2 focus:ring-primary-light disabled:opacity-50"
                placeholder="Enter a research topic, question, or problem to investigate..."
                disabled={isRunning}
                aria-describedby="topic-hint"
              />
              <p id="topic-hint" className="mt-1 text-xs text-text-tertiary">
                Be specific. Example: &quot;Impact of quantum computing on RSA encryption&quot; or &quot;Best practices for RAG system evaluation&quot;
              </p>
            </div>

            <div className={`grid gap-4 sm:grid-cols-2 ${mode === 'search' ? 'hidden' : ''}`}>
              <div className="card p-4 rounded-xl border border-card-border bg-card shadow-sm">
                <label className="block text-sm font-medium text-text-primary mb-2">Research Depth</label>
                <select
                  value={depth}
                  onChange={(e) => setDepth(e.target.value as 'quick' | 'standard' | 'deep')}
                  className="w-full bg-background px-3 py-2 text-sm rounded-lg border border-border outline-none focus:border-primary focus:ring-2 focus:ring-primary-light"
                  disabled={isRunning}
                >
                  {DEPTH_OPTIONS.map(opt => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
                <p className="mt-1 text-xs text-text-tertiary">
                  {DEPTH_OPTIONS.find(o => o.value === depth)?.description}
                </p>
              </div>

              <div className="card p-4 rounded-xl border border-card-border bg-card shadow-sm">
                <label className="block text-sm font-medium text-text-primary mb-2">Model (Optional)</label>
                <select
                  value={modelId}
                  onChange={(e) => setModelId(e.target.value)}
                  className="w-full bg-background px-3 py-2 text-sm rounded-lg border border-border outline-none focus:border-primary focus:ring-2 focus:ring-primary-light"
                  disabled={isRunning}
                >
                  <option value="">Auto-select available model</option>
                  {models.map(model => <option key={model.id} value={model.id}>{model.provider.name} · {model.displayName}</option>)}
                </select>
                <p className="mt-1 text-xs text-text-tertiary">{models.length ? 'Only configured, verified models available to your account are listed.' : 'No available AI model. Configure one in Admin, or use Online Search.'}</p>
              </div>
            </div>

            {state.error && (
              <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700" role="alert">
                {state.error}
              </div>
            )}

            <button
              type="submit"
              disabled={isRunning || !topic.trim() || (mode === 'research' && !models.length)}
              className="w-full btn-primary btn-lg gap-2 disabled:opacity-50"
            >
              <MagnifyingGlassIcon className="h-5 w-5" aria-hidden="true" />
              <span>{isRunning ? 'Researching…' : mode === 'search' ? 'Search Online' : 'Start Research'}</span>
            </button>
          </form>
        )}

        {state.phase === 'running' && (
          <div className="space-y-4 animate-fade-in">
            <div className="card p-4 rounded-xl border border-card-border bg-card shadow-sm">
              <div className="flex items-center gap-3 mb-4">
                <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center animate-pulse">
                  <MagnifyingGlassIcon className="h-5 w-5 text-primary" aria-hidden="true" />
                </div>
                <div>
                  <p className="font-medium text-text-primary">Researching: {topic}</p>
                  <p className="text-sm text-text-tertiary">Depth: {DEPTH_OPTIONS.find(o => o.value === depth)?.label}</p>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-text-secondary">{state.message}</span>
                  <span className="text-text-tertiary font-mono">
                    Iteration {state.currentIteration} / {state.totalIterations}
                  </span>
                </div>
                <div className="h-2 bg-background rounded-full overflow-hidden">
                  <div
                    className="h-full bg-primary transition-all duration-300"
                    style={{ width: `${state.totalIterations > 0 ? (state.currentIteration / state.totalIterations) * 100 : 0}%` }}
                    role="progressbar"
                    aria-valuenow={state.currentIteration}
                    aria-valuemax={state.totalIterations}
                    aria-valuemin={0}
                  />
                </div>
              </div>
            </div>

            {state.findings.length > 0 && (
              <div className="space-y-3">
                <h3 className="text-sm font-medium text-text-primary flex items-center gap-2">
                  <SparklesIcon className="h-4 w-4 text-primary" />
                  Live Findings
                </h3>
                {state.findings.map((finding, idx) => (
                  <details key={idx} className="card p-4 rounded-xl border border-card-border bg-card shadow-sm" open>
                    <summary className="flex items-center justify-between cursor-pointer list-none">
                      <span className="font-medium text-text-primary">Iteration {finding.iteration}: {finding.query}</span>
                      <ChevronDownIcon className="h-4 w-4 text-text-tertiary" />
                    </summary>
                    <div className="mt-3 prose prose-sm max-w-none text-text-secondary">
                      {finding.response.split('\n').map((para, i) => (
                        <p key={i} className="whitespace-pre-wrap">{para}</p>
                      ))}
                    </div>
                    {finding.subQuestions.length > 0 && (
                      <div className="mt-3 space-y-1">
                        <p className="text-xs font-medium text-text-tertiary">Sub-questions for next iteration:</p>
                        <ul className="ml-4 list-disc space-y-1 text-xs text-text-secondary">
                          {finding.subQuestions.map((sq, i) => (
                            <li key={i}>{sq}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </details>
                ))}
              </div>
            )}

            <button
              onClick={abortResearch}
              className="w-full btn-ghost btn-sm text-red-600 hover:bg-red-50 border-red-200"
            >
              <XMarkIcon className="h-4 w-4" />
              Cancel Research
            </button>
          </div>
        )}

        {state.phase === 'complete' && (
          <div className="space-y-4 animate-fade-in">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-green-100 text-green-600">
                  <AcademicCapIcon className="h-5 w-5" />
                </div>
                <div>
                  <p className="font-semibold text-text-primary">{mode === 'search' ? 'Search Complete' : 'Research Complete'}</p>
                  <p className="text-sm text-text-tertiary">{mode === 'search' ? `${sources.length} sources` : `${state.findings.length} iterations`} • {topic}</p>
                </div>
              </div>
              <div className={`flex items-center gap-2 ${mode === 'search' ? 'hidden' : ''}`}>
                <button
                  onClick={() => setShowReport(!showReport)}
                  className={`btn-ghost btn-sm h-9 gap-1.5 ${showReport ? 'text-primary' : 'text-text-tertiary'}`}
                >
                  {showReport ? <ChevronUpIcon className="h-4 w-4" /> : <ChevronDownIcon className="h-4 w-4" />}
                  <span>Report</span>
                </button>
                <button
                  onClick={() => setShowFindings(!showFindings)}
                  className={`btn-ghost btn-sm h-9 gap-1.5 ${showFindings ? 'text-primary' : 'text-text-tertiary'}`}
                >
                  {showFindings ? <ChevronUpIcon className="h-4 w-4" /> : <ChevronDownIcon className="h-4 w-4" />}
                  <span>Findings</span>
                </button>
              </div>
            </div>

            {showReport && state.finalReport && (
              <div className="card p-6 rounded-xl border border-card-border bg-card shadow-sm animate-slide-down">
                <div className="flex items-start justify-between gap-4 mb-4">
                  <h3 className="text-lg font-semibold text-text-primary flex-1">Final Research Report</h3>
                  <button
                    onClick={copyReport}
                    className="btn-ghost btn-sm h-9 gap-1.5 text-text-tertiary hover:text-primary shrink-0"
                  >
                    <DocumentTextIcon className="h-4 w-4" />
                    <span className="hidden sm:inline">Copy</span>
                  </button>
                </div>
                <div
                  ref={reportRef}
                  className="prose prose-sm max-w-none text-text-secondary whitespace-pre-wrap"
                >
                  <ChatMarkdown content={state.finalReport} />
                </div>
              </div>
            )}

            {showFindings && state.findings.length > 0 && (
              <div className="space-y-3 animate-slide-down">
                <h3 className="text-sm font-medium text-text-primary flex items-center gap-2">
                  <DocumentTextIcon className="h-4 w-4 text-primary" />
                  Detailed Findings ({state.findings.length} iterations)
                </h3>
                {state.findings.map((finding, idx) => (
                  <details key={idx} className="card p-4 rounded-xl border border-card-border bg-card shadow-sm" open>
                    <summary className="flex items-center justify-between cursor-pointer list-none">
                      <span className="font-medium text-text-primary">Iteration {finding.iteration}: {finding.query}</span>
                      <ChevronDownIcon className="h-4 w-4 text-text-tertiary" />
                    </summary>
                    <div className="mt-3 prose prose-sm max-w-none text-text-secondary whitespace-pre-wrap">
                      {finding.response}
                    </div>
                    {finding.subQuestions.length > 0 && (
                      <div className="mt-3 space-y-1">
                        <p className="text-xs font-medium text-text-tertiary">Suggested follow-ups:</p>
                        <ul className="ml-4 list-disc space-y-1 text-xs text-text-secondary">
                          {finding.subQuestions.map((sq, i) => (
                            <li key={i}>{sq}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </details>
                ))}
              </div>
            )}

            <div className="flex gap-3 pt-4">
              <button
                onClick={startNewResearch}
                className="flex-1 btn-primary gap-2"
              >
                <ArrowPathIcon className="h-4 w-4" />
                New Research
              </button>
              <button
                onClick={copyReport}
                disabled={!state.finalReport}
                className="btn-outline gap-2"
              >
                <DocumentTextIcon className="h-4 w-4" />
                <span className="hidden sm:inline">Copy Report</span>
              </button>
            </div>
          </div>
        )}

        {state.phase === 'idle' && state.findings.length === 0 && !state.error && (
          <div className="flex flex-col items-center justify-center h-64 text-center text-text-tertiary">
            <div className="p-4 rounded-full bg-primary/10 text-primary mb-4">
              <AcademicCapIcon className="h-10 w-10" aria-hidden="true" />
            </div>
            <h3 className="text-lg font-medium text-text-secondary mb-2">{mode === 'search' ? 'Search for a topic' : 'Start a Deep Research Session'}</h3>
            <p className="text-sm max-w-md">
              {mode === 'search' ? 'Search for an event, place, or concept to find related sources and media.' : 'Enter a topic and choose a depth to get a report with evidence and citations.'}
            </p>
            {mode === 'research' && <ul className="mt-6 text-sm space-y-2 text-left max-w-md">
              <li className="flex items-center gap-2"><SparklesIcon className="h-4 w-4 text-primary" /> Iterative refinement with sub-questions</li>
              <li className="flex items-center gap-2"><SparklesIcon className="h-4 w-4 text-primary" /> Configurable depth (Quick/Standard/Deep)</li>
              <li className="flex items-center gap-2"><SparklesIcon className="h-4 w-4 text-primary" /> Structured final report with citations</li>
              <li className="flex items-center gap-2"><SparklesIcon className="h-4 w-4 text-primary" /> Live progress streaming</li>
            </ul>}
          </div>
        )}
      </div>
    </div>
  )
}