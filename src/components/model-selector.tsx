'use client'

import Link from 'next/link'
import { PROVIDER_LINEUP } from '@/lib/provider-lineup'
import { requiresTrainingConsent } from '@/lib/flagship-models'
import { MAX_REPLY_TOKENS } from '@/lib/chat-settings'

type Model = {
  id: string
  displayName: string
  providerModelId: string
  contextWindow: number | null
  maxOutputTokens: number | null
  capabilities: unknown
  provider: { key: string; name: string; costCurrency: string }
}

type RoutingProfile = 'BALANCED' | 'INTELLIGENCE' | 'BUDGET' | 'FASTEST' | 'CODING'

interface ModelSelectorProps {
  models: Model[]
  modelId: string
  setModelId: (id: string) => void
  autoMode: boolean
  setAutoMode: (auto: boolean) => void
  routingProfile: RoutingProfile
  setRoutingProfile: (profile: RoutingProfile) => void
  replyTokens: number
  setReplyTokens: (tokens: number) => void
  modelReplyLimit: number
  selectedNeedsConsent: boolean
  trainingConsent: boolean
  setTrainingConsent: (consent: boolean) => void
  budgetAmount: string
  setBudgetAmount: (amount: string) => void
  budgetCurrency: string
  setBudgetCurrency: (currency: string) => void
  busy: boolean
  recommending: boolean
  hasImages: boolean
}

export function ModelSelector({
  models,
  modelId,
  setModelId,
  autoMode,
  setAutoMode,
  routingProfile,
  setRoutingProfile,
  replyTokens,
  setReplyTokens,
  modelReplyLimit,
  selectedNeedsConsent,
  trainingConsent,
  setTrainingConsent,
  budgetAmount,
  setBudgetAmount,
  budgetCurrency,
  setBudgetCurrency,
  busy,
  recommending,
  hasImages,
}: ModelSelectorProps) {
  const selectedModel = models.find((model) => model.id === modelId)

  return (
    <div className="border-b border-border bg-sidebar px-4 py-3 sm:px-7">
      <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-text-secondary">
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={autoMode}
            onChange={(event) => {
              setAutoMode(event.target.checked)
            }}
            disabled={busy || recommending || selectedNeedsConsent || hasImages}
            className="rounded border-border text-primary focus:ring-primary"
          />
          Auto mode
        </label>

        <label className="flex items-center gap-2">
          Preferred model
          <select
            className="input max-w-sm"
            value={modelId}
            onChange={(event) => {
              setModelId(event.target.value)
              setTrainingConsent(false)
              if (requiresTrainingConsent(
                models.find((m) => m.id === event.target.value)?.provider.key ?? '',
                models.find((m) => m.id === event.target.value)?.providerModelId ?? ''
              )) {
                setAutoMode(false)
              }
            }}
            disabled={busy || recommending}
          >
            {!modelId && <option value="" disabled>No verified flagship model available</option>}
            {models.map((model) => (
              <option key={model.id} value={model.id}>
                {model.provider.name} · {model.displayName}
              </option>
            ))}
            <optgroup label="Selected flagship models · verification required">
              {PROVIDER_LINEUP.filter((provider) => !models.some((model) => model.provider.key === provider.key)).map((provider) => (
                <option key={provider.key} disabled value={`unavailable:${provider.key}`}>
                  {provider.label} · No available models
                </option>
              ))}
            </optgroup>
          </select>
        </label>

        <label className="flex items-center gap-2">
          Reply length
          <select
            className="input w-auto"
            value={Math.min(replyTokens, modelReplyLimit)}
            disabled={busy || recommending}
            onChange={(event) => setReplyTokens(Number(event.target.value))}
          >
            {[...new Set([2048, 8192, 16384, modelReplyLimit])]
              .filter((limit) => limit <= modelReplyLimit)
              .sort((a, b) => a - b)
              .map((limit) => (
                <option key={limit} value={limit}>
                  {limit === modelReplyLimit ? 'Model maximum' : limit === 2048 ? 'Brief' : limit === 8192 ? 'Detailed' : 'Long'} · {limit.toLocaleString()} tokens
                </option>
              ))}
          </select>
        </label>

        {selectedModel && (
          <span className="text-[10px]">
            Context: {selectedModel.contextWindow?.toLocaleString() ?? 'unknown'} tokens · Output cap: {modelReplyLimit.toLocaleString()} tokens
          </span>
        )}

        {selectedNeedsConsent && (
          <label className="flex w-full max-w-3xl items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs leading-5 text-amber-900 dark:text-amber-200">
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

        <details className="text-sm w-full">
          <summary className="cursor-pointer text-primary hover:underline">Connect more models</summary>
          <p className="mt-2 text-text-secondary text-xs">
            The owner must connect the provider in the admin dashboard and verify each model.
          </p>
          <Link href="/admin" className="mt-2 inline-block underline text-xs">Open owner provider setup</Link>
        </details>

        {autoMode && (
          <div className="flex flex-wrap items-center gap-4 w-full pt-2 border-t border-border">
            <label className="flex items-center gap-2">
              Routing profile
              <select
                className="input"
                value={routingProfile}
                onChange={(event) => setRoutingProfile(event.target.value as RoutingProfile)}
                disabled={busy || recommending}
              >
                <option value="BALANCED">Balanced</option>
                <option value="INTELLIGENCE">Maximum intelligence</option>
                <option value="BUDGET">Budget friendly</option>
                <option value="FASTEST">Fastest</option>
                <option value="CODING">Coding specialist</option>
              </select>
            </label>

            <label className="flex items-center gap-2">
              Max estimated cost
              <input
                className="input w-28"
                inputMode="decimal"
                value={budgetAmount}
                onChange={(event) => setBudgetAmount(event.target.value)}
                placeholder="Optional"
                disabled={busy || recommending}
              />
              <select
                className="input w-20"
                aria-label="Budget currency"
                value={budgetCurrency}
                onChange={(event) => setBudgetCurrency(event.target.value)}
                disabled={busy || recommending}
              >
                {[...new Set(models.map((model) => model.provider.costCurrency))].map((currency) => (
                  <option key={currency} value={currency}>{currency}</option>
                ))}
              </select>
            </label>
          </div>
        )}
      </div>
    </div>
  )
}
