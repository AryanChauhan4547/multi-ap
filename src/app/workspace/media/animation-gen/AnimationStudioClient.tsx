'use client'

import { LocalMotionResolution } from '@/components/local-motion-resolution'
import { LOCAL_MOTION_DEFAULT_SIZE, type LocalMotionSize } from '@/lib/local-motion-options'
import { consumeMediaStream } from '@/lib/media-stream'

import { useState, useRef, useEffect } from 'react'
import { SparklesIcon, FilmIcon, ChevronLeftIcon, ChevronRightIcon, ArrowDownTrayIcon, LinkIcon, DocumentDuplicateIcon, XMarkIcon } from '@heroicons/react/24/outline'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { MediaProviderSelector } from '@/components/media/MediaProviderSelector'

interface AnimationGenerateResponse {
  urls: string[]
  revisedPrompt?: string
  metadata: { duration: number; fps: number; resolution: string; format: string; size: string }
}

interface AnimationStudioClientProps {
  initialModels: Array<{ id: string; displayName: string; providerModelId: string; capabilities: unknown; provider: { key: string; name: string; costCurrency: string } }>
  canAnimation: boolean
  viewer: { name: string | null; email: string | null; role: string; isOwner: boolean }
}

const stylePresets = [
  { value: 'photorealistic', label: 'Photorealistic', icon: '🎬' },
  { value: 'anime', label: 'Anime', icon: '🎨' },
  { value: '3d', label: '3D', icon: '🎯' },
  { value: '2d', label: '2D', icon: '📐' },
  { value: 'motion-graphics', label: 'Motion Graphics', icon: '✨' },
  { value: 'cinematic', label: 'Cinematic', icon: '🎥' },
]

export function AnimationStudioClient({ initialModels, canAnimation, viewer }: AnimationStudioClientProps) {
  const [prompt, setPrompt] = useState('')
  const [modelId, setModelId] = useState('')
  const localWan = (initialModels.find(model => model.id === modelId) ?? (initialModels.length === 1 ? initialModels[0] : undefined))?.provider.key === 'local-wan'
  const [duration, setDuration] = useState(10)
  const [fps, setFps] = useState(30)
  const [resolution, setResolution] = useState<'720p' | '1080p' | '4k'>('1080p')
  const [style, setStyle] = useState<'photorealistic' | 'anime' | '3d' | '2d' | 'motion-graphics' | 'cinematic'>('photorealistic')
  const [aspectRatio, setAspectRatio] = useState<'16:9' | '9:16' | '1:1' | '4:3' | '21:9'>('16:9')
  const [localSize, setLocalSize] = useState<LocalMotionSize>(LOCAL_MOTION_DEFAULT_SIZE)
  const [seed, setSeed] = useState<number | ''>('')
  const [n, setN] = useState(1)
  const [loading, setLoading] = useState(false)
  const [results, setResults] = useState<AnimationGenerateResponse | null>(null)
  const [error, setError] = useState('')
  const [showHistory, setShowHistory] = useState<boolean>(() => {
    try {
      const stored = localStorage.getItem('omniai-animation-history')
      if (stored) return true
    } catch {}
    return false
  })
  const [history, setHistory] = useState<any[]>(() => {
    try {
      const stored = localStorage.getItem('omniai-animation-history')
      if (stored) return JSON.parse(stored)
    } catch {}
    return []
  })
  const [currentVideoIndex, setCurrentVideoIndex] = useState(0)
  const abortControllerRef = useRef<AbortController | null>(null)

  useEffect(() => () => abortControllerRef.current?.abort(), [])

  // Save history to localStorage
  useEffect(() => {
    if (!results) return
    try {
      const newEntry = { prompt, style, duration, fps, resolution, aspectRatio, seed, n, urls: results.urls, timestamp: Date.now() }
      const prevStored = localStorage.getItem('omniai-animation-history')
      const prevHistory = prevStored ? JSON.parse(prevStored) : []
      const updated = [newEntry, ...prevHistory].slice(0, 50)
      localStorage.setItem('omniai-animation-history', JSON.stringify(updated))
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setHistory(updated)
    } catch {}
  }, [results, prompt, style, duration, fps, resolution, aspectRatio, seed, n])

  const abortGeneration = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort()
      abortControllerRef.current = null
    }
    setLoading(false)
    setError('Generation cancelled.')
  }

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!prompt.trim()) return
    setError('')
    setResults(null)
    setCurrentVideoIndex(0)

    if (abortControllerRef.current) {
      abortControllerRef.current.abort()
    }

    const controller = new AbortController()
    abortControllerRef.current = controller

    setLoading(true)

    try {
      const response = await fetch('/api/media/animation/generate', {
        method: 'POST',
        signal: controller.signal,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          prompt: prompt.trim(),
          modelId: modelId || undefined,
          ...(!localWan && { duration, fps: String(fps), resolution, aspectRatio, n }),
          style,
          ...(localWan && { localSize }),
          seed: seed !== '' ? Number(seed) : undefined,
        }),
      })

      if (!response.ok) {
        const err = await response.json().catch(() => ({ error: 'Generation failed' }))
        throw new Error(err.error || 'Generation request failed')
      }

      await consumeMediaStream(response, data => {
        if (data.type === 'complete') setResults({
          urls: data.urls,
          revisedPrompt: data.revisedPrompt,
          metadata: data.metadata,
        })
      })
    } catch (error) {
      if (controller.signal.aborted) return
      setError(error instanceof Error ? error.message : 'Animation generation failed')
    } finally {
      if (abortControllerRef.current === controller) abortControllerRef.current = null
      setLoading(false)
    }
  }

  const clearResults = () => {
    setResults(null)
    setPrompt('')
    setError('')
    setCurrentVideoIndex(0)
  }

  const downloadVideo = async (url: string, index: number) => {
    try {
      const local = url.startsWith('data:video/mp4;')
      const link = document.createElement('a')
      link.href = local ? url : URL.createObjectURL(await (await fetch(url)).blob())
      link.download = `omniai-animation-${Date.now()}-${index}.mp4`
      link.click()
      if (!local) URL.revokeObjectURL(link.href)
    } catch {
      // Only open HTTPS URLs as fallback
      try {
        const parsed = new URL(url)
        if (parsed.protocol === 'https:') {
          window.open(url, '_blank')
        } else {
          throw new Error('Unsupported URL scheme')
        }
      } catch {
        alert('Failed to download video')
      }
    }
  }

  const copyVideoUrl = async (url: string) => {
    await navigator.clipboard.writeText(url)
  }

  const isGenerating = loading
  const currentVideo = results ? results.urls[currentVideoIndex] : null

  return (
    <div className="flex h-full flex-col bg-background">
      {/* Header */}
      <header className="flex-shrink-0 border-b border-border bg-background/80 backdrop-blur-sm sticky top-0 z-10">
        <div className="mx-auto max-w-3xl px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-primary/10 text-primary">
              <SparklesIcon className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-xl font-semibold text-text-primary">Animation Generation</h2>
              <p className="text-sm text-text-secondary">Generate high-quality animations with AI</p>
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto p-6">
        <div className="mx-auto max-w-3xl space-y-6">
          {!canAnimation && (
            <div className="flex h-64 items-center justify-center bg-background p-8">
              <div className="max-w-md w-full text-center">
                <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-full bg-amber-100">
                  <svg className="h-8 w-8 text-amber-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 002 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/></svg>
                </div>
                <h2 className="text-xl font-semibold text-text-primary mb-2">Animation Generation Requires Access</h2>
                <p className="text-text-secondary mb-6">An active subscription with animation generation entitlement is required.</p>
              </div>
            </div>
          )}

          {canAnimation && initialModels.length === 0 && (
            <p role="status" className="mb-4 rounded-lg border border-border p-3 text-sm text-text-secondary">
              Animation generation is unavailable until this server has a working animation provider and model.
            </p>
          )}

          {canAnimation && (
            <form onSubmit={handleGenerate} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-text-primary mb-2 flex items-center justify-between">
                  Prompt
                  <button
                    type="button"
                    disabled={!prompt.trim() || isGenerating}
                    className="btn-ghost btn-xs h-7 gap-1 text-text-tertiary hover:text-primary disabled:opacity-30"
                  >
                    <SparklesIcon className="h-3 w-3" />
                    <span className="hidden sm:inline text-xs">Enhance</span>
                  </button>
                </label>
                <textarea
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  rows={4}
                  className="w-full bg-background border-border rounded-xl p-3 outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  placeholder="Describe the animation you want to generate..."
                  disabled={isGenerating}
                  maxLength={4000}
                />
                <p className="mt-1 text-xs text-text-tertiary text-right">{prompt.length.toLocaleString()} / 4,000 characters</p>
              </div>

              {/* Style Presets */}
              <div>
                <label className="block text-sm font-medium text-text-primary mb-2">Style</label>
                <div className="flex flex-wrap gap-2">
                  {stylePresets.map(preset => (
                    <button
                      key={preset.value}
                      type="button"
                      onClick={() => setStyle(preset.value as any)}
                      disabled={isGenerating}
                      className={`flex items-center gap-2 px-4 py-2 rounded-lg border transition-all ${
                        style === preset.value
                          ? 'border-primary bg-primary/10 text-primary'
                          : 'border-border text-text-secondary hover:border-primary/50 hover:bg-background'
                      }`}
                    >
                      <span className="text-lg">{preset.icon}</span>
                      <span className="font-medium">{preset.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-text-primary mb-2">Model</label>
                <MediaProviderSelector
                  models={initialModels}
                  value={modelId}
                  onChange={setModelId}
                  disabled={isGenerating}
                  placeholder="Auto-select best available"
                />
              </div>

              {localWan ? (
                <LocalMotionResolution value={localSize} onChange={setLocalSize} disabled={isGenerating} />
              ) : (
                <>
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <div>
                      <label className="block text-sm font-medium text-text-primary mb-2">Duration</label>
                      <select
                        value={duration}
                        onChange={(e) => setDuration(Number(e.target.value))}
                        disabled={isGenerating}
                        className="w-full bg-background border-border rounded-xl p-3 outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                      >
                        <option value={3}>3 seconds</option>
                        <option value={5}>5 seconds</option>
                        <option value={10}>10 seconds</option>
                        <option value={15}>15 seconds</option>
                        <option value={30}>30 seconds</option>
                        <option value={60}>60 seconds</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-text-primary mb-2">FPS</label>
                      <select
                        value={fps}
                        onChange={(e) => setFps(Number(e.target.value))}
                        disabled={isGenerating}
                        className="w-full bg-background border-border rounded-xl p-3 outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                      >
                        <option value={24}>24 fps</option>
                        <option value={30}>30 fps</option>
                        <option value={60}>60 fps</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-text-primary mb-2">Resolution</label>
                      <select
                        value={resolution}
                        onChange={(e) => setResolution(e.target.value as typeof resolution)}
                        disabled={isGenerating}
                        className="w-full bg-background border-border rounded-xl p-3 outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                      >
                        <option value="720p">720p</option>
                        <option value="1080p">1080p</option>
                        <option value="4k">4K</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-text-primary mb-2">Aspect Ratio</label>
                      <select
                        value={aspectRatio}
                        onChange={(e) => setAspectRatio(e.target.value as typeof aspectRatio)}
                        disabled={isGenerating}
                        className="w-full bg-background border-border rounded-xl p-3 outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                      >
                        <option value="16:9">16:9</option>
                        <option value="9:16">9:16</option>
                        <option value="1:1">1:1</option>
                        <option value="4:3">4:3</option>
                        <option value="21:9">21:9</option>
                      </select>
                    </div>
                  </div>
                </>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-text-primary mb-2">Seed (Optional)</label>
                  <input
                    type="number"
                    value={seed}
                    onChange={(e) => setSeed(e.target.value === '' ? '' : Number(e.target.value))}
                    min="0"
                    max="2147483647"
                    className="w-full bg-background border-border rounded-xl p-3 outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                    disabled={isGenerating}
                    placeholder="Random"
                  />
                  <p className="mt-1 text-xs text-text-tertiary">Leave empty for random seed</p>
                </div>
                {!localWan && (
                  <div>
                    <label className="block text-sm font-medium text-text-primary mb-2 flex items-center justify-between">
                      Variations <span className="text-xs text-text-tertiary">{n}</span>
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
              </div>

              {error && (
                <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700" role="alert">
                  {error}
                </div>
              )}

              <Button type="submit" disabled={isGenerating || !prompt.trim() || initialModels.length === 0} className="w-full">
                <SparklesIcon className="h-5 w-5" />
                <span>{isGenerating ? 'Generating...' : 'Generate Animation'}</span>
              </Button>

              {isGenerating && (
                <Button type="button" onClick={abortGeneration} variant="outline" className="w-full text-red-600 border-red-200 hover:bg-red-50">
                  <XMarkIcon className="h-5 w-5" />
                  Cancel Generation
                </Button>
              )}
            </form>
          )}

          {results && (
            <div className="space-y-4 animate-slide-down">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold text-text-primary">
                  Generated Animations ({results.urls.length})
                </h3>
                <div className="flex items-center gap-2">
                  {results.urls.length > 1 && (
                    <>
                      <button
                        onClick={() => setCurrentVideoIndex(i => Math.max(0, i - 1))}
                        disabled={currentVideoIndex === 0}
                        className="btn-ghost btn-icon h-8 w-8 disabled:opacity-30"
                        aria-label="Previous animation"
                      >
                        <ChevronLeftIcon className="h-5 w-5" />
                      </button>
                      <span className="text-sm text-text-tertiary w-16 text-center">
                        {currentVideoIndex + 1} / {results.urls.length}
                      </span>
                      <button
                        onClick={() => setCurrentVideoIndex(i => Math.min(results.urls.length - 1, i + 1))}
                        disabled={currentVideoIndex === results.urls.length - 1}
                        className="btn-ghost btn-icon h-8 w-8 disabled:opacity-30"
                        aria-label="Next animation"
                      >
                        <ChevronRightIcon className="h-5 w-5" />
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div className="relative max-w-full max-h-[70vh]">
                {currentVideo && (
                  <video
                    src={currentVideo}
                    controls
                    className="max-w-full max-h-[70vh] rounded-xl shadow-lg"
                    autoPlay
                    loop
                  />
                )}
                {results.revisedPrompt && (
                  <div className="absolute bottom-0 left-0 right-0 p-4 bg-gradient-to-t from-black/80 to-transparent rounded-b-xl text-white text-sm">
                    Revised: {results.revisedPrompt}
                  </div>
                )}
                {results.metadata && (
                  <div className="absolute top-4 left-4 bg-black/50 text-white text-xs px-2 py-1 rounded">
                    {results.metadata.resolution} • {results.metadata.fps}fps • {results.metadata.format.toUpperCase()}
                  </div>
                )}
              </div>

              {/* Actions */}
              <div className="flex flex-wrap items-center justify-center gap-3 p-4 border-t border-border">
                <button
                  onClick={() => downloadVideo(currentVideo!, currentVideoIndex)}
                  className="btn-outline gap-2"
                >
                  <ArrowDownTrayIcon className="h-4 w-4" />
                  Download
                </button>
                <button
                  onClick={() => copyVideoUrl(currentVideo!)}
                  className="btn-outline gap-2"
                >
                  <LinkIcon className="h-4 w-4" />
                  Copy URL
                </button>
                {results.revisedPrompt && (
                  <button
                    onClick={() => navigator.clipboard.writeText(results.revisedPrompt!)}
                    className="btn-outline gap-2"
                  >
                    <DocumentDuplicateIcon className="h-4 w-4" />
                    Copy Revised Prompt
                  </button>
                )}
              </div>

              {/* Thumbnail strip for multiple videos */}
              {results.urls.length > 1 && (
                <div className="p-4 border-t border-border">
                  <div className="flex gap-2 overflow-x-auto pb-2">
                    {results.urls.map((vid, idx) => (
                      <button
                        key={idx}
                        onClick={() => setCurrentVideoIndex(idx)}
                        className={`flex-shrink-0 w-20 h-20 rounded-lg overflow-hidden border-2 transition-all ${
                          idx === currentVideoIndex ? 'border-primary' : 'border-transparent hover:border-border'
                        }`}
                        aria-label={`View animation ${idx + 1}`}
                        aria-current={idx === currentVideoIndex ? 'true' : 'false'}
                      >
                        <video
                          src={vid}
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

          {results && (
            <div className="flex justify-center">
              <Button variant="outline" onClick={clearResults}>
                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg>
                <span>New Generation</span>
              </Button>
            </div>
          )}

          {/* History Panel */}
          <div className="mt-8">
            <button
              onClick={() => setShowHistory(!showHistory)}
              className="btn-outline w-full gap-2"
            >
              <SparklesIcon className="h-4 w-4" />
              <span>{showHistory ? 'Hide' : 'Show'} Generation History</span>
            </button>

            {showHistory && (
              <div className="mt-4 max-h-60 overflow-y-auto">
                {history.length > 0 ? (
                  <ul className="space-y-2">
                    {history.map((entry, index) => (
                      <li key={index} className="rounded-lg border border-border bg-background p-3 text-sm">
                        <p className="font-medium">{entry.prompt}</p>
                        <p className="text-text-secondary text-xs mt-1">
                          {entry.style} • {entry.resolution} • {entry.duration}s • {new Date(entry.timestamp).toLocaleString()}
                        </p>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-text-secondary text-center py-4">No history yet</p>
                )}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  )
}