'use client'

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import ChatMarkdown from '@/components/chat-markdown'

type Turn = { id: string; modelId: string; prompt: string; responseText: string | null; success: boolean | null; errorCode: string | null; completedAt: string | null; inputTokens: number | null; outputTokens: number | null; tokenCountsEstimated: boolean }
type History = { messages: Turn[]; expiresAt: string; remainingRequests: number; remainingDailyRequests: number; maxInputTokens: number; maxOutputTokens: number }
type Model = { id: string; name: string; provider: string }
export default function GuestWorkspace({ signedIn }: { signedIn: boolean }) {
  const [models, setModels] = useState<Model[]>([]), [modelId, setModelId] = useState('')
  const [history, setHistory] = useState<History | null>(null), [prompt, setPrompt] = useState('')
  const [notice, setNotice] = useState(''), [loading, setLoading] = useState(true), [busy, setBusy] = useState(false), [importing, setImporting] = useState(false)
  const [pending, setPending] = useState<{ prompt: string; response: string } | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const inFlight = useRef(false), sessionStart = useRef<Promise<{ ok: boolean; error?: string }> | null>(null)
  const [reload, setReload] = useState(0)
  const remaining = Math.min(history?.remainingRequests ?? 0, history?.remainingDailyRequests ?? 0)
  const inputBound = new TextEncoder().encode(prompt).byteLength + 8
  const readHistory = useCallback(async () => {
    const response = await fetch('/api/guest/history', { cache: 'no-store', signal: AbortSignal.timeout(12000) }), body = await response.json()
    if (!response.ok) throw new Error(body.error || 'Temporary history could not be loaded.')
    setHistory(body as History)
  }, [])
  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        // Reuse issuance during React's development effect replay; a retry is
        // explicit and does not create a second session merely by rendering.
        sessionStart.current ??= fetch('/api/guest/session', { method: 'POST', signal: AbortSignal.timeout(12000) }).then(async (response) => ({ ok: response.ok, error: (await response.json()).error }))
        const session = await sessionStart.current
        if (!session.ok) throw new Error(session.error || 'Guest access is unavailable. You can still sign in to your account.')
        const response = await fetch('/api/guest/models', { cache: 'no-store', signal: AbortSignal.timeout(12000) }), body = await response.json()
        if (!response.ok) throw new Error(body.error || 'Guest models could not be loaded.')
        const historyResponse = await fetch('/api/guest/history', { cache: 'no-store', signal: AbortSignal.timeout(12000) }), saved = await historyResponse.json()
        if (!historyResponse.ok) throw new Error(saved.error || 'Temporary history could not be loaded.')
        if (!cancelled) { setModels(body.models); setModelId((current) => body.models.some((model: Model) => model.id === current) ? current : body.models[0]?.id ?? ''); setHistory(saved); if (!body.models.length) setNotice('No operational models are currently enabled for guests.') }
      } catch (error) { if (!cancelled) setNotice(error instanceof Error ? error.message : 'Guest access is unavailable.') }
      finally { if (!cancelled) setLoading(false) }
    }
    void load()
    return () => { cancelled = true }
  }, [reload])
  useEffect(() => () => abortRef.current?.abort(), [])
  async function send(event: FormEvent) {
    event.preventDefault()
    if (inFlight.current || busy || !prompt.trim() || !modelId || !history || remaining < 1) return
    if (inputBound > history.maxInputTokens) { setNotice('This message exceeds the guest input allowance. Shorten it before sending.'); return }
    const text = prompt, abort = new AbortController(); abortRef.current = abort
    inFlight.current = true
    setBusy(true); setNotice(''); setPending({ prompt: text, response: '' })
    let received = false
    try {
      const response = await fetch('/api/guest/chat', { method: 'POST', signal: abort.signal, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ modelId, requestId: crypto.randomUUID(), prompt: text }) })
      if (!response.ok) { const body = await response.json(); throw new Error(body.error || 'Guest request failed.') }
      if (!response.body) throw new Error('No response stream is available.')
      setPrompt('')
      const reader = response.body.getReader(), decoder = new TextDecoder()
      let buffer = '', complete = false
      try {
        while (true) {
          const chunk = await reader.read()
          buffer += decoder.decode(chunk.value, { stream: !chunk.done })
          if (buffer.length > 100000) throw new Error('The guest response exceeded the display limit.')
          const lines = buffer.split('\n'); buffer = lines.pop() ?? ''
          for (const line of lines) {
            if (!line.startsWith('data: ')) continue
            const frame = JSON.parse(line.slice(6))
            if (frame.type === 'delta' && typeof frame.text === 'string') { received = true; setPending((current) => current ? { ...current, response: current.response + frame.text } : current) }
            if (frame.type === 'done') complete = true
            if (frame.type === 'error') throw new Error('The response did not finish. Any saved partial reply is marked incomplete; this attempt still uses guest allowance.')
          }
          if (chunk.done) break
        }
        if (!complete) throw new Error('The response connection ended before completion.')
      } finally { await reader.cancel().catch(() => {}) }
    } catch (error) {
      setNotice(abort.signal.aborted ? 'Generation stopped. The attempt still uses guest allowance.' : error instanceof Error ? error.message : 'Guest request failed.')
      if (!received) setPrompt(text)
    } finally {
      abortRef.current = null
      try { await readHistory(); setPending(null) } catch { setHistory(null); setNotice((current) => `${current} Temporary history could not be refreshed. Retry loading before another request.`.trim()) }
      inFlight.current = false
      setBusy(false)
    }
  }
  async function importHistory() {
    setImporting(true); setNotice('')
    try {
      const response = await fetch('/api/guest/convert', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }), body = await response.json()
      if (!response.ok) throw new Error(body.error || 'Guest history could not be imported.')
      const id = body.conversationIds.at(-1)
      window.location.assign(id ? `/workspace/chat?id=${encodeURIComponent(id)}` : '/workspace/chat')
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Guest history could not be imported.'); setImporting(false) }
  }
  return <main className="min-h-screen bg-[var(--background)] px-4 py-8 text-[var(--foreground)] sm:px-8">
    <div className="mx-auto max-w-3xl space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3"><Link className="text-[var(--primary)]" href="/">← OmniAI Studio</Link><Link className="btn-outline" href={signedIn ? '/workspace' : '/auth/signin?callbackUrl=/guest'}>{signedIn ? 'Open workspace' : 'Log in'}</Link></header>
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--sidebar)] p-5">
        <h1 className="text-2xl font-semibold">Try without login</h1>
        <p className="mt-2 text-sm text-[var(--text-secondary)]">Ask an enabled AI model without creating an account. Each guest message is an independent request. Temporary history is tied to this browser and network and expires with your session. Avoid sharing sensitive information.</p>
        {loading ? <p role="status" className="mt-4">Opening guest session…</p> : history && <p className="mt-4 text-sm">{remaining} requests remaining · Session expires {new Date(history.expiresAt).toLocaleString()} · Output allowance {history.maxOutputTokens.toLocaleString()} tokens per request</p>}
        <div className="mt-4 flex flex-wrap gap-3"><button className="btn-outline" disabled={busy || importing || loading} onClick={() => { sessionStart.current = null; setLoading(true); setNotice(''); setHistory(null); setModels([]); setModelId(''); setReload((value) => value + 1) }}>Refresh session</button>{signedIn ? <button className="btn-primary" disabled={busy || importing || loading} onClick={() => void importHistory()}>{importing ? 'Importing…' : 'Import guest history into my account'}</button> : <Link className="btn-outline" href="/auth/register">Create an account to keep history</Link>}</div>
      </section>
      {notice && <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">{notice}</p>}
      <section aria-label="Temporary guest history" className="space-y-4">{history?.messages.map((turn) => <article className="rounded-2xl border border-[var(--border)] bg-[var(--sidebar)] p-5" key={turn.id}><p className="mb-2 text-xs font-semibold uppercase text-[var(--text-secondary)]">You</p><p className="whitespace-pre-wrap break-words">{turn.prompt}</p>{turn.responseText && <div className="mt-5 border-t border-[var(--border)] pt-4"><p className="mb-2 text-xs font-semibold uppercase text-[var(--text-secondary)]">AI response</p><ChatMarkdown content={turn.responseText} /></div>}{turn.completedAt && turn.success !== true && <p className="mt-3 text-sm text-amber-700">Incomplete attempt · guest allowance retained</p>}{!turn.completedAt && <p className="mt-3 text-sm text-[var(--text-secondary)]">This request has not finished.</p>}</article>)}{pending && <article aria-live="polite" className="rounded-2xl border border-[var(--border)] bg-[var(--sidebar)] p-5"><p className="whitespace-pre-wrap break-words">{pending.prompt}</p><div className="mt-4">{pending.response ? <ChatMarkdown content={pending.response} /> : <p>Waiting for the model…</p>}</div></article>}</section>
      <form className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--sidebar)] p-5" onSubmit={send}>
        <label className="block text-sm">Guest model<select className="input mt-1 w-full" value={modelId} onChange={(event) => setModelId(event.target.value)} disabled={busy || loading || !models.length}>{!models.length && <option value="">No guest model available</option>}{models.map((model) => <option key={model.id} value={model.id}>{model.provider} · {model.name}</option>)}</select></label>
        <label className="block text-sm">Message<textarea className="input mt-1 min-h-32 w-full" maxLength={8000} value={prompt} onChange={(event) => setPrompt(event.target.value)} disabled={busy || loading} placeholder="Ask a question…" /></label>
        <div className="flex flex-wrap items-center justify-between gap-3"><span className="text-xs text-[var(--text-secondary)]">Conservative input bound: {inputBound.toLocaleString()} / {history?.maxInputTokens.toLocaleString() ?? '—'} tokens</span>{busy ? <button className="btn-outline" type="button" onClick={() => abortRef.current?.abort()}>Stop generation</button> : <button className="btn-primary" disabled={loading || importing || !modelId || !prompt.trim() || remaining < 1 || !history || inputBound > history.maxInputTokens}>Send</button>}</div>
      </form>
      <p className="text-xs text-[var(--text-secondary)]">AI answers can be incorrect. Sign in on this same address and browser before the session expires to import eligible history. Provider availability and anonymous quotas still apply.</p>
    </div>
  </main>
}
