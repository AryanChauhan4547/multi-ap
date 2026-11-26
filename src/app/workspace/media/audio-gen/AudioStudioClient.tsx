'use client'

import { consumeMediaStream } from '@/lib/media-stream'

import { useState, useRef, useEffect } from 'react'
import { MusicalNoteIcon, SparklesIcon, PlayIcon, PauseIcon, ArrowDownTrayIcon, SpeakerWaveIcon, SpeakerXMarkIcon } from '@heroicons/react/24/outline'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { MediaProviderSelector } from '@/components/media/MediaProviderSelector'
import { AudioPlayer } from './AudioPlayer'

interface AudioGenerateResponse {
  urls: string[]
  revisedPrompt?: string
  metadata: { duration: number; format: string; size: string; sampleRate: number; bitrate: number }
}

interface AudioStudioClientProps {
  initialModels: Array<{ id: string; displayName: string; providerModelId: string; capabilities: unknown; provider: { key: string; name: string; costCurrency: string } }>
  canAudio: boolean
  viewer: { name: string | null; email: string | null; role: string; isOwner: boolean }
}

export function AudioStudioClient({ initialModels, canAudio, viewer }: AudioStudioClientProps) {
  const [prompt, setPrompt] = useState('')
  const [modelId, setModelId] = useState('')
  const selectedModel = initialModels.find(model => model.id === modelId) ?? initialModels[0]
  const localYue2 = selectedModel?.provider.key === 'local-yue2'
  const [duration, setDuration] = useState(5)
  const effectiveDuration = duration
  const [format, setFormat] = useState<'mp3' | 'wav' | 'ogg' | 'flac'>('mp3')
  const [streaming, setStreaming] = useState(false)
  const [lyrics, setLyrics] = useState('')
  const [genre, setGenre] = useState('')
  const [mood, setMood] = useState('')
  const [vocals, setVocals] = useState(true)
  const [loading, setLoading] = useState(false)
  const [results, setResults] = useState<AudioGenerateResponse | null>(null)
  const [error, setError] = useState('')
  const abortControllerRef = useRef<AbortController | null>(null)

  useEffect(() => () => abortControllerRef.current?.abort(), [])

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

    if (abortControllerRef.current) {
      abortControllerRef.current.abort()
    }

    const controller = new AbortController()
    abortControllerRef.current = controller

    setLoading(true)

    try {
      const response = await fetch('/api/media/audio/generate', {
        method: 'POST',
        signal: controller.signal,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          prompt: prompt.trim(),
          modelId: selectedModel?.id,
          duration: effectiveDuration,
          format: localYue2 ? 'flac' : format,
          streaming: !localYue2 && streaming,
          lyrics: vocals ? lyrics || undefined : undefined,
          genre: genre || undefined,
          mood: mood || undefined,
          vocals: vocals,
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
      setError(error instanceof Error ? error.message : 'Audio generation failed')
    } finally {
      if (abortControllerRef.current === controller) abortControllerRef.current = null
      setLoading(false)
    }
  }

  const clearResults = () => {
    setResults(null)
    setPrompt('')
    setError('')
  }

  const downloadAudio = async (url: string, index: number) => {
    try {
      const local = url.startsWith('data:audio/wav;')
      const link = document.createElement('a')
      link.href = local ? url : URL.createObjectURL(await (await fetch(url)).blob())
      link.download = `omniai-audio-${index + 1}.${results?.metadata.format ?? 'mp3'}`
      link.click()
      if (!local) URL.revokeObjectURL(link.href)
    } catch {
      window.open(url, '_blank')
    }
  }

  const isGenerating = loading
  const currentAudio = results

  return (
    <div className="flex h-full flex-col bg-background">
      {/* Header */}
      <header className="flex-shrink-0 border-b border-border bg-background/80 backdrop-blur-sm sticky top-0 z-10">
        <div className="mx-auto max-w-3xl px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-primary/10 text-primary">
              <MusicalNoteIcon className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-xl font-semibold text-text-primary">Audio Generation</h2>
              <p className="text-sm text-text-secondary">Generate songs and music with AI</p>
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto p-6">
        <div className="mx-auto max-w-3xl space-y-6">
          {!canAudio && (
            <div className="flex h-64 items-center justify-center bg-background p-8">
              <div className="max-w-md w-full text-center">
                <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-full bg-amber-100">
                  <svg className="h-8 w-8 text-amber-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 002 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/></svg>
                </div>
                <h2 className="text-xl font-semibold text-text-primary mb-2">Audio Generation Requires Access</h2>
                <p className="text-text-secondary mb-6">An active subscription with audio generation entitlement is required.</p>
              </div>
            </div>
          )}

          {canAudio && initialModels.length === 0 && (
            <p role="status" className="mb-4 rounded-lg border border-border p-3 text-sm text-text-secondary">
              Audio generation is unavailable until this server has a working audio provider and model.
            </p>
          )}

          {canAudio && (
            <form onSubmit={handleGenerate} className="space-y-4">
              {selectedModel && (
                <label className="block text-sm font-medium">
                  Model
                  <select value={selectedModel.id} onChange={event => setModelId(event.target.value)} disabled={isGenerating} className="mt-2 w-full rounded-xl border border-border bg-background p-3">
                    {initialModels.map(model => <option key={model.id} value={model.id}>{model.displayName}</option>)}
                  </select>
                </label>
              )}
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
                  placeholder="Describe the song you want to generate..."
                  disabled={isGenerating}
                  maxLength={4000}
                />
                <p className="mt-1 text-xs text-text-tertiary text-right">{prompt.length.toLocaleString()} / 4,000 characters</p>
              </div>

              {(!localYue2 || vocals) && <div>
                <label className="block text-sm font-medium text-text-primary mb-2">Lyrics {localYue2 ? '(Required for vocals)' : '(Optional)'}</label>
                <textarea
                  required={localYue2 && vocals}
                  value={lyrics}
                  onChange={(e) => setLyrics(e.target.value)}
                  rows={3}
                  className="w-full bg-background border-border rounded-xl p-3 outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  placeholder="Enter lyrics for vocal tracks..."
                  disabled={isGenerating}
                />
              </div>}

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-text-primary mb-2">Genre</label>
                  <Input
                    value={genre}
                    onChange={(e) => setGenre(e.target.value)}
                    placeholder="e.g., pop, rock, electronic, hip-hop"
                    disabled={isGenerating}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-text-primary mb-2">Mood</label>
                  <Input
                    value={mood}
                    onChange={(e) => setMood(e.target.value)}
                    placeholder="e.g., upbeat, melancholic, energetic, chill"
                    disabled={isGenerating}
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-sm font-medium text-text-primary mb-2">Duration</label>
                  {localYue2 ? <p className="text-sm text-text-secondary">Determined by the generated track</p> : <>
                  <input
                    type="range"
                    min="5"
                    max={300}
                    value={effectiveDuration}
                    onChange={(e) => setDuration(Number(e.target.value))}
                    disabled={isGenerating}
                    className="w-full h-2 bg-background rounded-lg appearance-none accent-primary"
                  />
                  <p className="mt-1 text-sm text-text-secondary text-center">{effectiveDuration}s</p>
                  </>}
                </div>
                <div>
                  <label className="block text-sm font-medium text-text-primary mb-2">Format</label>
                  <select
                    value={localYue2 ? 'flac' : format}
                    onChange={(e) => setFormat(e.target.value as any)}
                    disabled={isGenerating || localYue2}
                    className="w-full bg-background border-border rounded-xl p-3 outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  >
                    <option value="mp3">MP3</option>
                    <option value="wav">WAV</option>
                    <option value="ogg">OGG</option>
                    <option value="flac">FLAC</option>
                  </select>
                </div>
                <div>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={vocals}
                      onChange={(e) => setVocals(e.target.checked)}
                      disabled={isGenerating}
                      className="accent-primary"
                    />
                    <span className="text-sm font-medium text-text-primary">Vocals</span>
                  </label>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={!localYue2 && streaming}
                    onChange={(e) => setStreaming(e.target.checked)}
                    disabled={isGenerating || localYue2}
                    className="accent-primary"
                  />
                  <span className="text-text-secondary">Streaming (HLS)</span>
                </label>
              </div>

              {error && (
                <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700" role="alert">
                  {error}
                </div>
              )}

              <Button type="submit" disabled={isGenerating || !prompt.trim() || initialModels.length === 0} className="w-full">
                <PlayIcon className="h-5 w-5" />
                <span>{isGenerating ? 'Generating...' : 'Generate Audio'}</span>
              </Button>

              {isGenerating && (
                <Button type="button" onClick={abortGeneration} variant="outline" className="w-full text-red-600 border-red-200 hover:bg-red-50">
                  <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12"/></svg>
                  Cancel Generation
                </Button>
              )}
            </form>
          )}

          {currentAudio && (
            <div className="space-y-4 animate-slide-down">
              <h3 className="text-lg font-semibold text-text-primary">Generated Audio ({currentAudio.urls.length})</h3>
              <div className="space-y-3">
                {currentAudio.urls.map((url, index) => (
                  <div key={index} className="bg-card border border-border rounded-xl p-4 space-y-3">
                    {url.startsWith('data:audio/wav;') ? (
                      <>
                        <audio controls src={url} className="w-full" />
                        <Button variant="outline" size="sm" onClick={() => downloadAudio(url, index)}>Download WAV</Button>
                      </>
                    ) : <AudioPlayer
                      src={url}
                      format={currentAudio.metadata?.format as any}
                      metadata={currentAudio.metadata}
                      onDownload={() => downloadAudio(url, index)}
                    />}
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        {currentAudio.revisedPrompt && (
                          <Button variant="outline" size="sm" onClick={() => navigator.clipboard.writeText(currentAudio.revisedPrompt!)}>
                            Copy Revised Prompt
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {currentAudio && (
            <div className="flex justify-center">
              <Button variant="outline" onClick={clearResults}>
                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg>
                <span>New Generation</span>
              </Button>
            </div>
          )}
        </div>
      </main>
    </div>
  )
}