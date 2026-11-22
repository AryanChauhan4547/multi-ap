'use client'

import { Select, SelectItem } from '@/components/ui/select'
import { ChevronDownIcon } from '@heroicons/react/24/outline'

interface Model {
  id: string
  displayName: string
  providerModelId: string
  capabilities: unknown
  provider: { key: string; name: string; costCurrency: string }
}

interface MediaProviderSelectorProps {
  models: Model[]
  value: string
  onChange: (value: string) => void
  disabled?: boolean
  placeholder?: string
  className?: string
}

export function MediaProviderSelector({
  models,
  value,
  onChange,
  disabled,
  placeholder = 'Auto-select best available',
  className = ''
}: MediaProviderSelectorProps) {
  // Group models by provider
  const grouped = models.reduce<Record<string, Model[]>>((acc, model) => {
    const providerKey = model.provider.key
    if (!acc[providerKey]) acc[providerKey] = []
    acc[providerKey].push(model)
    return acc
  }, {})

  const providerOrder = ['freellmapi', 'openai', 'anthropic', 'google', 'groq', 'together', 'replicate', 'fal', 'runway', 'luma', 'pika', 'kling', 'suno', 'udio', 'elevenlabs', 'mubert']

  const sortedProviders = Object.entries(grouped).sort(([a], [b]) => {
    const aIndex = providerOrder.indexOf(a)
    const bIndex = providerOrder.indexOf(b)
    if (aIndex === -1 && bIndex === -1) return a.localeCompare(b)
    if (aIndex === -1) return 1
    if (bIndex === -1) return -1
    return aIndex - bIndex
  })

  return (
    <Select value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled} className={className}>
      <option value="" disabled>{placeholder}</option>
      {sortedProviders.map(([providerKey, providerModels]) => (
        <optgroup key={providerKey} label={providerModels[0]?.provider.name || providerKey}>
          {providerModels.map((model) => {
            const caps = model.capabilities as Record<string, unknown> | null
            const badges: string[] = []
            if (caps?.videoGeneration) badges.push('Video')
            if (caps?.audioGeneration) badges.push('Audio')
            if (caps?.animationGeneration) badges.push('Animation')
            if (caps?.imageGeneration) badges.push('Image')
            if (caps?.videoSearch) badges.push('Search')

            return (
              <SelectItem key={model.id} value={model.id}>
                {model.displayName} {badges.length > 0 && `(${badges.join(', ')})`}
              </SelectItem>
            )
          })}
        </optgroup>
      ))}
    </Select>
  )
}