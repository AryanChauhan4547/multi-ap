'use client'

import { useEffect, useState } from 'react'
import ChatMarkdown from '@/components/chat-markdown'
import { GoogleImageSearchPanel } from '@/components/GoogleImageSearchPanel'
import { Check, ChevronDown, ChevronRight, Copy, RotateCcw, ShieldCheck, Sparkles } from 'lucide-react'

interface AssistantMessageProps {
  content: string
  modelName?: string
  isComplete: boolean
  onRegenerate?: () => void
  /** When set, renders the embedded Google Image Search panel instead of plain markdown */
  googleImageSearch?: { query: string }
  /** When set, renders a "Load More" button for media search results */
  loadMore?: { query: string; offset: number; hasMore: boolean; loading: boolean }
  onLoadMore?: () => void
}

function splitReasoning(raw: string): { reasoning: string | null; answer: string } {
  const match = raw.match(/^<think>([\s\S]*?)<\/think>\s*([\s\S]*)$/i)
  if (match) {
    return { reasoning: match[1].trim() || null, answer: match[2] }
  }
  const openMatch = raw.match(/^<think>([\s\S]*)$/i)
  if (openMatch) {
    return { reasoning: openMatch[1].trim() || null, answer: '' }
  }
  return { reasoning: null, answer: raw }
}

export function AssistantMessage({ content, modelName, isComplete, onRegenerate, googleImageSearch, loadMore, onLoadMore }: AssistantMessageProps) {
  const [copied, setCopied] = useState(false)
  const [showReasoning, setShowReasoning] = useState(false)
  const [elapsedMs, setElapsedMs] = useState(0)
  const [checking, setChecking] = useState(false)
  const [factCheck, setFactCheck] = useState<{
    verdict: string
    summary: string
    sources: Array<{ title: string; url: string; origin: string; excerpt: string }>
  } | null>(null)

  async function verifyAnswer() {
    if (checking || !answer.trim()) return
    setChecking(true)
    try {
      const res = await fetch('/api/chat/fact-check', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ text: answer.slice(0, 6000) }),
      })
      const data = await res.json()
      if (res.ok) setFactCheck(data)
    } catch {}
    finally { setChecking(false) }
  }

  useEffect(() => {
    if (isComplete) return
    const start = Date.now()
    const timer = setInterval(() => {
      setElapsedMs(Date.now() - start)
    }, 100)
    return () => clearInterval(timer)
  }, [isComplete])

  const { reasoning, answer } = splitReasoning(content)

  const copyToClipboard = () => {
    navigator.clipboard.writeText(answer || content)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <article className="omni-animate-in group mr-auto w-full max-w-full py-2 text-[15px] leading-7 text-[var(--omni-text)]">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[var(--omni-accent-soft)] text-[var(--omni-accent)] ring-1 ring-inset ring-[var(--omni-accent)]/20">
            <Sparkles className="h-3.5 w-3.5" />
          </span>
          <span className="text-xs font-semibold tracking-tight text-[var(--omni-text)]">
            {modelName || 'OmniAI'}
          </span>
          {!isComplete && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--omni-accent-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--omni-accent)]">
              <span className="omni-pulse-dot h-1.5 w-1.5 rounded-full bg-[var(--omni-accent)]" />
              {answer ? 'Generating' : 'Thinking'}
              {elapsedMs > 0 && <span className="tabular-nums opacity-80">· {(elapsedMs / 1000).toFixed(1)}s</span>}
            </span>
          )}
        </div>

        {isComplete && content && (
          <div className="flex items-center gap-1 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100">
            <button
              type="button"
              onClick={copyToClipboard}
              title={copied ? 'Copied' : 'Copy response'}
              aria-label={copied ? 'Copied' : 'Copy response'}
              className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[11px] font-medium text-[var(--omni-text-muted)] transition-colors hover:bg-[var(--omni-surface-2)] hover:text-[var(--omni-text)]"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                  <span className="text-emerald-500">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copy</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => void verifyAnswer()}
              disabled={checking}
              title="Verify claims against retrieved sources"
              className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[11px] font-medium text-[var(--omni-text-muted)] transition-colors hover:bg-[var(--omni-surface-2)] hover:text-[var(--omni-text)] disabled:opacity-50"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>{checking ? 'Checking…' : 'Verify Answer'}</span>
            </button>
            {onRegenerate && (
              <button
                type="button"
                onClick={onRegenerate}
                title="Regenerate response"
                aria-label="Regenerate response"
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--omni-text-muted)] transition-colors hover:bg-[var(--omni-surface-2)] hover:text-[var(--omni-text)]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}
      </div>

      <div className="pl-8 whitespace-pre-wrap [overflow-wrap:anywhere]">
        {googleImageSearch ? (
          <section className="mt-3 mb-4 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)] p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--omni-text-subtle)] mb-2">
              Google Image Search results for &ldquo;{googleImageSearch.query}&rdquo;
            </p>
            <GoogleImageSearchPanel query={googleImageSearch.query} autoSearch className="mt-2" />
          </section>
        ) : null}

        {reasoning && (
          <div className="mb-3 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)]/60">
            <button
              type="button"
              onClick={() => setShowReasoning((v) => !v)}
              className="flex w-full items-center gap-1.5 px-3 py-2 text-left text-xs font-medium text-[var(--omni-text-muted)] hover:text-[var(--omni-text)]"
            >
              {showReasoning ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
              <span>Reasoning summary</span>
            </button>
            {showReasoning && (
              <div className="border-t border-[var(--omni-border)] px-3 py-2.5 text-xs leading-relaxed text-[var(--omni-text-muted)]">
                <ChatMarkdown content={reasoning} />
              </div>
            )}
          </div>
        )}

        {answer ? (
          <ChatMarkdown content={answer} isStreaming={!isComplete} />
        ) : !reasoning ? (
          <span className="inline-flex items-center gap-2 text-sm text-[var(--omni-text-muted)]">
            <span className="omni-pulse-dot h-2 w-2 rounded-full bg-[var(--omni-accent)]" />
            Thinking…
          </span>
        ) : null}

        {factCheck && (
          <div className="mt-3 rounded-xl border border-[var(--omni-border-strong)] bg-[var(--omni-surface-2)]/50 p-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[var(--omni-text)]">{factCheck.verdict}</span>
              <button type="button" onClick={() => setFactCheck(null)} className="text-[11px] text-[var(--omni-text-muted)] hover:text-[var(--omni-text)]">
                Dismiss
              </button>
            </div>
            <p className="mt-1 text-[var(--omni-text-muted)]">{factCheck.summary}</p>
            {factCheck.sources.length > 0 && (
              <ul className="mt-2 space-y-1 border-t border-[var(--omni-border)] pt-2">
                {factCheck.sources.map((s) => (
                  <li key={s.url} className="truncate">
                    <a href={s.url} target="_blank" rel="noreferrer" className="text-[var(--omni-accent)] hover:underline">
                      {s.title}
                    </a>{' '}
                    <span className="text-[var(--omni-text-subtle)]">({s.origin})</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {loadMore && loadMore.hasMore && (
          <div className="mt-4 flex justify-center">
            <button
              type="button"
              onClick={onLoadMore}
              disabled={loadMore.loading}
              className="omni-btn-secondary h-9 px-4 text-xs disabled:opacity-50"
            >
              {loadMore.loading ? (
                <>
                  <span className="omni-pulse-dot h-2 w-2 rounded-full bg-[var(--omni-accent)] mr-2" />
                  Loading more…
                </>
              ) : (
                'Load More Images'
              )}
            </button>
          </div>
        )}
      </div>
    </article>
  )
}
