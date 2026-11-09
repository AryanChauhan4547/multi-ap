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
    <section className="rounded-2xl border border-[var(--border)] bg-[var(--sidebar)] p-6">
      <h2 className="text-lg font-semibold">Guest access settings</h2>
      <p className="mt-2 text-sm text-[var(--text-secondary)]">Control anonymous chat, temporary history and spending. Activation requires signed trusted ingress and operational, priced streaming models. Provider quotas still apply.</p>
      {notice && <p role="status" className="mt-3 text-sm">{notice}</p>}
      {loading ? <p className="mt-4 text-sm">Loading guest settings…</p> : loaded ? <form className="mt-4 space-y-4" onSubmit={save}>
        <fieldset disabled={saving} className="grid gap-4 sm:grid-cols-2">
          <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={policy.enabled} onChange={(event) => setPolicy({ ...policy, enabled: event.target.checked })} />Enable Guest Mode</label>
          {limits.map(([key, label, max]) => <label key={key} className="text-sm">{label}<input className="input mt-1" type="number" min={1} max={max} step={1} required value={policy[key]} onChange={(event) => setPolicy({ ...policy, [key]: Number(event.target.value) })} /></label>)}
          <label className="text-sm">Daily anonymous spending cap (USD)<input className="input mt-1" required inputMode="decimal" value={policy.dailySpendLimitUsd} onChange={(event) => setPolicy({ ...policy, dailySpendLimitUsd: event.target.value })} /></label>
          <div className="space-y-2 text-sm sm:col-span-2"><p>Choose guest models from the operational registry. Activation also checks pricing, context and provider configuration.</p>{choices.map((model) => <label key={model.id} className="flex items-start gap-2"><input type="checkbox" checked={models.split(/\n|,/).map((id) => id.trim()).includes(model.id)} onChange={(event) => { const ids = models.split(/\n|,/).map((id) => id.trim()).filter(Boolean); setModels((event.target.checked ? [...new Set([...ids, model.id])] : ids.filter((id) => id !== model.id)).join('\n')) }} /><span>{model.provider.name} · {model.displayName}</span></label>)}</div>
          <label className="text-sm sm:col-span-2">Allowed model registry IDs, one per line<textarea className="input mt-1" rows={3} maxLength={2600} value={models} onChange={(event) => setModels(event.target.value)} /></label>
        </fieldset>
        <button className="btn-primary" disabled={saving}>{saving ? 'Saving…' : 'Save guest settings'}</button>
      </form> : <p className="mt-4 text-sm">Reload this page to retry loading settings.</p>}
    </section>
  )
}
