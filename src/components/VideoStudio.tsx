'use client'

import { LocalMotionResolution } from '@/components/local-motion-resolution'
import { type LocalMotionSize } from '@/lib/local-motion-options'
import { consumeMediaStream } from '@/lib/media-stream'
import { useState, useRef, useEffect, FormEvent } from 'react'
import { SparklesIcon, FilmIcon, ArrowDownTrayIcon, DocumentDuplicateIcon, LinkIcon, XMarkIcon, ChevronLeftIcon, ChevronRightIcon, CpuChipIcon, ArrowPathIcon } from '@heroicons/react/24/outline'

interface GeneratedVideo {
  url: string
  revisedPrompt?: string
  metadata?: {
    duration: number
    fps: number
    format: string
    size?: string
  }
}

interface VideoStudioState {
  phase: 'idle' | 'generating' | 'complete' | 'error'
  message: string
  progress: number
  videos: GeneratedVideo[]
  error: string | null
}

const SIZE_OPTIONS = [
  { value: '1024x1024', label: 'Square (1024×1024)', aspect: '1:1' },
  { value: '1792x1024', label: 'Landscape (1792×1024)', aspect: '16:9' },
  { value: '1024x1792', label: 'Portrait (1024×1792)', aspect: '9:16' },
  { value: '512x512', label: 'Small Square (512×512)', aspect: '1:1' },
  { value: '256x256', label: 'Thumbnail (256×256)', aspect: '1:1' },
]

const VIDEO_DURATION_OPTIONS = [
  { value: 3, label: '3 seconds' },
  { value: 5, label: '5 seconds' },
  { value: 10, label: '10 seconds' },
  { value: 15, label: '15 seconds' },
  { value: 30, label: '30 seconds' },
  { value: 60, label: '60 seconds' },
]

const VIDEO_FPS_OPTIONS = [
  { value: 24, label: '24 fps (Cinematic)' },
  { value: 30, label: '30 fps (Smooth)' },
  { value: 12, label: '12 fps (Stylized)' },
]

const VIDEO_FORMAT_OPTIONS = [
  { value: 'mp4', label: 'MP4' },
  { value: 'webm', label: 'WebM' },
  { value: 'mov', label: 'MOV' },
]

interface Model {
  id: string
  displayName: string
  providerModelId: string
  capabilities: unknown
  provider: { key: string; name: string; costCurrency: string }
}

export function VideoStudio({ models = [] }: { models?: Model[] }) {
  const [prompt, setPrompt] = useState('')
  const [modelId, setModelId] = useState('')
  const localWan = (models.find(model => model.id === modelId) ?? (models.length === 1 ? models[0] : undefined))?.provider.key === 'local-wan'
  const [size, setSize] = useState<'256x256' | '512x512' | '1024x1024' | '1792x1024' | '1024x1792'>('1024x1024')
  const [duration, setDuration] = useState(5)
  const [fps, setFps] = useState(24)
  const [format, setFormat] = useState<'mp4' | 'webm' | 'mov'>('mp4')
  const [n, setN] = useState(1)
  const [localSize, setLocalSize] = useState<LocalMotionSize>('3840x2160')
  const [seed, setSeed] = useState<number | ''>('')

  const [state, setState] = useState<VideoStudioState>({
    phase: 'idle',
    message: '',
    progress: 0,
    videos: [],
    error: null,
  })
  const [history, setHistory] = useState<Array<{
    prompt: string;
    videos: GeneratedVideo[];
    timestamp: number
  }>>([])
  const [showHistory, setShowHistory] = useState(false)
  const [currentVideoIndex, setCurrentVideoIndex] = useState(0)
  const abortControllerRef = useRef<AbortController | null>(null)

  useEffect(() => () => abortControllerRef.current?.abort(), [])

  // Load history from localStorage
  useEffect(() => {
    try {
      const stored = localStorage.getItem('omniai-video-history')
      if (stored) setHistory(JSON.parse(stored))
    } catch {}
  }, [])

  // Save history to localStorage
  useEffect(() => {
    try {
      localStorage.setItem('omniai-video-history', JSON.stringify(history.slice(0, 50)))
    } catch {}
  }, [history])

  const abortGeneration = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort()
      abortControllerRef.current = null
    }
    setState(prev => ({ ...prev, phase: 'idle', message: 'Generation cancelled.' }))
  }

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!prompt.trim() || models.length === 0) return
    setCurrentVideoIndex(0)

    if (abortControllerRef.current) {
      abortControllerRef.current.abort()
    }

    const controller = new AbortController()
    abortControllerRef.current = controller

    setState({
      phase: 'generating',
      message: 'Starting video generation...',
      progress: 0,
      videos: [],
      error: null,
    })

    try {
      const response = await fetch('/api/video/generate', {
        method: 'POST',
        signal: controller.signal,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          prompt: prompt.trim(),
          modelId: modelId || undefined,
          size,
          duration,
          fps,
          format,
          n,
          ...(localWan && { localSize }),
          seed: seed !== '' ? Number(seed) : undefined,
        }),
      })

      if (!response.ok) {
        const err = await response.json().catch(() => ({ error: 'Generation failed' }))
        throw new Error(err.error || 'Generation request failed')
      }

      await consumeMediaStream(response, handleStreamEvent)

    } catch (error) {
      if (controller.signal.aborted) return
      setState(prev => ({ ...prev, phase: 'error', error: error instanceof Error ? error.message : 'Video generation failed' }))
    } finally {
      if (abortControllerRef.current === controller) abortControllerRef.current = null
    }
  }

  const handleStreamEvent = (data: any) => {
    setState(prev => {
      switch (data.type) {
        case 'phase':
          return { ...prev, message: data.message, progress: data.progress ?? prev.progress }
        case 'complete':
          return {
            ...prev,
            phase: 'complete',
            progress: 1,
            message: 'Video generation complete!',
            videos: data.videos,
          }
        case 'error':
          return { ...prev, phase: 'error', error: data.message }
        default:
          return prev
      }
    })

    if (data.type === 'complete') {
      // Add to history
      setHistory(prev => [{
        prompt,
        videos: data.videos,
        timestamp: Date.now(),
      }, ...prev])
    }
  }

  const clearResults = () => {
    setState({
      phase: 'idle',
      message: '',
      progress: 0,
      videos: [],
      error: null,
    })
    setPrompt('')
    setCurrentVideoIndex(0)
  }

  const downloadVideo = async (url: string, index: number) => {
    try {
      const local = url.startsWith('data:video/mp4;')
      const link = document.createElement('a')
      link.href = local ? url : URL.createObjectURL(await (await fetch(url)).blob())
      link.download = `omniai-video-${Date.now()}-${index}.mp4`
      link.click()
      if (!local) URL.revokeObjectURL(link.href)
    } catch {
      // Fallback: open in new tab
      window.open(url, '_blank')
    }
  }

  const copyVideoUrl = async (url: string) => {
    await navigator.clipboard.writeText(url)
  }

  const enhancePrompt = async () => {
    if (!prompt.trim()) return
    try {
      const response = await fetch('/api/chat/enhance', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ prompt, modelId }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Enhancement failed')
      setPrompt(result.enhanced)
    } catch {
      // Quietly fail
    }
  }

  const isGenerating = state.phase === 'generating'
  const currentVideo = state.videos[currentVideoIndex]

  return (
    <div className="flex h-full flex-col bg-background">
      {/* Header */}
      <header className="flex-shrink-0 border-b border-border bg-background/80 backdrop-blur-sm sticky top-0 z-10">
        <div className="mx-auto max-w-6xl px-4 py-3">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-xl bg-primary/10 text-primary">
                <FilmIcon className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-lg font-semibold text-text-primary">Video Studio</h1>
                <p className="text-xs text-text-tertiary">AI video generation with multiple models</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowHistory(!showHistory)}
                className={`btn-ghost btn-sm h-9 gap-1.5 ${showHistory ? 'text-primary' : 'text-text-tertiary'}`}
                aria-label="Toggle history"
              >
                <SparklesIcon className="h-4 w-4" />
                <span className="hidden sm:inline">History</span>
              </button>
              <button
                onClick={clearResults}
                disabled={state.phase === 'idle' && state.videos.length === 0}
                className="btn-ghost btn-sm h-9 gap-1.5 text-text-tertiary hover:text-primary disabled:opacity-30"
                aria-label="Clear results"
              >
                <ArrowPathIcon className="h-4 w-4" />
                <span className="hidden sm:inline">New</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto mx-auto max-w-6xl w-full px-4 py-4">
        <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
          {/* Controls Panel */}
          <div className="lg:sticky lg:top-20 lg:h-[calc(100vh-8rem)] overflow-y-auto">
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Prompt Input */}
              <div className="card p-4 rounded-xl border border-card-border bg-card shadow-sm">
                <label htmlFor="prompt" className="block text-sm font-medium text-text-primary mb-2 flex items-center justify-between">
                  Prompt
                  <button
                    type="button"
                    onClick={enhancePrompt}
                    disabled={!prompt.trim() || isGenerating}
                    className="btn-ghost btn-xs h-7 gap-1 text-text-tertiary hover:text-primary disabled:opacity-30"
                    aria-label="Enhance prompt with AI"
                  >
                    <SparklesIcon className="h-3 w-3" />
                    <span className="hidden sm:inline text-xs">Enhance</span>
                  </button>
                </label>
                <textarea
                  id="prompt"
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  rows={4}
                  className="w-full min-h-[100px] resize-none bg-background px-3 py-2 text-sm leading-6 rounded-lg border border-border outline-none placeholder:text-text-tertiary transition-colors focus:border-primary focus:ring-2 focus:ring-primary-light disabled:opacity-50"
                  placeholder="Describe the video you want to generate..."
                  disabled={isGenerating}
                  maxLength={8000}
                />
                <p className="mt-1 text-xs text-text-tertiary text-right">
                  {prompt.length.toLocaleString()} / 8,000 characters
                </p>
              </div>

              {/* Model Selector */}
              <div className="card p-4 rounded-xl border border-card-border bg-card shadow-sm">
                <label className="block text-sm font-medium text-text-primary mb-2">Model</label>
                <select
                  value={modelId}
                  onChange={(e) => setModelId(e.target.value)}
                  className="w-full bg-background px-3 py-2 text-sm rounded-lg border border-border outline-none focus:border-primary focus:ring-2 focus:ring-primary-light"
                  disabled={isGenerating}
                >
                  <option value="">Auto-select best available</option>
                  {models.map(m => (
                    <option key={m.id} value={m.id}>{m.provider.name} · {m.displayName}</option>
                  ))}
                </select>
                <p className="mt-1 text-xs text-text-tertiary">Leave empty for automatic selection</p>
              </div>

              {localWan ? (
                <LocalMotionResolution value={localSize} onChange={setLocalSize} disabled={isGenerating} />
              ) : (
                <>
                  {/* Size */}
                  <div className="card p-4 rounded-xl border border-card-border bg-card shadow-sm">
                    <label className="block text-sm font-medium text-text-primary mb-2">Size</label>
                    <div className="space-y-2">
                      {SIZE_OPTIONS.map(opt => (
                        <label key={opt.value} className="flex items-center gap-3 cursor-pointer">
                          <input
                            type="radio"
                            name="size"
                            value={opt.value}
                            checked={size === opt.value}
                            onChange={(e) => setSize(e.target.value as typeof size)}
                            disabled={isGenerating}
                            className="sr-only peer"
                          />
                          <div className={`relative flex-1 p-3 rounded-lg border transition-all ${size === opt.value ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/50'}`}>
                            <div className="font-medium text-text-primary">{opt.label}</div>
                            <div className="text-xs text-text-tertiary">{opt.aspect}</div>
                          </div>
                        </label>
                      ))}
                    </div>
                  </div>

                  {/* Video Settings */}
                  <div className="card p-4 rounded-xl border border-card-border bg-card shadow-sm">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label className="block text-sm font-medium text-text-primary mb-2">Duration</label>
                        <select
                          value={duration}
                          onChange={(e) => setDuration(Number(e.target.value))}
                          className="w-full bg-background px-3 py-2 text-sm rounded-lg border border-border outline-none focus:border-primary focus:ring-2 focus:ring-primary-light"
                          disabled={isGenerating}
                        >
                          {VIDEO_DURATION_OPTIONS.map(opt => (
                            <option key={opt.value} value={opt.value}>{opt.label}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-text-primary mb-2">Frame Rate</label>
                        <select
                          value={fps}
                          onChange={(e) => setFps(Number(e.target.value))}
                          className="w-full bg-background px-3 py-2 text-sm rounded-lg border border-border outline-none focus:border-primary focus:ring-2 focus:ring-primary-light"
                          disabled={isGenerating}
                        >
                          {VIDEO_FPS_OPTIONS.map(opt => (
                            <option key={opt.value} value={opt.value}>{opt.label}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-text-primary mb-2">Format</label>
                        <select
                          value={format}
                          onChange={(e) => setFormat(e.target.value as typeof format)}
                          className="w-full bg-background px-3 py-2 text-sm rounded-lg border border-border outline-none focus:border-primary focus:ring-2 focus:ring-primary-light"
                          disabled={isGenerating}
                        >
                          {VIDEO_FORMAT_OPTIONS.map(opt => (
                            <option key={opt.value} value={opt.value}>{opt.label}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                </>
              )}

              {/* Count & Seed */}
              <div className="card p-4 rounded-xl border border-card-border bg-card shadow-sm">
                <div className="grid gap-4 sm:grid-cols-2">
                  {!localWan && (
                    <div>
                      <label className="block text-sm font-medium text-text-primary mb-2 flex items-center justify-between">
                        Videos <span className="text-xs text-text-tertiary">{n}</span>
                      </label>
                      <input
                        type="range"
                        min="1"
                        max="4"
                        value={n}
                        onChange={(e) => setN(Number(e.target.value))}
                        disabled={isGenerating}
                        className="w-full h-2 bg-background rounded-lg appearance-none accent-primary"
                      />
                    </div>
                  )}
                  <div>
                    <label className="block text-sm font-medium text-text-primary mb-2">Seed (Optional)</label>
                    <input
                      type="number"
                      value={seed}
                      onChange={(e) => setSeed(e.target.value === '' ? '' : Number(e.target.value))}
                      min="0"
                      max="2147483647"
                      className="w-full bg-background px-3 py-2 text-sm rounded-lg border border-border outline-none focus:border-primary focus:ring-2 focus:ring-primary-light"
                      disabled={isGenerating}
                      placeholder="Random"
                    />
                    <p className="mt-1 text-xs text-text-tertiary">Leave empty for random seed</p>
                  </div>
                </div>
              </div>

              {models.length === 0 && (
                <p role="status" className="rounded-lg border border-border p-3 text-sm text-text-secondary">
                  No operational video generation model is configured. Configure and verify a video provider in Admin before generating.
                </p>
              )}

              {state.error && (
                <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700" role="alert">
                  {state.error}
                </div>
              )}

              <button
                type="submit"
                disabled={isGenerating || !prompt.trim() || models.length === 0}
                className="w-full btn-primary btn-lg gap-2 disabled:opacity-50"
              >
                <CpuChipIcon className="h-5 w-5" aria-hidden="true" />
                <span>{isGenerating ? 'Generating…' : 'Generate Videos'}</span>
              </button>
            </form>

            {/* Progress */}
            {isGenerating && (
              <div className="card p-4 rounded-xl border border-card-border bg-card shadow-sm animate-slide-down">
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-text-secondary">{state.message}</span>
                    <span className="text-text-tertiary font-mono">{Math.round(state.progress * 100)}%</span>
                  </div>
                  <div className="h-2 bg-background rounded-full overflow-hidden">
                    <div
                      className="h-full bg-primary transition-all duration-300"
                      style={{ width: `${state.progress * 100}%` }}
                      role="progressbar"
                      aria-valuenow={Math.round(state.progress * 100)}
                      aria-valuemax={100}
                      aria-valuemin={0}
                    />
                  </div>
                </div>
                <button
                  onClick={abortGeneration}
                  className="w-full mt-3 btn-ghost btn-sm text-red-600 hover:bg-red-50 border-red-200"
                >
                  <XMarkIcon className="h-4 w-4" />
                  Cancel Generation
                </button>
              </div>
            )}
          </div>

          {/* Results Panel */}
          <div className="flex flex-col h-full">
            {/* Generated Videos */}
            {state.phase === 'complete' && state.videos.length > 0 && (
              <div className="flex-1 flex flex-col">
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="text-lg font-semibold text-text-primary">
                    Generated ({state.videos.length})
                  </h2>
                  <div className="flex items-center gap-2">
                    {state.videos.length > 1 && (
                      <>
                        <button
                          onClick={() => setCurrentVideoIndex(i => Math.max(0, i - 1))}
                          disabled={currentVideoIndex === 0}
                          className="btn-ghost btn-icon h-8 w-8 disabled:opacity-30"
                          aria-label="Previous video"
                        >
                          <ChevronLeftIcon className="h-5 w-5" />
                        </button>
                        <span className="text-sm text-text-tertiary w-16 text-center">
                          {currentVideoIndex + 1} / {state.videos.length}
                        </span>
                        <button
                          onClick={() => setCurrentVideoIndex(i => Math.min(state.videos.length - 1, i + 1))}
                          disabled={currentVideoIndex === state.videos.length - 1}
                          className="btn-ghost btn-icon h-8 w-8 disabled:opacity-30"
                          aria-label="Next video"
                        >
                          <ChevronRightIcon className="h-5 w-5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex-1 flex items-center justify-center p-4">
                  <div className="relative max-w-full max-h-[70vh]">
                    <video
                      src={currentVideo.url}
                      controls
                      className="max-w-full max-h-[70vh] rounded-xl shadow-lg"
                      autoPlay
                      loop
                    />
                    {currentVideo.revisedPrompt && (
                      <div className="absolute bottom-0 left-0 right-0 p-4 bg-gradient-to-t from-black/80 to-transparent rounded-b-xl text-white text-sm">
                        Revised: {currentVideo.revisedPrompt}
                      </div>
                    )}
                    {currentVideo.metadata && (
                      <div className="absolute top-4 left-4 bg-black/50 text-white text-xs px-2 py-1 rounded">
                        {currentVideo.metadata.size ?? 'N/A'} • {currentVideo.metadata.duration}s • {currentVideo.metadata.fps}fps • {currentVideo.metadata.format.toUpperCase()}
                      </div>
                    )}
                  </div>
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center justify-center gap-3 p-4 border-t border-border">
                  <button
                    onClick={() => downloadVideo(currentVideo.url, currentVideoIndex)}
                    className="btn-outline gap-2"
                  >
                    <ArrowDownTrayIcon className="h-4 w-4" />
                    Download
                  </button>
                  <button
                    onClick={() => copyVideoUrl(currentVideo.url)}
                    className="btn-outline gap-2"
                  >
                    <LinkIcon className="h-4 w-4" />
                    Copy URL
                  </button>
                  {currentVideo.revisedPrompt && (
                    <button
                      onClick={() => navigator.clipboard.writeText(currentVideo.revisedPrompt!)}
                      className="btn-outline gap-2"
                    >
                      <DocumentDuplicateIcon className="h-4 w-4" />
                      Copy Revised Prompt
                    </button>
                  )}
                </div>

                {/* Thumbnail strip for multiple videos */}
                {state.videos.length > 1 && (
                  <div className="p-4 border-t border-border">
                    <div className="flex gap-2 overflow-x-auto pb-2">
                      {state.videos.map((vid, idx) => (
                        <button
                          key={idx}
                          onClick={() => setCurrentVideoIndex(idx)}
                          className={`flex-shrink-0 w-20 h-20 rounded-lg overflow-hidden border-2 transition-all ${
                            idx === currentVideoIndex ? 'border-primary' : 'border-transparent hover:border-border'
                          }`}
                          aria-label={`View video ${idx + 1}`}
                          aria-current={idx === currentVideoIndex ? 'true' : 'false'}
                        >
                          <video
                            src={vid.url}
                            className="w-full h-full object-cover"
                            muted
                            autoPlay
                            loop
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Empty State */}
            {state.phase === 'idle' && state.videos.length === 0 && !state.error && (
              <div className="flex-1 flex flex-col items-center justify-center text-center text-text-tertiary">
                <div className="p-4 rounded-full bg-primary/10 text-primary mb-4">
                  <FilmIcon className="h-10 w-10" aria-hidden="true" />
                </div>
                <h3 className="text-lg font-medium text-text-secondary mb-2">Create AI Videos</h3>
                <p className="text-sm max-w-md mb-6">
                  Enter a prompt, choose your settings, and generate videos with state-of-the-art models.
                </p>
                <ul className="text-sm space-y-2 text-left max-w-md">
                  <li className="flex items-center gap-2"><SparklesIcon className="h-4 w-4 text-primary" /> Multiple models (LTX-2.5 Fast, etc.)</li>
                  <li className="flex items-center gap-2"><SparklesIcon className="h-4 w-4 text-primary" /> Configurable duration (3-60s), frame rate, format</li>
                  <li className="flex items-center gap-2"><SparklesIcon className="h-4 w-4 text-primary" /> Batch generation (1-4 videos)</li>
                  <li className="flex items-center gap-2"><SparklesIcon className="h-4 w-4 text-primary" /> Seed control for reproducibility</li>
                  <li className="flex items-center gap-2"><SparklesIcon className="h-4 w-4 text-primary" /> Prompt enhancement with AI</li>
                  <li className="flex items-center gap-2"><SparklesIcon className="h-4 w-4 text-primary" /> Local history & download</li>
                </ul>
              </div>
            )}

            {/* Error State */}
            {state.phase === 'error' && (
              <div className="flex-1 flex flex-col items-center justify-center text-center text-red-600">
                <XMarkIcon className="h-12 w-12 mb-4" />
                <h3 className="text-lg font-medium mb-2">Generation Failed</h3>
                <p className="text-sm mb-4">{state.error}</p>
                <button onClick={clearResults} className="btn-primary">
                  <ArrowPathIcon className="h-4 w-4" />
                  Try Again
                </button>
              </div>
            )}

            {/* History Panel */}
            {showHistory && history.length > 0 && (
              <div className="mt-6 animate-slide-down">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-medium text-text-primary flex items-center gap-2">
                    <SparklesIcon className="h-4 w-4 text-primary" />
                    Generation History
                  </h3>
                  <button
                    onClick={() => setShowHistory(false)}
                    className="btn-ghost btn-icon h-8 w-8 text-text-tertiary"
                    aria-label="Close history"
                  >
                    <XMarkIcon className="h-4 w-4" />
                  </button>
                </div>
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {history.slice(0, 20).map((item, idx) => (
                    <button
                      key={idx}
                      onClick={() => {
                        setState(prev => ({ ...prev, phase: 'complete', videos: item.videos, message: 'Loaded from history', progress: 1 }))
                        setPrompt(item.prompt)
                        setCurrentVideoIndex(0)
                        setShowHistory(false)
                      }}
                      className="w-full text-left p-3 rounded-lg border border-border hover:bg-sidebar-hover transition-colors"
                    >
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-xs px-2 py-0.5 rounded bg-primary/10 text-primary">
                          Video
                        </span>
                        <p className="text-sm font-medium text-text-primary truncate">{item.prompt}</p>
                      </div>
                      <p className="text-xs text-text-tertiary mt-1">
                        {item.videos.length} video(s) • {new Date(item.timestamp).toLocaleString()}
                      </p>
                    </button>
                  ))}
                </div>
                {history.length > 20 && (
                  <p className="mt-2 text-xs text-text-tertiary text-center">
                    Showing 20 of {history.length} entries
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}