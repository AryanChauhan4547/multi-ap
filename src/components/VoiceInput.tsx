'use client'

import { useEffect, useRef, useState } from 'react'
import { MicrophoneIcon, StopCircleIcon } from '@heroicons/react/24/outline'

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
      <button
        type="button"
        onClick={toggleDictation}
        disabled={disabled && !listening}
        className={`flex size-9 items-center justify-center rounded-full hover:bg-primary/10 disabled:opacity-40 ${listening ? 'text-red-600' : 'text-text-secondary'}`}
        aria-label={listening ? 'Stop dictation' : 'Start voice dictation'}
        aria-pressed={listening}
        title="Dictate with your browser. Your browser may process audio online."
      >
        {listening ? <StopCircleIcon className="size-5" aria-hidden="true" /> : <MicrophoneIcon className="size-5" aria-hidden="true" />}
      </button>
      {listening && <span className="sr-only" role="status">Listening</span>}
      {error && <p role="alert" className="absolute bottom-full right-0 z-30 mb-2 w-48 rounded-lg border border-border bg-background p-2 text-xs shadow-lg">{error}</p>}
    </div>
  )
}
