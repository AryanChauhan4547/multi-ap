'use client'

import { useState, type FormEvent } from 'react'

interface DetectedLanguage {
  language: 'hindi' | 'hinglish' | 'english' | 'mixed';
  confidence: number;
  script: 'devanagari' | 'latin' | 'mixed';
}

interface EnhanceResponse {
  enhanced: string;
  detectedLanguage?: DetectedLanguage;
  error?: string;
}

export function PromptStudio() {
  const [prompt, setPrompt] = useState('')
  const [result, setResult] = useState('')
  const [status, setStatus] = useState('')
  const [pending, setPending] = useState(false)
  const [mode, setMode] = useState<'english' | 'enhance'>('english')
  const [detectedLang, setDetectedLang] = useState<DetectedLanguage | null>(null)

  async function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending || !prompt.trim()) return
    setPending(true)
    setStatus('')
    setResult('')
    try {
      const response = await fetch('/api/chat/enhance', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ prompt, mode }),
      })
      const data: EnhanceResponse = await response.json()
      if (!response.ok) throw new Error(data.error || 'Prompt generation failed.')
      setResult(data.enhanced)
      if (data.detectedLanguage) {
        setDetectedLang(data.detectedLanguage)
      }
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Prompt generation failed.')
    } finally {
      setPending(false)
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(result)
      setStatus('Prompt copied.')
    } catch {
      setStatus('Clipboard unavailable. Select and copy the prompt manually.')
    }
  }

  const getLanguageLabel = (lang: DetectedLanguage['language']) => {
    switch (lang) {
      case 'hindi': return '🇮🇳 Hindi (Devanagari)'
      case 'hinglish': return '🇮🇳 Hinglish (Romanized)'
      case 'english': return '🇺🇸 English'
      case 'mixed': return '🌐 Mixed'
      default: return lang
    }
  }

  return (
    <section id="panel-prompt-gen" role="tabpanel" aria-labelledby="tab-prompt-gen"
      className="mx-auto w-full max-w-3xl space-y-5 px-4 py-6">
      <h2 className="text-2xl font-semibold">Prompt Generator</h2>

      {/* Mode Selector */}
      <div className="flex gap-2">
        <button
          onClick={() => setMode('english')}
          className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
            mode === 'english'
              ? 'bg-primary text-primary-foreground'
              : 'bg-secondary text-secondary-foreground hover:bg-secondary/80'
          }`}
        >
          Hindi/Hinglish → English
        </button>
        <button
          onClick={() => setMode('enhance')}
          className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
            mode === 'enhance'
              ? 'bg-primary text-primary-foreground'
              : 'bg-secondary text-secondary-foreground hover:bg-secondary/80'
          }`}
        >
          Enhance (Preserve Language)
        </button>
      </div>

      <form onSubmit={generate} className="space-y-3">
        <label htmlFor="prompt-idea" className="block text-sm font-medium">
          Your idea in Hindi, Hinglish, or English
        </label>
        <textarea id="prompt-idea" rows={5} maxLength={4000} value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
          placeholder={mode === 'english'
            ? 'e.g., "mujhe ek react component chahiye jo dark mode toggle kare" या "मुझे एक Python script चाहिए"'
            : 'e.g., "write a function to sort array" or "code likho jo API se data fetch kare"'}
          className="w-full rounded-xl border border-border bg-background p-3" />
        <button type="submit" disabled={pending || !prompt.trim()}
          className="rounded-lg bg-primary px-4 py-2 text-primary-foreground disabled:opacity-50">
          {pending ? 'Generating…' : mode === 'english' ? 'Generate English Prompt' : 'Enhance Prompt'}
        </button>
      </form>

      {/* Detected Language Display */}
      {detectedLang && (
        <div className="text-xs text-muted-foreground flex items-center gap-2">
          <span className="px-2 py-1 rounded-full bg-muted">
            Detected: {getLanguageLabel(detectedLang.language)}
            ({(detectedLang.confidence * 100).toFixed(0)}% confidence)
          </span>
          <span>Script: {detectedLang.script}</span>
        </div>
      )}

      {result && (
        <div className="space-y-3 rounded-xl border border-border p-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-medium">
              {mode === 'english' ? 'English Prompt' : 'Enhanced Prompt'}
            </h3>
            <button type="button" onClick={copy} className="text-sm underline">Copy prompt</button>
          </div>
          <p className="whitespace-pre-wrap break-words">{result}</p>
        </div>
      )}
      {status && <p role="status" className="text-sm">{status}</p>}
    </section>
  )
}
