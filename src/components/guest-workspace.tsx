'use client'

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { ArrowUp, RefreshCw, Sparkles, Square, UserCheck, AlertCircle, Cpu } from 'lucide-react'
import ChatMarkdown from '@/components/chat-markdown'
import { OmniLogoMark } from '@/components/omni-logo'
import { useMotion } from '@/providers/MotionProvider'

type Turn = {
  id: string
  modelId: string
  prompt: string
  responseText: string | null
  success: boolean | null
  errorCode: string | null
  completedAt: string | null
  inputTokens: number | null
  outputTokens: number | null
  tokenCountsEstimated: boolean
}

type History = {
  messages: Turn[]
  expiresAt: string
  remainingRequests: number
  remainingDailyRequests: number
  maxInputTokens: number
  maxOutputTokens: number
}

type Model = {
  id: string
  name: string
  provider: string
}

const STARTER_PROMPTS = [
  'Explain quantum computing in simple terms',
  'Write a clean Python function to parse CSV files',
  'Give me 3 focused ways to improve TypeScript API safety',
]

export default function GuestWorkspace({ signedIn, guestEnabled = true }: { signedIn: boolean; guestEnabled?: boolean }) {
  const { effectiveQuality } = useMotion()
  const isStatic = effectiveQuality === 'static'

  const [models, setModels] = useState<Model[]>([])
  const [modelId, setModelId] = useState('')
  const [history, setHistory] = useState<History | null>(null)
  const [prompt, setPrompt] = useState('')
  const [notice, setNotice] = useState('')
  const [retryAfterSec, setRetryAfterSec] = useState(0)
  const [rateLimited, setRateLimited] = useState(false)

  useEffect(() => {
    if (retryAfterSec <= 0) return
    const timer = window.setInterval(() => {
      setRetryAfterSec((s) => (s <= 1 ? 0 : s - 1))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [retryAfterSec])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [importing, setImporting] = useState(false)
  const [pending, setPending] = useState<{ prompt: string; response: string } | null>(null)
  const [reload, setReload] = useState(0)
  const [submitSweepKey, setSubmitSweepKey] = useState(0)

  const abortRef = useRef<AbortController | null>(null)
  const inFlight = useRef(false)
  const sessionStart = useRef<Promise<{ ok: boolean; status?: number; retryAfter?: number; error?: string }> | null>(null)
  const bottomRef = useRef<HTMLDivElement>(null)

  const remaining = Math.min(history?.remainingRequests ?? 0, history?.remainingDailyRequests ?? 0)
  const estimatedInputTokens = prompt.trim() ? Math.max(1, Math.ceil(prompt.trim().length / 4)) : 0
  const inputBytesBound = new TextEncoder().encode(prompt).byteLength + 8
  const maxInputTokens = history?.maxInputTokens ?? 2000
  const overInputLimit = Boolean(history && inputBytesBound > maxInputTokens)

  const readHistory = useCallback(async () => {
    const response = await fetch('/api/guest/history', { cache: 'no-store', signal: AbortSignal.timeout(12000) })
    const body = await response.json()
    if (!response.ok) throw new Error(body.error || 'Temporary history could not be loaded.')
    setHistory(body as History)
  }, [])

  useEffect(() => {
    let cancelled = false
    if (!guestEnabled) {
      void Promise.resolve().then(() => {
        if (!cancelled) {
          setNotice('Guest access is unavailable. You can still sign in to your account.')
          setLoading(false)
        }
      })
      return () => {
        cancelled = true
      }
    }
    async function load() {
      try {
        sessionStart.current ??= fetch('/api/guest/session', {
          method: 'POST',
          signal: AbortSignal.timeout(12000),
        }).then(async (response) => {
          const retryHeader = Number(response.headers.get('Retry-After'))
          const body = await response.json().catch(() => ({}))
          return {
            ok: response.ok,
            status: response.status,
            retryAfter: Number.isFinite(retryHeader) && retryHeader > 0 ? Math.min(300, Math.ceil(retryHeader)) : 60,
            error: body.error,
          }
        })

        const session = await sessionStart.current
        if (!session.ok) {
          if (session.status === 429) {
            if (!cancelled) {
              setRateLimited(true)
              setRetryAfterSec(session.retryAfter ?? 60)
            }
            throw new Error(
              session.error ||
                'Guest trial rate limit reached for this network. Wait for the cooldown or sign in for full access.',
            )
          }
          throw new Error(session.error || 'Guest access is unavailable. You can still sign in to your account.')
        }
        if (!cancelled) {
          setRateLimited(false)
          setRetryAfterSec(0)
        }

        const [modelsRes, historyRes] = await Promise.all([
          fetch('/api/guest/models', { cache: 'no-store', signal: AbortSignal.timeout(12000) }),
          fetch('/api/guest/history', { cache: 'no-store', signal: AbortSignal.timeout(12000) }),
        ])

        const [modelsBody, historyBody] = await Promise.all([modelsRes.json(), historyRes.json()])
        if (!modelsRes.ok) throw new Error(modelsBody.error || 'Guest models could not be loaded.')
        if (!historyRes.ok) throw new Error(historyBody.error || 'Temporary history could not be loaded.')

        if (!cancelled) {
          const list: Model[] = modelsBody.models ?? []
          setModels(list)
          setModelId((current) => (list.some((m) => m.id === current) ? current : list[0]?.id ?? ''))
          setHistory(historyBody as History)
          if (!list.length) {
            setNotice('No operational models are currently enabled for guest chat.')
          }
        }
      } catch (error) {
        if (!cancelled) {
          setNotice(error instanceof Error ? error.message : 'Guest access is unavailable.')
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [guestEnabled, reload])

  useEffect(() => () => abortRef.current?.abort(), [])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [history?.messages.length, pending?.response])

  async function sendMessage(textToSend?: string) {
    const text = (textToSend ?? prompt).trim()
    if (inFlight.current || busy || !text || !modelId || !history || remaining < 1) return
    if (new TextEncoder().encode(text).byteLength + 8 > history.maxInputTokens) {
      setNotice('This message exceeds the guest input limit. Please shorten it.')
      return
    }

    const abort = new AbortController()
    abortRef.current = abort
    inFlight.current = true
    setBusy(true)
    setSubmitSweepKey((k) => k + 1)
    setNotice('')
    setPending({ prompt: text, response: '' })
    if (!textToSend) setPrompt('')
    let received = false

    try {
      let response = await fetch('/api/guest/chat', {
        method: 'POST',
        signal: abort.signal,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ modelId, requestId: crypto.randomUUID(), prompt: text }),
      })

      // Auto-recover if guest session cookie expired or was missing on HTTP localhost
      if (response.status === 401) {
        const renew = await fetch('/api/guest/session', { method: 'POST', signal: abort.signal })
        if (renew.ok) {
          response = await fetch('/api/guest/chat', {
            method: 'POST',
            signal: abort.signal,
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ modelId, requestId: crypto.randomUUID(), prompt: text }),
          })
        }
      }

      if (!response.ok) {
        const body = await response.json().catch(() => ({}))
        if (response.status === 429) {
          const retryHeader = Number(response.headers.get('Retry-After'))
          setRateLimited(true)
          setRetryAfterSec(Number.isFinite(retryHeader) && retryHeader > 0 ? Math.min(300, Math.ceil(retryHeader)) : 60)
          throw new Error(
            body.error || 'Guest rate limit reached. Wait for cooldown or sign in for full access.',
          )
        }
        throw new Error(body.error || 'Guest request failed.')
      }
      if (!response.body) throw new Error('No response stream is available.')

      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      let complete = false

      try {
        while (true) {
          const chunk = await reader.read()
          buffer += decoder.decode(chunk.value, { stream: !chunk.done })
          if (buffer.length > 100000) throw new Error('Response exceeded the guest display limit.')
          const lines = buffer.split('\n')
          buffer = lines.pop() ?? ''
          for (const line of lines) {
            if (!line.startsWith('data: ')) continue
            const frame = JSON.parse(line.slice(6))
            if (frame.type === 'delta' && typeof frame.text === 'string') {
              received = true
              setPending((current) =>
                current ? { ...current, response: current.response + frame.text } : current,
              )
            }
            if (frame.type === 'done') complete = true
            if (frame.type === 'error') {
              throw new Error('The response was interrupted. This attempt counts toward your guest quota.')
            }
          }
          if (chunk.done) break
        }
        if (!complete) throw new Error('The response stream ended before completion.')
      } finally {
        await reader.cancel().catch(() => {})
      }
    } catch (error) {
      setNotice(
        abort.signal.aborted
          ? 'Generation stopped.'
          : error instanceof Error
            ? error.message
            : 'Guest request failed.',
      )
      if (!received && !textToSend) setPrompt(text)
    } finally {
      abortRef.current = null
      try {
        await readHistory()
        setPending(null)
      } catch {
        setNotice((cur) => `${cur} Could not refresh guest history.`.trim())
      }
      inFlight.current = false
      setBusy(false)
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    void sendMessage()
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      void sendMessage()
    }
  }

  function handleRefreshSession() {
    sessionStart.current = null
    setLoading(true)
    setNotice('')
    setHistory(null)
    setModels([])
    setModelId('')
    setReload((v) => v + 1)
  }

  async function importHistory() {
    setImporting(true)
    setNotice('')
    try {
      const response = await fetch('/api/guest/convert', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{}',
      })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error || 'Guest history could not be imported.')
      const id = body.conversationIds?.at(-1)
      window.location.assign(id ? `/workspace/chat?id=${encodeURIComponent(id)}` : '/workspace/chat')
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Guest history could not be imported.')
      setImporting(false)
    }
  }

  const hasMessages = Boolean(history?.messages.length || pending)
  const selectedModel = models.find((m) => m.id === modelId)

  return (
    <div className="flex min-h-screen flex-col bg-[var(--omni-canvas)] text-[var(--omni-text)]">
      {/* Sticky Minimal Header */}
      <header className="sticky top-0 z-20 border-b border-[var(--omni-border)] bg-[var(--omni-canvas)]/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <Link href="/" className="flex items-center gap-2 text-sm font-semibold tracking-tight text-[var(--omni-text)]">
              <OmniLogoMark size="sm" />
              <span>OmniAI</span>
            </Link>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--omni-border)] bg-[var(--omni-surface)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--omni-text-muted)]">
              <span className={`h-1.5 w-1.5 rounded-full ${loading ? 'bg-amber-400 animate-pulse' : history ? 'bg-emerald-500' : 'bg-rose-500'}`} />
              Guest Mode
            </span>
          </div>

          <div className="flex items-center gap-2">
            {history && (
              <span
                data-motion-id="MOTION-000171"
                className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-[var(--omni-border)] bg-[var(--omni-surface)] px-2.5 py-1 text-xs text-[var(--omni-text-muted)] tabular-nums transition-colors duration-200"
                title={`Session expires ${new Date(history.expiresAt).toLocaleString()}`}
              >
                <span
                  aria-hidden="true"
                  className={`h-1.5 w-1.5 rounded-full ${
                    remaining <= 2
                      ? `bg-amber-400 ${!isStatic ? 'omni-heartbeat' : ''}`
                      : 'bg-emerald-500'
                  }`}
                />
                <span
                  key={remaining}
                  className={`inline-block font-mono font-semibold text-[var(--omni-text)] ${
                    !isStatic ? 'omni-tab-enter' : ''
                  }`}
                >
                  {remaining}
                </span>
                <span>{remaining === 1 ? 'request' : 'requests'} left</span>
              </span>
            )}
            <button
              type="button"
              onClick={handleRefreshSession}
              disabled={busy || importing || loading}
              title="Refresh guest session and model availability"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--omni-border)] bg-[var(--omni-surface)] px-2.5 text-xs font-medium text-[var(--omni-text-muted)] transition-colors hover:text-[var(--omni-text)] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            {signedIn ? (
              <Link href="/workspace/chat" className="omni-btn-primary h-8 px-3 text-xs">
                Workspace
              </Link>
            ) : (
              <div className="flex items-center gap-1.5">
                <Link
                  href="/auth/signin?callbackUrl=/guest"
                  className="inline-flex h-8 items-center rounded-lg border border-[var(--omni-border)] bg-[var(--omni-surface)] px-3 text-xs font-medium text-[var(--omni-text)] transition-colors hover:bg-[var(--omni-surface-2)]"
                >
                  Sign in
                </Link>
                <Link
                  href="/auth/register"
                  className="hidden sm:inline-flex h-8 items-center rounded-lg bg-[var(--omni-accent)] px-3 text-xs font-medium text-white transition-opacity hover:opacity-90"
                >
                  Create Account
                </Link>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Conversation Area */}
      <main className="flex-1 px-4 py-6 sm:px-6">
        <div className="mx-auto max-w-3xl space-y-6">
          {notice && (
            <div
              role="status"
              className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/15 px-4 py-3 text-xs leading-relaxed text-amber-950 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200"
            >
              <div className="flex min-w-0 flex-1 items-start gap-2.5">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                <div className="space-y-1">
                  <p>{notice}</p>
                  {rateLimited && (
                    <p className="text-[11px] text-amber-900/90 dark:text-amber-200/90">
                      Need immediate access?{' '}
                      <Link href="/auth/signin" className="font-semibold underline hover:opacity-80">
                        Sign in
                      </Link>{' '}
                      or{' '}
                      <Link href="/auth/register" className="font-semibold underline hover:opacity-80">
                        Create a free account
                      </Link>
                      .
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                disabled={retryAfterSec > 0}
                onClick={handleRefreshSession}
                className="shrink-0 font-semibold text-amber-900 underline hover:text-amber-700 disabled:cursor-not-allowed disabled:no-underline disabled:opacity-60 dark:text-amber-300 dark:hover:text-amber-100"
              >
                {retryAfterSec > 0 ? `Retry in ${retryAfterSec}s` : 'Retry'}
              </button>
            </div>
          )}

          {signedIn && history && history.messages.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--omni-border-strong)] bg-[var(--omni-surface)] px-4 py-3">
              <div className="flex items-center gap-2.5 text-xs text-[var(--omni-text-muted)]">
                <UserCheck className="h-4 w-4 text-[var(--omni-accent)]" />
                <span>You are signed in. Save this guest conversation to your permanent workspace history.</span>
              </div>
              <button
                type="button"
                onClick={() => void importHistory()}
                disabled={busy || importing || loading}
                className="rounded-lg bg-[var(--omni-accent)] px-3 py-1.5 text-xs font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {importing ? 'Importing…' : 'Import to Account'}
              </button>
            </div>
          )}

          {!hasMessages ? (
            <div className="flex flex-col items-center justify-center py-12 text-center sm:py-20">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--omni-border-strong)] bg-[var(--omni-surface)] shadow-sm">
                <Sparkles className="h-5 w-5 text-[var(--omni-accent)]" />
              </div>
              <h1 className="mt-5 text-2xl font-semibold tracking-tight text-[var(--omni-text)] sm:text-3xl">
                Try OmniAI without signing in
              </h1>
              <p className="mt-2 max-w-md text-sm leading-relaxed text-[var(--omni-text-muted)]">
                {loading
                  ? 'Opening your temporary guest session…'
                  : selectedModel
                    ? `Connected to ${selectedModel.name}. Your session is temporary and private to this browser.`
                    : 'Ask questions, test local inference, and sign in anytime to keep your history.'}
              </p>

              {!loading && models.length > 0 && (
                <div data-motion-id="MOTION-000170" className="mt-8 grid w-full max-w-xl gap-2.5 sm:grid-cols-3">
                  {STARTER_PROMPTS.map((starter, idx) => (
                    <button
                      key={starter}
                      type="button"
                      onClick={() => void sendMessage(starter)}
                      disabled={busy || remaining < 1}
                      style={!isStatic ? { animationDelay: `${idx * 55}ms` } : undefined}
                      className={`rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface)] p-3.5 text-left text-xs leading-relaxed text-[var(--omni-text-muted)] transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:border-[var(--omni-border-strong)] hover:text-[var(--omni-text)] hover:shadow-md active:scale-[0.98] disabled:opacity-50 disabled:hover:translate-y-0 motion-reduce:transform-none ${
                        !isStatic ? 'omni-card-stagger' : ''
                      }`}
                    >
                      {starter}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div aria-label="Guest conversation" className="space-y-6 pb-4">
              {history?.messages.map((turn) => (
                <div key={turn.id} className="space-y-4">
                  <div className="ml-auto max-w-[85%] rounded-2xl bg-[var(--omni-surface-2)] px-4 py-3 text-[15px] leading-relaxed text-[var(--omni-text)]">
                    <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{turn.prompt}</p>
                  </div>

                  {turn.responseText ? (
                    <article className="space-y-2 py-1">
                      <div className="flex items-center gap-2">
                        <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[var(--omni-accent-soft)] text-[var(--omni-accent)]">
                          <Sparkles className="h-3.5 w-3.5" />
                        </span>
                        <span className="text-xs font-semibold text-[var(--omni-text)]">
                          {selectedModel?.name ?? 'OmniAI Guest'}
                        </span>
                      </div>
                      <div className="pl-8 text-[15px] leading-7 text-[var(--omni-text)]">
                        <ChatMarkdown content={turn.responseText} />
                      </div>
                    </article>
                  ) : turn.completedAt && turn.success !== true ? (
                    <p className="pl-8 text-xs text-amber-400">
                      Response did not complete. Guest allowance retained.
                    </p>
                  ) : (
                    <p className="pl-8 text-xs text-[var(--omni-text-muted)]">Processing…</p>
                  )}
                </div>
              ))}

              {pending && (
                <div className="space-y-4" aria-live="polite">
                  <div className="ml-auto max-w-[85%] rounded-2xl bg-[var(--omni-surface-2)] px-4 py-3 text-[15px] leading-relaxed text-[var(--omni-text)]">
                    <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{pending.prompt}</p>
                  </div>
                  <article className="space-y-2 py-1">
                    <div className="flex items-center gap-2">
                      <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[var(--omni-accent-soft)] text-[var(--omni-accent)]">
                        <Sparkles className="h-3.5 w-3.5" />
                      </span>
                      <span className="text-xs font-semibold text-[var(--omni-text)]">
                        {selectedModel?.name ?? 'OmniAI Guest'}
                      </span>
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--omni-accent-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--omni-accent)]">
                        <span className="omni-pulse-dot h-1.5 w-1.5 rounded-full bg-[var(--omni-accent)]" />
                        {pending.response ? 'Generating' : 'Connecting'}
                      </span>
                    </div>
                    <div className="pl-8 text-[15px] leading-7 text-[var(--omni-text)]">
                      {pending.response ? (
                        <ChatMarkdown content={pending.response} />
                      ) : (
                        <span className="text-sm text-[var(--omni-text-muted)]">Waiting for model response…</span>
                      )}
                    </div>
                  </article>
                </div>
              )}
              <div ref={bottomRef} />
            </div>
          )}
        </div>
      </main>

      {/* Bottom Composer */}
      <footer className="sticky bottom-0 border-t border-[var(--omni-border)] bg-[var(--omni-canvas)]/95 px-4 py-3 backdrop-blur-md sm:px-6 sm:py-4">
        <div className="mx-auto max-w-3xl space-y-2">
          <form
            data-motion-id="MOTION-000172"
            onSubmit={handleSubmit}
            className={`relative flex flex-col gap-2 overflow-hidden rounded-2xl border border-[var(--omni-border-strong)] bg-[var(--omni-surface)] p-3 shadow-[var(--omni-shadow-md)] transition-[border-color,box-shadow] duration-200 focus-within:border-[var(--omni-accent)]/60 ${
              !isStatic ? 'omni-focus-sweep' : ''
            }`}
          >
            {submitSweepKey > 0 && !isStatic && (
              <span
                key={submitSweepKey}
                aria-hidden="true"
                className="omni-spectral-sweep pointer-events-none absolute inset-x-0 top-0 h-[2px]"
              />
            )}
            <textarea
              rows={2}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={busy || loading}
              maxLength={8000}
              aria-label="Guest message"
              placeholder={
                loading
                  ? 'Connecting guest session…'
                  : !models.length
                    ? 'No guest model available'
                    : 'Ask anything… (Enter to send, Shift+Enter for new line)'
              }
              className="min-h-12 max-h-44 w-full resize-none bg-transparent px-1 py-0.5 text-[15px] leading-6 text-[var(--omni-text)] outline-none placeholder:text-[var(--omni-text-subtle)]"
            />

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--omni-border)] pt-2">
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--omni-border)] bg-[var(--omni-surface-2)] px-2.5 py-1 text-xs text-[var(--omni-text)]">
                  <Cpu className="h-3.5 w-3.5 text-[var(--omni-text-muted)]" />
                  <select
                    aria-label="Guest model"
                    value={modelId}
                    onChange={(e) => setModelId(e.target.value)}
                    disabled={busy || loading || !models.length}
                    className="bg-transparent text-xs font-medium text-[var(--omni-text)] outline-none"
                  >
                    {!models.length && <option value="">No guest model available</option>}
                    {models.map((m) => (
                      <option key={m.id} value={m.id} className="bg-[var(--omni-surface)]">
                        {m.name}
                      </option>
                    ))}
                  </select>
                </label>

                <span
                  className={`text-[11px] tabular-nums ${
                    overInputLimit ? 'text-rose-400 font-medium' : 'text-[var(--omni-text-muted)]'
                  }`}
                >
                  {estimatedInputTokens > 0
                    ? `~${estimatedInputTokens.toLocaleString()} / ${maxInputTokens.toLocaleString()} tokens`
                    : `Max ${maxInputTokens.toLocaleString()} input tokens`}
                </span>
              </div>

              <div className="flex items-center gap-2">
                {busy ? (
                  <button
                    type="button"
                    onClick={() => abortRef.current?.abort()}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--omni-border-strong)] bg-[var(--omni-surface-2)] px-3 text-xs font-medium text-[var(--omni-text)] hover:bg-[var(--omni-surface)]"
                  >
                    <Square className="h-3 w-3 fill-current" />
                    Stop
                  </button>
                ) : (
                  <button
                    type="submit"
                    aria-label="Send message"
                    disabled={loading || importing || !modelId || !prompt.trim() || remaining < 1 || !history || overInputLimit}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--omni-accent)] px-3.5 text-xs font-medium text-white transition-all duration-150 hover:opacity-90 active:scale-[0.96] disabled:opacity-40 motion-reduce:transform-none"
                  >
                    <span>Send</span>
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          </form>

          <p className="text-center text-[11px] text-[var(--omni-text-subtle)]">
            Guest sessions are temporary. <Link href="/auth/register" className="underline hover:text-[var(--omni-text-muted)]">Create an account</Link> to save conversations and unlock full workspace tools.
          </p>
        </div>
      </footer>
    </div>
  )
}
