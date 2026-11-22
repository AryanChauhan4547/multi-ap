'use client'

import { useState } from 'react'
import { SparklesIcon, FilmIcon } from '@heroicons/react/24/outline'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { MediaProviderSelector } from '@/components/media/MediaProviderSelector'

interface AnimationStudioClientProps {
  initialModels: Array<{ id: string; displayName: string; providerModelId: string; capabilities: unknown; provider: { key: string; name: string; costCurrency: string } }>
  canAnimation: boolean
  viewer: { name: string | null; email: string | null; role: string; isOwner: boolean }
}

export function AnimationStudioClient({ initialModels, canAnimation, viewer }: AnimationStudioClientProps) {
  const [prompt, setPrompt] = useState('')
  const [modelId, setModelId] = useState('')
  const [duration, setDuration] = useState(10)
  const [resolution, setResolution] = useState<'720p' | '1080p' | '4k'>('1080p')
  const [fps, setFps] = useState(30)
  const [loading, setLoading] = useState(false)
  const [results, setResults] = useState<string[]>([])

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!prompt.trim()) return
    setLoading(true)
    try {
      const response = await fetch('/api/media/animation/generate', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          prompt: prompt.trim(),
          modelId: modelId || undefined,
          duration,
          resolution,
          fps,
        }),
      })
      const data = await response.json()
      if (response.ok) {
        setResults(data.urls || [])
      }
    } catch (error) {
      console.error('Animation generation failed:', error)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex h-full flex-col bg-background p-6">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-xl bg-primary/10 text-primary">
            <SparklesIcon className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-xl font-semibold text-text-primary">Animation Generation</h2>
            <p className="text-sm text-text-secondary">Generate high-quality animations with AI</p>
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
              placeholder="Describe the animation you want to generate..."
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

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-sm font-medium text-text-primary mb-2">Duration</label>
              <select
                value={duration}
                onChange={(e) => setDuration(Number(e.target.value))}
                disabled={loading}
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
              <label className="block text-sm font-medium text-text-primary mb-2">Resolution</label>
              <select
                value={resolution}
                onChange={(e) => setResolution(e.target.value as typeof resolution)}
                disabled={loading}
                className="w-full bg-background border-border rounded-xl p-3 outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              >
                <option value="720p">720p</option>
                <option value="1080p">1080p</option>
                <option value="4k">4K</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-text-primary mb-2">Frame Rate</label>
              <select
                value={fps}
                onChange={(e) => setFps(Number(e.target.value))}
                disabled={loading}
                className="w-full bg-background border-border rounded-xl p-3 outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              >
                <option value={24}>24 fps</option>
                <option value={30}>30 fps</option>
                <option value={60}>60 fps</option>
              </select>
            </div>
          </div>

          <Button type="submit" disabled={loading || !prompt.trim() || initialModels.length === 0} className="w-full">
            {loading ? 'Generating...' : 'Generate Animation'}
          </Button>
        </form>

        {results.length > 0 && (
          <div className="space-y-4">
            <h3 className="text-lg font-semibold text-text-primary">Generated Animations ({results.length})</h3>
            <div className="space-y-2">
              {results.map((url, index) => (
                <div key={index} className="bg-card border border-border rounded-xl p-4">
                  <video src={url} controls className="w-full rounded-lg" />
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