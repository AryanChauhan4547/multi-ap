'use client'

import { useState } from 'react'
import { MusicalNoteIcon, SparklesIcon } from '@heroicons/react/24/outline'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { MediaProviderSelector } from '@/components/media/MediaProviderSelector'

interface AudioStudioClientProps {
  initialModels: Array<{ id: string; displayName: string; providerModelId: string; capabilities: unknown; provider: { key: string; name: string; costCurrency: string } }>
  canAudio: boolean
  viewer: { name: string | null; email: string | null; role: string; isOwner: boolean }
}

export function AudioStudioClient({ initialModels, canAudio, viewer }: AudioStudioClientProps) {
  const [prompt, setPrompt] = useState('')
  const [modelId, setModelId] = useState('')
  const [duration, setDuration] = useState(30)
  const [loading, setLoading] = useState(false)
  const [results, setResults] = useState<string[]>([])

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!prompt.trim()) return
    setLoading(true)
    try {
      const response = await fetch('/api/media/audio/generate', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ prompt: prompt.trim(), modelId: modelId || undefined, duration }),
      })
      const data = await response.json()
      if (response.ok) {
        setResults(data.urls || [])
      }
    } catch (error) {
      console.error('Audio generation failed:', error)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex h-full flex-col bg-background p-6">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-xl bg-primary/10 text-primary">
            <MusicalNoteIcon className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-xl font-semibold text-text-primary">Audio Generation</h2>
            <p className="text-sm text-text-secondary">Generate songs and music with AI</p>
          </div>
        </div>

        <form onSubmit={handleGenerate} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-text-primary mb-2">Prompt</label>
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              rows={4}
              className="w-full bg-background border-border rounded-xl p-3 outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              placeholder="Describe the song you want to generate..."
              disabled={loading}
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-text-primary mb-2">Model</label>
            <MediaProviderSelector
              models={initialModels}
              value={modelId}
              onChange={setModelId}
              disabled={loading}
              placeholder="Auto-select best available"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-text-primary mb-2 flex items-center justify-between">
              Duration <span className="text-xs text-text-tertiary">{duration}s</span>
            </label>
            <input
              type="range"
              min="5"
              max="300"
              value={duration}
              onChange={(e) => setDuration(Number(e.target.value))}
              disabled={loading}
              className="w-full h-2 bg-background rounded-lg appearance-none accent-primary"
            />
          </div>

          <Button type="submit" disabled={loading || !prompt.trim() || initialModels.length === 0} className="w-full">
            {loading ? 'Generating...' : 'Generate Audio'}
          </Button>
        </form>

        {results.length > 0 && (
          <div className="space-y-4">
            <h3 className="text-lg font-semibold text-text-primary">Generated Audio ({results.length})</h3>
            <div className="space-y-2">
              {results.map((url, index) => (
                <div key={index} className="bg-card border border-border rounded-xl p-4">
                  <audio src={url} controls className="w-full" />
                  <p className="mt-2 text-sm text-text-secondary">Result {index + 1}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}