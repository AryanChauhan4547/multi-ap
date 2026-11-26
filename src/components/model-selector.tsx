'use client'

import { ChevronDownIcon } from '@heroicons/react/24/outline'
import { MODEL_LINEUP } from '@/lib/flagship-models'

export function chatModelLabel(name: string) {
  return name.replace(/\s*\((?:latest|local)\)|\s*·\s*local\b/gi, '').trim()
}

type Model = {
  id: string
  displayName: string
  providerModelId: string
  contextWindow: number | null
  maxOutputTokens: number | null
  capabilities: unknown
  provider: { key: string; name: string; costCurrency: string }
}

interface ModelSelectorProps {
  models: Model[]
  modelId: string
  setModelId: (id: string) => void
  autoMode: boolean
  setAutoMode: (auto: boolean) => void
  selectedNeedsConsent: boolean
  trainingConsent: boolean
  setTrainingConsent: (consent: boolean) => void
  busy: boolean
  recommending: boolean
  hasMedia: boolean
}

export function ModelSelector({
  models,
  modelId,
  setModelId,
  autoMode,
  setAutoMode,
  selectedNeedsConsent,
  trainingConsent,
  setTrainingConsent,
  busy,
  recommending,
  hasMedia,
}: ModelSelectorProps) {
  const selectedModel = models.find((model) => model.id === modelId)

  const label = autoMode && !hasMedia ? 'Auto model' : chatModelLabel(selectedModel?.displayName ?? 'Choose model')

  return (
    <div className="relative min-w-0">
      <div className="flex flex-wrap items-center justify-end gap-1 text-xs font-medium text-text-secondary">
        <label className="relative flex h-7 min-w-0 max-w-[43vw] items-center gap-1 px-1 text-[13px] font-semibold text-foreground/90 hover:text-foreground focus-within:ring-2 focus-within:ring-primary sm:max-w-48" title={label}>
          <span className="truncate" aria-hidden="true">{label}</span>
          <ChevronDownIcon className="size-3 shrink-0" aria-hidden="true" />
          <span className="sr-only">Preferred model</span>
          <select
            className="absolute inset-0 size-full cursor-pointer opacity-0"
            value={autoMode && !hasMedia ? 'auto' : modelId}
            onChange={(event) => {
              if (event.target.value === 'auto') {
                setAutoMode(true)
                return
              }
              setAutoMode(false)
              setModelId(event.target.value)
              setTrainingConsent(false)
            }}
            disabled={busy || recommending}
          >
            {!modelId && <option value="" disabled>No verified flagship model available</option>}
            <option value="auto" disabled={!models.length || hasMedia || selectedNeedsConsent}>Auto model</option>
            {models.map((model) => (
              <option key={model.id} value={model.id}>
                {chatModelLabel(model.displayName)}
              </option>
            ))}
            <optgroup label="Selected flagship models · verification required">
              {MODEL_LINEUP.filter((entry) => entry.key !== 'replicate' && !models.some((model) => model.provider.key === entry.key && model.providerModelId === entry.modelId)).map((entry) => (
                <option key={`${entry.key}:${entry.modelId}`} disabled value={`unavailable:${entry.key}:${entry.modelId}`}>
                  {chatModelLabel(entry.label)} · Verification required
                </option>
              ))}
            </optgroup>
          </select>
        </label>


        {selectedNeedsConsent && (
          <label className="order-last flex w-full max-w-3xl items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs leading-5 text-amber-900 dark:text-amber-200">
            <input
              className="mt-1 rounded border-border text-primary focus:ring-primary"
              type="checkbox"
              checked={trainingConsent}
              disabled={busy || recommending}
              onChange={(event) => setTrainingConsent(event.target.checked)}
            />
            <span>
              I agree to send this chat&apos;s prompts and history to Kilo&apos;s free route, which may collect data for model training. Avoid confidential info.
            </span>
          </label>
        )}

      </div>
    </div>
  )
}
