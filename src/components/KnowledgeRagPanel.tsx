'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { BookOpen, CheckCircle2, Globe, Highlighter, RefreshCw, Search, ShieldCheck, Sparkles, Trash2 } from 'lucide-react'
import { InlineAutoEnhance } from '@/components/prompt-intelligence/InlineAutoEnhance'

interface StudyDeck {
  flashcards: Array<{ id: string; front: string; back: string; sourceTitle: string; mastered: boolean }>
  quizzes: Array<{ id: string; difficulty: string; question: string; options: string[]; answerIndex: number; explanation: string; sourceTitle: string }>
  annotations: Array<{ id: string; docTitle: string; highlight: string; note: string; createdAt: string }>
}

interface RagCitation {
  index: number
  documentId: string
  title: string
  chunkIndex: number
  score: number
  sourceUrl: string | null
}

interface RagPassage {
  documentId: string
  title: string
  chunkIndex: number
  text: string
  combinedScore: number
  sourceUrl?: string | null
}

export function KnowledgeRagPanel({
  baseId,
  documents = [],
  onImported,
}: {
  baseId: string
  documents?: Array<{ id: string; title: string }>
  onImported: () => void
}) {
  const [crawlUrl, setCrawlUrl] = useState('')
  const [authorized, setAuthorized] = useState(false)
  const [crawling, setCrawling] = useState(false)
  const [crawlNotice, setCrawlNotice] = useState('')
  const [crawlError, setCrawlError] = useState('')

  const [query, setQuery] = useState('')
  const [explainLevel, setExplainLevel] = useState<'beginner' | 'intermediate' | 'advanced'>('intermediate')
  const [querying, setQuerying] = useState(false)
  const [answer, setAnswer] = useState('')
  const [citations, setCitations] = useState<RagCitation[]>([])
  const [passages, setPassages] = useState<RagPassage[]>([])
  const [queryError, setQueryError] = useState('')

  const [deck, setDeck] = useState<StudyDeck>({ flashcards: [], quizzes: [], annotations: [] })
  const [flippedId, setFlippedId] = useState<string | null>(null)
  const [quizChoice, setQuizChoice] = useState<Record<string, number>>({})
  const [annoDoc, setAnnoDoc] = useState<string | null>(null)
  const [annoHighlight, setAnnoHighlight] = useState('')
  const [annoNote, setAnnoNote] = useState('')
  const [studyBusy, setStudyBusy] = useState(false)
  const [studyError, setStudyError] = useState('')
  const [studyNotice, setStudyNotice] = useState('')

  const effectiveAnnoDoc = annoDoc ?? documents[0]?.title ?? ''

  useEffect(() => {
    let active = true
    fetch(`/api/knowledge/${baseId}/study`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && d?.deck) setDeck(d.deck)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [baseId])

  async function studyAction(payload: Record<string, unknown>, successMessage?: string): Promise<boolean> {
    setStudyBusy(true)
    setStudyError('')
    setStudyNotice('')
    try {
      const r = await fetch(`/api/knowledge/${baseId}/study`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const d = (await r.json()) as { deck?: StudyDeck; error?: string; generatedBy?: string }
      if (!r.ok) throw new Error(d.error || 'Study action failed.')
      if (d.deck) setDeck(d.deck)
      if (successMessage) setStudyNotice(successMessage)
      return true
    } catch (err) {
      setStudyError(err instanceof Error ? err.message : 'Study mode error.')
      return false
    } finally {
      setStudyBusy(false)
    }
  }

  async function handleCrawl(e?: FormEvent) {
    e?.preventDefault()
    const trimmed = crawlUrl.trim()
    if (!trimmed) {
      setCrawlError('Enter a public HTTPS URL to import.')
      return
    }
    if (!authorized) {
      setCrawlError('Confirm authorization before importing.')
      return
    }
    setCrawling(true)
    setCrawlError('')
    setCrawlNotice('')
    try {
      const res = await fetch(`/api/knowledge/${baseId}/crawl`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ url: trimmed, authorized: true }),
      })
      const data = (await res.json()) as {
        error?: string
        title?: string
        url?: string
        canonicalUrl?: string
        document?: { id: string; title: string; fileName: string; fileSize: number }
      }
      if (!res.ok) {
        setCrawlError(data.error ?? 'Website import failed.')
      } else {
        const importedLabel = data.document?.title ?? data.title ?? data.canonicalUrl ?? data.url ?? trimmed
        setCrawlNotice(`Imported "${importedLabel}" into knowledge base.`)
        setCrawlUrl('')
        onImported()
      }
    } catch {
      setCrawlError('Network error importing webpage.')
    } finally {
      setCrawling(false)
    }
  }

  async function handleQuery(e?: FormEvent) {
    e?.preventDefault()
    if (query.trim().length < 2) {
      setQueryError('Enter at least 2 characters to search.')
      return
    }
    if (documents.length === 0) {
      setQueryError('This collection has 0 documents. Upload a file or import a webpage first.')
      return
    }
    setQuerying(true)
    setQueryError('')
    try {
      const res = await fetch(`/api/knowledge/${baseId}/query`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ query: query.trim(), topK: 5, synthesize: true, level: explainLevel }),
      })
      const data = (await res.json()) as {
        answer?: string
        citations?: RagCitation[]
        passages?: RagPassage[]
        error?: string
      }
      if (!res.ok) {
        setQueryError(data.error ?? 'Knowledge RAG search failed.')
      } else {
        setAnswer(data.answer ?? '')
        setCitations(data.citations ?? [])
        setPassages(data.passages ?? [])
      }
    } catch {
      setQueryError('Network error running RAG query.')
    } finally {
      setQuerying(false)
    }
  }

  async function handleGenerateStudy() {
    if (documents.length === 0) {
      setStudyError('This collection has 0 documents. Upload a file or import a webpage first.')
      return
    }
    const ok = await studyAction(
      { action: 'generate', topic: query.trim() || 'overview', difficulty: explainLevel },
      'Generated grounded flashcards and adaptive quiz.',
    )
    if (ok) {
      setFlippedId(null)
      setQuizChoice({})
    }
  }

  async function handleSaveNote() {
    if (!effectiveAnnoDoc.trim() || !annoHighlight.trim() || !annoNote.trim()) {
      setStudyError('Fill in document title, highlighted excerpt, and note.')
      return
    }
    const ok = await studyAction(
      { action: 'annotate', docTitle: effectiveAnnoDoc.trim(), highlight: annoHighlight.trim(), note: annoNote.trim() },
      'Saved annotation to collection.',
    )
    if (ok) {
      setAnnoHighlight('')
      setAnnoNote('')
    }
  }

  return (
    <section className="omni-card mt-5 space-y-5 p-5" aria-label="Website Importer and Hybrid RAG Query">
      <form onSubmit={(e) => void handleCrawl(e)} className="space-y-3">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-[var(--omni-text)]">
          <Globe className="h-4 w-4 text-[var(--omni-accent)]" aria-hidden="true" />
          SSRF-Guarded Website Knowledge Importer
        </h3>
        <div className="flex flex-wrap gap-2">
          <input
            type="url"
            value={crawlUrl}
            onChange={(e) => setCrawlUrl(e.target.value)}
            placeholder="https://docs.example.com/guide"
            className="omni-input h-9 min-w-[220px] flex-1 px-3 text-xs"
          />
          <button
            type="submit"
            disabled={crawling || !crawlUrl.trim() || !authorized}
            className="omni-btn-secondary inline-flex h-9 items-center gap-1.5 px-3.5 text-xs"
          >
            {crawling ? <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />}
            {crawling ? 'Importing…' : 'Import Page'}
          </button>
        </div>
        <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[var(--omni-text-muted)]">
          <input
            type="checkbox"
            checked={authorized}
            onChange={(e) => setAuthorized(e.target.checked)}
            className="rounded border border-[var(--omni-border-strong)] accent-[var(--omni-accent)]"
          />
          I confirm I am authorized to index this public HTTPS page into my knowledge base.
        </label>
        {crawlNotice && <p className="text-xs font-medium text-[var(--omni-success)]">{crawlNotice}</p>}
        {crawlError && <p className="text-xs font-medium text-[var(--omni-danger)]">{crawlError}</p>}
      </form>

      <form onSubmit={(e) => void handleQuery(e)} data-motion-id="MOTION-000286" className="space-y-3 border-t border-[var(--omni-border)] pt-4">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-[var(--omni-text)]">
          <Search className="h-4 w-4 text-[var(--omni-accent)]" aria-hidden="true" />
          Hybrid BM25 + TF-IDF Vector RAG Search
        </h3>
        <div className="flex flex-wrap gap-2">
          <input
            data-motion-id="MOTION-000285"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ask a grounded question across indexed documents…"
            className="omni-input omni-focus-sweep h-9 px-3 text-xs flex-1 min-w-[220px]"
          />
          <select
            aria-label="Explanation depth level"
            value={explainLevel}
            onChange={(e) => setExplainLevel(e.target.value as typeof explainLevel)}
            className="omni-input h-9 px-2 text-xs"
          >
            <option value="beginner">Explain: Beginner</option>
            <option value="intermediate">Explain: Intermediate</option>
            <option value="advanced">Explain: Advanced</option>
          </select>
          <button
            type="submit"
            disabled={querying || query.trim().length < 2}
            className="omni-btn-primary h-9 px-4 text-xs inline-flex items-center gap-1.5"
          >
            {querying ? <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />}
            {querying ? 'Retrieving…' : 'Ask with Citations'}
          </button>
        </div>

        <InlineAutoEnhance
          value={query}
          onApply={setQuery}
          workspace="knowledge"
          disabled={querying}
          compact
        />

        {documents.length === 0 && (
          <p className="text-[11px] text-[var(--omni-text-muted)]">
            Add at least one document or import a public HTTPS page to enable RAG search and AI Study Mode.
          </p>
        )}

        {queryError && <p className="text-xs font-medium text-[var(--omni-danger)]">{queryError}</p>}

        {answer && (
          <div className="space-y-3 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)]/40 p-3.5">
            <div className="whitespace-pre-wrap text-xs leading-relaxed text-[var(--omni-text)]">{answer}</div>
            {citations.length > 0 && (
              <div className="space-y-1.5 border-t border-[var(--omni-border)] pt-2">
                <div className="text-[11px] font-semibold text-[var(--omni-text-muted)]">Citations</div>
                <div className="flex flex-wrap gap-1.5">
                  {citations.map((c, idx) => (
                    <span
                      key={`${c.documentId}-${c.chunkIndex}`}
                      style={{ animationDelay: `${Math.min(idx, 10) * 35}ms` }}
                      className="omni-badge omni-card-stagger font-mono text-[11px] text-[var(--omni-text)]"
                    >
                      [{c.index}] {c.title} · chunk {c.chunkIndex + 1} · score {c.score}
                    </span>
                  ))}
                </div>
              </div>
            )}
            {passages.length > 0 && (
              <details className="text-xs text-[var(--omni-text-muted)]">
                <summary className="cursor-pointer font-medium">View {passages.length} retrieved passages</summary>
                <div className="mt-2 space-y-2">
                  {passages.map((p, idx) => (
                    <div
                      key={`${p.documentId}-${p.chunkIndex}`}
                      style={{ animationDelay: `${Math.min(idx, 10) * 40}ms` }}
                      className="omni-card-stagger rounded-lg border border-[var(--omni-border)] bg-[var(--omni-surface)] p-2.5 text-[11px] transition-[transform,border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:border-[var(--omni-border-strong)] hover:shadow-xs"
                    >
                      <div className="font-semibold text-[var(--omni-text)]">[{idx + 1}] {p.title} (score {p.combinedScore})</div>
                      <p className="mt-1">{p.text}</p>
                    </div>
                  ))}
                </div>
              </details>
            )}
          </div>
        )}
      </form>

      {/* AI Study Mode, Flashcards, Adaptive Quiz & Document Annotations */}
      <div className="space-y-4 border-t border-[var(--omni-border)] pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-[var(--omni-text)]">
            <BookOpen className="h-4 w-4 text-[var(--omni-success)]" aria-hidden="true" />
            AI Study Mode, Flashcards, Adaptive Quiz &amp; Annotations
          </h3>
          <button
            type="button"
            disabled={studyBusy}
            onClick={() => void handleGenerateStudy()}
            className="omni-btn-secondary h-8 px-3 text-xs"
          >
            {studyBusy ? 'Generating…' : 'Generate Study Deck & Quiz'}
          </button>
        </div>

        {studyNotice && <p className="text-xs font-medium text-[var(--omni-success)]">{studyNotice}</p>}
        {studyError && <p className="text-xs font-medium text-[var(--omni-danger)]">{studyError}</p>}

        {deck.flashcards.length > 0 && (
          <div className="grid gap-2 text-xs sm:grid-cols-2">
            {deck.flashcards.map((card) => (
              <div key={card.id} className="space-y-1.5 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)]/30 p-3">
                <button type="button" onClick={() => setFlippedId(flippedId === card.id ? null : card.id)} className="w-full text-left">
                  <div className="font-medium text-[var(--omni-text)]">
                    {flippedId === card.id ? card.back : card.front}
                  </div>
                  <div className="mt-1 text-[10px] text-[var(--omni-text-subtle)]">
                    {flippedId === card.id ? 'Answer · click to flip' : 'Prompt · click to reveal'} · {card.sourceTitle}
                  </div>
                </button>
                <button
                  type="button"
                  disabled={studyBusy}
                  onClick={() => void studyAction({ action: 'toggle_mastered', cardId: card.id })}
                  className={`inline-flex items-center gap-1 text-[11px] ${card.mastered ? 'text-[var(--omni-success)]' : 'text-[var(--omni-text-muted)]'}`}
                >
                  <CheckCircle2 className="h-3 w-3" />
                  {card.mastered ? 'Mastered' : 'Mark Mastered'}
                </button>
              </div>
            ))}
          </div>
        )}

        {deck.quizzes.length > 0 && (
          <div className="space-y-2 text-xs">
            <div className="font-semibold text-[var(--omni-text)]">Adaptive Grounded Quiz</div>
            {deck.quizzes.map((q) => {
              const chosen = quizChoice[q.id]
              return (
                <div key={q.id} className="space-y-2 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)]/30 p-3">
                  <p className="font-medium text-[var(--omni-text)]">{q.question}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {q.options.map((opt, idx) => (
                      <button
                        key={`${q.id}-${idx}-${opt}`}
                        type="button"
                        onClick={() => setQuizChoice((c) => ({ ...c, [q.id]: idx }))}
                        className={`rounded-lg border px-2.5 py-1 text-[11px] ${chosen === idx ? 'border-[var(--omni-accent)] bg-[var(--omni-accent-soft)] text-[var(--omni-text)]' : 'border-[var(--omni-border)] text-[var(--omni-text-muted)]'}`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                  {chosen !== undefined && (
                    <p className={chosen === q.answerIndex ? 'text-[11px] text-[var(--omni-success)]' : 'text-[11px] text-[var(--omni-warning)]'}>
                      {chosen === q.answerIndex ? 'Correct! ' : 'Review source: '}
                      {q.explanation}
                    </p>
                  )}
                </div>
              )
            })}
          </div>
        )}

        <div className="space-y-2 text-xs">
          <div className="flex items-center gap-1.5 font-semibold text-[var(--omni-text)]">
            <Highlighter className="h-3.5 w-3.5 text-[var(--omni-warning)]" />
            Document Annotations ({deck.annotations.length})
          </div>
          <datalist id={`kb-anno-docs-${baseId}`}>
            {documents.map((doc) => (
              <option key={doc.id} value={doc.title} />
            ))}
          </datalist>
          <div className="grid gap-2 sm:grid-cols-3">
            <input
              list={`kb-anno-docs-${baseId}`}
              value={effectiveAnnoDoc}
              onChange={(e) => setAnnoDoc(e.target.value)}
              placeholder="Document title…"
              className="omni-input h-8 px-2.5 text-xs"
            />
            <input
              value={annoHighlight}
              onChange={(e) => setAnnoHighlight(e.target.value)}
              placeholder="Highlighted excerpt…"
              className="omni-input h-8 px-2.5 text-xs"
            />
            <div className="flex gap-1.5">
              <input
                value={annoNote}
                onChange={(e) => setAnnoNote(e.target.value)}
                placeholder="Note…"
                className="omni-input h-8 flex-1 px-2.5 text-xs"
              />
              <button
                type="button"
                disabled={studyBusy || !effectiveAnnoDoc.trim() || !annoHighlight.trim() || !annoNote.trim()}
                onClick={() => void handleSaveNote()}
                className="omni-btn-secondary h-8 px-2.5 text-xs"
              >
                Save Note
              </button>
            </div>
          </div>
          {deck.annotations.length > 0 && (
            <div className="max-h-56 space-y-1.5 overflow-y-auto omni-scrollbar-subtle">
              {deck.annotations.map((a) => (
                <div key={a.id} className="flex items-center justify-between gap-2 rounded-lg border border-[var(--omni-border)] bg-[var(--omni-surface-2)]/30 px-2.5 py-1.5 text-[11px]">
                  <div className="min-w-0 text-[var(--omni-text-muted)]">
                    <span className="font-semibold text-[var(--omni-text)]">[{a.docTitle}]</span> &ldquo;{a.highlight}&rdquo; — {a.note}
                  </div>
                  <button
                    type="button"
                    disabled={studyBusy}
                    onClick={() => void studyAction({ action: 'delete_annotation', annotationId: a.id }, 'Annotation deleted.')}
                    aria-label="Delete annotation"
                    className="text-[var(--omni-danger)] hover:opacity-80"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
