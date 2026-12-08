'use client'

import { FormEvent, useState } from 'react'
import type { TextProviderKey } from '@/lib/providers/types'
import { providerErrorMessage } from '@/lib/provider-error-message'
import { MODEL_LINEUP, isAllowedChatModel } from '@/lib/flagship-models'

export default function ProviderVerificationForm({
  providerKey,
  providerName,
}: {
  providerKey: TextProviderKey
  providerName: string
}) {
  const [modelId, setModelId] = useState<string>(MODEL_LINEUP.find((model) => model.key === providerKey)?.modelId ?? '')
  const [result, setResult] = useState('')
  const [busy, setBusy] = useState(false)
  const [loadingModels, setLoadingModels] = useState(false)
  const [models, setModels] = useState<{ id: string; displayName: string }[]>([])
  const [displayName, setDisplayName] = useState('')

  async function loadModels() {
    setLoadingModels(true)
    setResult('')
    try {
      const response = await fetch(`/api/admin/providers/${providerKey}/models`, { cache: 'no-store' })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error || 'Could not load provider models.')
      setModels(body.models.filter((model: { id: string }) => isAllowedChatModel(providerKey, model.id)))
      setResult(body.models.length
        ? `Loaded ${body.models.length} models${body.truncated ? ' (first 500 shown)' : ''}. Choose one, then run a real generation test.`
        : 'No models were returned for this credential.')
    } catch (error) {
      setResult(providerErrorMessage(error instanceof Error ? error.message : 'Could not load provider models.'))
    } finally {
      setLoadingModels(false)
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setResult('')
    try {
      const response = await fetch(`/api/admin/providers/${providerKey}/verify`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ modelId, ...(displayName ? { displayName } : {}) }),
      })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error || 'Verification failed.')
      setResult(`${body.modelId} is operational. A real streamed generation succeeded at ${new Date(body.verifiedAt).toLocaleString()}.`)
    } catch (error) {
      setResult(providerErrorMessage(error instanceof Error ? error.message : 'Verification failed.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} data-motion-id="MOTION-000307" className="omni-section-settle mt-5 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
      <label className="flex-1 text-sm font-medium text-[var(--omni-text)]">{providerName} model identifier
        <input className="omni-input mt-1.5" required maxLength={128} value={modelId} onChange={(event) => { setModelId(event.target.value); setDisplayName('') }} placeholder="Enter a model identifier enabled for this API key" />
      </label>
      <button className="omni-btn-secondary self-end" type="button" onClick={loadModels} disabled={loadingModels || busy}>{loadingModels ? 'Loading...' : 'Load available models'}</button>
      <button className="omni-btn-primary self-end" type="submit" disabled={busy}>{busy ? 'Verifying…' : 'Run real generation test'}</button>
      {models.length > 0 && <label className="w-full text-sm font-medium text-[var(--omni-text)]">Available models
        <select className="omni-input mt-1.5" value="" onChange={(event) => {
          const selected = models.find((model) => model.id === event.target.value)
          if (selected) {
            setModelId(selected.id)
            setDisplayName(selected.displayName)
          }
        }}>
          <option value="" disabled>Choose a model to fill the identifier</option>
          {models.map((model) => <option key={model.id} value={model.id}>{model.displayName} ({model.id})</option>)}
        </select>
      </label>}
      {result && <p role="status" className="w-full text-sm text-[var(--omni-text-muted)] sm:basis-full">{result}</p>}
      {result.startsWith('OpenAI API credit') && <a className="text-sm text-[var(--omni-accent)] underline sm:basis-full" href="https://platform.openai.com/settings/organization/billing/overview" target="_blank" rel="noopener noreferrer">Open OpenAI API billing</a>}
      {result.startsWith('Google blocked generation') && <a className="text-sm text-[var(--omni-accent)] underline sm:basis-full" href="https://ai.google.dev/gemini-api/docs/rate-limits" target="_blank" rel="noopener noreferrer">Check Gemini quotas and rate limits</a>}
    </form>
  )
}
