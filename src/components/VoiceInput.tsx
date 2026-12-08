'use client'

import { useEffect, useRef, useState } from 'react'
import { Mic, Square } from 'lucide-react'

interface BrowserRecognition {
  lang: string
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
  abort(): void
}

type RecognitionWindow = Window & {
  SpeechRecognition?: new () => BrowserRecognition
  webkitSpeechRecognition?: new () => BrowserRecognition
}

export function VoiceInput({ onTranscript, disabled = false }: {
  onTranscript: (text: string) => void
  disabled?: boolean
}) {
  const recognition = useRef<BrowserRecognition | null>(null)
  const [listening, setListening] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => () => {
    const session = recognition.current
    if (session) {
      session.onend = null
      session.onerror = null
      session.onresult = null
      session.abort()
      recognition.current = null
    }
  }, [])

  function toggleDictation() {
    if (recognition.current) {
      recognition.current.stop()
      return
    }
    const browser = window as RecognitionWindow
    const Recognition = browser.SpeechRecognition ?? browser.webkitSpeechRecognition
    if (!Recognition) {
      setError('Voice dictation is unavailable in this browser. Try a browser with speech recognition support.')
      return
    }

    const session = new Recognition()
    session.lang = navigator.language
    session.onresult = ({ results }) => {
      const text = Array.from(results, (result) => result[0].transcript).join(' ').trim()
      if (text && !disabled) onTranscript(text)
    }
    session.onerror = ({ error: reason }) => {
      if (reason === 'aborted') return
      setError(reason === 'not-allowed'
        ? 'Allow microphone access in your browser to use dictation.'
        : 'Dictation could not hear or recognize speech. Check your microphone and try again.')
    }
    session.onend = () => {
      recognition.current = null
      setListening(false)
    }

    setError('')
    try {
      session.start()
      recognition.current = session
      setListening(true)
    } catch {
      setError('Could not start dictation. Check microphone access and try again.')
    }
  }

  return (
    <div className="relative shrink-0">
      <span
        data-motion-id="MOTION-000275"
        aria-hidden="true"
        className={`pointer-events-none absolute -inset-1 rounded-xl border transition-opacity duration-200 ${
          listening
            ? 'omni-heartbeat border-rose-500/55 opacity-100'
            : 'border-transparent opacity-0'
        }`}
      />
      <button
        data-motion-id="MOTION-000276"
        type="button"
        onClick={toggleDictation}
        disabled={disabled && !listening}
        className={`relative inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border transition-[transform,colors,background-color,border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 active:scale-[0.94] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ds-accent)] focus-visible:ring-offset-1 disabled:pointer-events-none disabled:opacity-45 ${
          listening
            ? 'border-rose-500/40 bg-rose-500/10 text-rose-500 hover:bg-rose-500/15'
            : 'border-transparent bg-transparent text-[var(--ds-text-3)] hover:border-[var(--ds-line)] hover:bg-[var(--ds-panel-2)] hover:text-[var(--ds-text)]'
        }`}
        aria-label={listening ? 'Stop dictation' : 'Start voice dictation'}
        aria-pressed={listening}
        title="Dictate with your browser. Your browser may process audio online."
      >
        {listening ? (
          <Square className="h-3.5 w-3.5 animate-pulse fill-current" aria-hidden="true" />
        ) : (
          <Mic className="h-4 w-4" aria-hidden="true" />
        )}
      </button>
      {listening && <span className="sr-only" role="status">Listening</span>}
      {error && (
        <p
          role="alert"
          className="absolute bottom-full right-0 z-30 mb-2 w-60 rounded-xl border border-rose-500/30 bg-[var(--ds-panel)] p-3 text-xs leading-5 text-rose-500 shadow-[var(--ds-shadow-lg)]"
        >
          {error}
        </p>
      )}
    </div>
  )
}
