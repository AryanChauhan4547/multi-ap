'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { DEFAULT_GUEST_POLICY, type GuestPolicy } from '@/lib/guest-policy'

const limits = [
  ['requestsPerSession', 'Requests per session', 100],
  ['dailyRequestsPerIp', 'Daily requests per network address', 1000],
  ['maxInputTokens', 'Input token limit', 8000],
  ['maxOutputTokens', 'Output token limit', 2048],
  ['concurrentRequests', 'Concurrent requests per session', 2],
  ['sessionHours', 'Session lifetime in hours', 24],
] as const

export default function AdminGuestPolicy() {
  const [policy, setPolicy] = useState<GuestPolicy>({ ...DEFAULT_GUEST_POLICY })
  const [models, setModels] = useState('')
  const [choices, setChoices] = useState<Array<{ id: string; displayName: string; provider: { name: string } }>>([])
  const [loading, setLoading] = useState(true)
  const [loaded, setLoaded] = useState(false)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState('')
  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        const response = await fetch('/api/admin/guest-policy', { cache: 'no-store' })
        const result = await response.json()
        if (!response.ok) throw new Error(result.error || 'Guest settings could not be loaded.')
        if (!cancelled) { setPolicy(result.policy); setModels(result.policy.modelIds.join('\n')); setLoaded(true) }
        const modelResponse = await fetch('/api/models', { cache: 'no-store' })
        const modelResult = await modelResponse.json()
        if (!cancelled && modelResponse.ok) setChoices(modelResult.models)
      } catch (error) {
        if (!cancelled) setNotice(error instanceof Error ? error.message : 'Guest settings could not be loaded.')
      } finally { if (!cancelled) setLoading(false) }
    }
    void load()
    return () => { cancelled = true }
  }, [])
  async function save(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    setNotice('')
    try {
      const response = await fetch('/api/admin/guest-policy', {
        method: 'PUT', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...policy, modelIds: models.split(/\n|,/).map((id) => id.trim()).filter(Boolean) }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Guest settings could not be saved.')
      setPolicy(result.policy)
      setModels(result.policy.modelIds.join('\n'))
      setNotice(result.policy.enabled ? 'Guest access enabled with server-side usage and spending limits.' : 'Guest settings saved. Anonymous generation is disabled.')
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Guest settings could not be saved.') }
    finally { setSaving(false) }
  }
  return (
    <section data-motion-id="MOTION-000342" className="ds-panel omni-section-settle p-5">
      <h2 className="text-lg font-semibold text-[var(--omni-text)]">Guest access settings</h2>
      <p className="mt-2 text-sm text-[var(--omni-text-muted)]">Control anonymous chat, temporary history and spending. Activation requires signed trusted ingress and operational, priced streaming models. Provider quotas still apply.</p>
      {notice && (
        <p role="status" className="mt-3 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)] px-3.5 py-2.5 text-sm text-[var(--omni-text)]">
          {notice}
        </p>
      )}
      {loading ? (
        <p className="mt-4 text-sm text-[var(--omni-text-muted)]">Loading guest settings…</p>
      ) : loaded ? (
        <form className="mt-4 space-y-4" onSubmit={save}>
          <fieldset disabled={saving} className="grid gap-4 sm:grid-cols-2">
            <label className="flex items-center gap-2 text-sm font-medium text-[var(--omni-text)] sm:col-span-2">
              <input
                type="checkbox"
                checked={policy.enabled}
                onChange={(event) => setPolicy({ ...policy, enabled: event.target.checked })}
                className="accent-[var(--omni-accent-solid)]"
              />
              Enable Guest Mode
            </label>
            {limits.map(([key, label, max]) => (
              <label key={key} className="text-sm font-medium text-[var(--omni-text)]">
                {label}
                <input
                  className="omni-input mt-1.5"
                  type="number"
                  min={1}
                  max={max}
                  step={1}
                  required
                  value={policy[key]}
                  onChange={(event) => setPolicy({ ...policy, [key]: Number(event.target.value) })}
                />
              </label>
            ))}
            <label className="text-sm font-medium text-[var(--omni-text)]">
              Daily anonymous spending cap (USD)
              <input
                className="omni-input mt-1.5"
                required
                inputMode="decimal"
                value={policy.dailySpendLimitUsd}
                onChange={(event) => setPolicy({ ...policy, dailySpendLimitUsd: event.target.value })}
              />
            </label>
            <div className="space-y-2 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)] p-4 text-sm sm:col-span-2">
              <p className="text-xs text-[var(--omni-text-muted)]">
                Choose guest models from the operational registry. Activation also checks pricing, context and provider configuration.
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                {choices.map((model) => (
                  <label key={model.id} className="flex items-start gap-2 text-sm text-[var(--omni-text)]">
                    <input
                      type="checkbox"
                      checked={models.split(/\n|,/).map((id) => id.trim()).includes(model.id)}
                      onChange={(event) => {
                        const ids = models.split(/\n|,/).map((id) => id.trim()).filter(Boolean)
                        setModels((event.target.checked ? [...new Set([...ids, model.id])] : ids.filter((id) => id !== model.id)).join('\n'))
                      }}
                      className="mt-1 accent-[var(--omni-accent-solid)]"
                    />
                    <span>{model.provider.name} · {model.displayName}</span>
                  </label>
                ))}
              </div>
            </div>
            <label className="text-sm font-medium text-[var(--omni-text)] sm:col-span-2">
              Allowed model registry IDs, one per line
              <textarea
                className="omni-input mt-1.5 font-mono text-xs"
                rows={3}
                maxLength={2600}
                value={models}
                onChange={(event) => setModels(event.target.value)}
              />
            </label>
          </fieldset>
          <button className="omni-btn-primary" disabled={saving}>
            {saving ? 'Saving…' : 'Save guest settings'}
          </button>
        </form>
      ) : (
        <p className="mt-4 text-sm text-[var(--omni-text-muted)]">Reload this page to retry loading settings.</p>
      )}
    </section>
  )
}
