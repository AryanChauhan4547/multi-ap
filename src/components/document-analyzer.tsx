'use client'

import { useState, useRef, useEffect, FormEvent, KeyboardEvent } from 'react'
import { DocumentTextIcon, XMarkIcon, SparklesIcon, ChevronDownIcon, ChevronUpIcon, ClipboardDocumentIcon as CopyIcon, CheckIcon } from '@heroicons/react/24/outline'
import { Dialog } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

interface DocumentAnalyzerProps {
  documentText: string
  documentName: string
  onClose: () => void
  modelId?: string
}

interface QAPair {
  id: string
  question: string
  answer: string
  isLoading: boolean
}

export function DocumentAnalyzer({ documentText, documentName, onClose, modelId }: DocumentAnalyzerProps) {
  const [question, setQuestion] = useState('')
  const [qaHistory, setQaHistory] = useState<QAPair[]>([])
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showFullText, setShowFullText] = useState(false)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)

  const MAX_HISTORY = 10

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!question.trim() || isAnalyzing) return

    const newQAPair: QAPair = {
      id: crypto.randomUUID(),
      question: question.trim(),
      answer: '',
      isLoading: true,
    }

    setQaHistory(prev => [...prev.slice(-(MAX_HISTORY - 1)), newQAPair])
    setIsAnalyzing(true)
    setError(null)
    const currentQuestion = question.trim()
    setQuestion('')

    try {
      const response = await fetch('/api/chat/analyze', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          documentText,
          question: currentQuestion,
          modelId: modelId || undefined,
        }),
      })

      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Analysis failed.')

      setQaHistory(prev => prev.map(pair =>
        pair.id === newQAPair.id ? { ...pair, answer: result.answer || 'No answer generated.', isLoading: false } : pair
      ))
    } catch (err) {
      setQaHistory(prev => prev.map(pair =>
        pair.id === newQAPair.id ? { ...pair, answer: `Error: ${err instanceof Error ? err.message : 'Analysis failed.'}`, isLoading: false } : pair
      ))
      setError(err instanceof Error ? err.message : 'Analysis failed.')
    } finally {
      setIsAnalyzing(false)
    }
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      if (e.currentTarget.form) {
        const event = new Event('submit', { cancelable: true, bubbles: true })
        e.currentTarget.form.dispatchEvent(event)
      }
    }
  }

  const copyAnswer = async (answer: string) => {
    await navigator.clipboard.writeText(answer)
  }

  useEffect(() => {
    textareaRef.current?.focus()
  }, [])

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [qaHistory])

  const previewLength = 3000
  const showPreview = documentText.length > previewLength

  return (
    <Dialog
      isOpen={true}
      onClose={onClose}
      title="Document Analyzer"
      description={`Analyzing: ${documentName} · ${documentText.length.toLocaleString()} characters`}
      className="max-w-3xl max-h-[90vh]"
    >
      <div className="flex flex-col h-full">
        {/* Document Preview / Context */}
        <details className="group mb-4" open={!showPreview}>
          <summary className="flex items-center justify-between cursor-pointer list-none p-3 rounded-xl bg-background-hover border border-border">
            <div className="flex items-center gap-2">
              <DocumentTextIcon className="h-4 w-4 text-primary" aria-hidden="true" />
              <span className="font-medium text-text-primary">Document Context</span>
              <span className="text-xs text-text-tertiary bg-background px-1.5 py-0.5 rounded">
                {documentText.length.toLocaleString()} chars
              </span>
            </div>
            <ChevronDownIcon className={`h-4 w-4 text-text-tertiary transition-transform ${showPreview ? 'rotate-180' : ''}`} />
          </summary>
          <div className="mt-2 max-h-48 overflow-auto p-3 rounded-xl bg-background border border-border font-mono text-xs leading-relaxed text-text-secondary whitespace-pre-wrap">
            {showPreview ? documentText.slice(0, previewLength) + '\n\n… (click to expand)' : documentText}
          </div>
          {showPreview && (
            <div className="mt-2 text-center">
              <button
                type="button"
                onClick={() => setShowFullText(true)}
                className="text-sm text-primary hover:underline"
              >
                Show full document ({documentText.length.toLocaleString()} characters)
              </button>
            </div>
          )}
        </details>

        {/* Q&A History */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto space-y-4 mb-4" role="log" aria-live="polite" aria-label="Analysis history">
          {qaHistory.length === 0 && (
            <div className="flex flex-col items-center justify-center py-12 text-text-tertiary">
              <div className="p-3 rounded-full bg-primary/10 text-primary mb-3">
                <SparklesIcon className="h-6 w-6" aria-hidden="true" />
              </div>
              <p className="text-sm font-medium text-text-secondary">Ask questions about this document</p>
              <p className="text-xs mt-1 max-w-xs text-center">Type a question below. Answers are based only on the document content.</p>
            </div>
          )}
          {qaHistory.map((qa) => (
            <div key={qa.id} className="space-y-3 animate-fade-in">
              {/* Question */}
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2">
                  <div className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-medium">Q</div>
                  <span className="text-sm font-medium text-text-primary">{qa.question}</span>
                </div>
              </div>

              {/* Answer */}
              <div className="ml-8 flex flex-col gap-2">
                <div className="prose prose-sm max-w-none text-text-secondary whitespace-pre-wrap">
                  {qa.isLoading ? (
                    <div className="flex items-center gap-2 text-text-tertiary">
                      <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" aria-hidden="true" />
                      <span>Analyzing…</span>
                    </div>
                  ) : (
                    qa.answer.split('\n').map((para, i) => <p key={i}>{para}</p>)
                  )}
                </div>

                {!qa.isLoading && qa.answer && (
                  <div className="flex items-center gap-2">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 rounded-lg text-text-tertiary hover:text-primary hover:bg-primary/10"
                      onClick={() => copyAnswer(qa.answer)}
                      aria-label="Copy answer"
                    >
                      <CopyIcon className="h-4 w-4" />
                    </Button>
                    <span className="text-xs text-text-tertiary">Answer generated from document</span>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Error Banner */}
        {error && (
          <div className="mb-4 rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700 flex items-center justify-between" role="alert">
            <span>{error}</span>
            <button onClick={() => setError(null)} className="text-red-500 hover:text-red-700">&times;</button>
          </div>
        )}

        {/* Input Form */}
        <form onSubmit={handleSubmit} className="border-t border-border pt-4">
          <div className="relative">
            <textarea
              ref={textareaRef}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={handleKeyDown}
              rows={3}
              className="w-full min-h-[80px] max-h-[160px] resize-none bg-background px-3 py-2 text-sm leading-6 rounded-lg border border-border outline-none placeholder:text-text-tertiary transition-colors focus:border-primary focus:ring-2 focus:ring-primary-light disabled:opacity-50"
              placeholder="Ask a question about the document…"
              disabled={isAnalyzing}
              aria-label="Question input"
            />
            {question.length > 1800 && (
              <div className="absolute bottom-2 right-2 text-[10px] text-text-tertiary pointer-events-none">
                {question.length} / 2000
              </div>
            )}
          </div>

          <div className="mt-3 flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs text-text-tertiary">
              <DocumentTextIcon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Answers use only the document text above</span>
            </div>
            <Button
              type="submit"
              disabled={isAnalyzing || !question.trim()}
              className="btn-primary gap-2"
            >
              <SparklesIcon className={`h-4 w-4 ${isAnalyzing ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>{isAnalyzing ? 'Analyzing…' : 'Analyze'}</span>
            </Button>
          </div>
        </form>
      </div>
    </Dialog>
  )
}