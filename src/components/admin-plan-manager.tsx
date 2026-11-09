'use client'

import { FormEvent, useState } from 'react'
import { useRouter } from 'next/navigation'

type Plan = {
  id: string
  key: string
  name: string
  description: string | null
  monthlyPriceMinor: number | null
  yearlyPriceMinor: number | null
  currency: string
  trialDays: number
  monthlyTokenAllowance: string | null
  isActive: boolean
  features: string[]
  modelIds: string[]
}

type ModelOption = { key: string; name: string }

function newPlan(): Plan {
  return {
    id: '', key: '', name: '', description: '', monthlyPriceMinor: null, yearlyPriceMinor: null,
    currency: 'INR', trialDays: 0, monthlyTokenAllowance: null, isActive: true,
    features: [], modelIds: [],
  }
}

function nullableInteger(value: string): number | null {
  if (!value.trim()) return null
  const parsed = Number(value)
  return Number.isSafeInteger(parsed) ? parsed : Number.NaN
}

function PlanEditor({ plan, models, create = false }: { plan: Plan; models: ModelOption[]; create?: boolean }) {
  const router = useRouter()
  const [draft, setDraft] = useState(plan)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  function toggleFeature(feature: 'chat' | 'compare') {
    setDraft((current) => ({
      ...current,
      features: current.features.includes(feature)
        ? current.features.filter((value) => value !== feature)
        : [...current.features, feature],
    }))
  }

  function toggleModel(modelId: string) {
    setDraft((current) => ({
      ...current,
      modelIds: current.modelIds.includes(modelId)
        ? current.modelIds.filter((value) => value !== modelId)
        : [...current.modelIds, modelId],
    }))
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setMessage('')
    const monthlyPriceMinor = nullableInteger(String(draft.monthlyPriceMinor ?? ''))
    const yearlyPriceMinor = nullableInteger(String(draft.yearlyPriceMinor ?? ''))
    if ((monthlyPriceMinor !== null && !Number.isSafeInteger(monthlyPriceMinor)) || (yearlyPriceMinor !== null && !Number.isSafeInteger(yearlyPriceMinor))) {
      setMessage('Enter whole-number prices in minor currency units, such as paise.')
      setBusy(false)
      return
    }

    try {
      const response = await fetch(create ? '/api/admin/plans' : `/api/admin/plans/${plan.id}`, {
        method: create ? 'POST' : 'PATCH',
        headers: { 'content-type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({
          key: draft.key,
          name: draft.name,
          description: draft.description || null,
          monthlyPriceMinor,
          yearlyPriceMinor,
          currency: draft.currency.toUpperCase(),
          trialDays: Number(draft.trialDays),
          monthlyTokenAllowance: draft.monthlyTokenAllowance?.trim() || null,
          isActive: draft.isActive,
          featureEntitlements: { features: draft.features, modelIds: draft.modelIds },
        }),
      })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error || 'Could not save the subscription plan.')
      setMessage('Plan saved. Its limits and access rules are now enforced server-side.')
      router.refresh()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not save the subscription plan.')
    } finally {
      setBusy(false)
    }
  }

  const fieldClass = 'input mt-1.5'
  return (
    <form onSubmit={save} className="rounded-2xl border border-[var(--border)] bg-[var(--sidebar)] p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h3 className="font-semibold">{create ? 'Create plan' : draft.name || draft.key}</h3><p className="mt-1 text-xs text-[var(--text-secondary)]">{create ? 'New plan' : `Key: ${draft.key}`}</p></div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.isActive} onChange={(event) => setDraft({ ...draft, isActive: event.target.checked })} /> Published and active</label>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {create && <label className="text-sm font-medium">Plan key
          <input required pattern="[a-z0-9]+(?:-[a-z0-9]+)*" minLength={2} maxLength={64} className={fieldClass} value={draft.key} onChange={(event) => setDraft({ ...draft, key: event.target.value.toLowerCase() })} placeholder="starter" />
        </label>}
        <label className="text-sm font-medium">Plan name
          <input required maxLength={80} className={fieldClass} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
        </label>
        <label className="text-sm font-medium sm:col-span-2">Description
          <textarea maxLength={500} rows={2} className={fieldClass} value={draft.description ?? ''} onChange={(event) => setDraft({ ...draft, description: event.target.value })} />
        </label>
        <label className="text-sm font-medium">Monthly price (minor currency units)
          <input type="number" min={0} step={1} className={fieldClass} value={draft.monthlyPriceMinor ?? ''} onChange={(event) => setDraft({ ...draft, monthlyPriceMinor: event.target.value === '' ? null : Number(event.target.value) })} placeholder="Optional" />
        </label>
        <label className="text-sm font-medium">Yearly price (minor currency units)
          <input type="number" min={0} step={1} className={fieldClass} value={draft.yearlyPriceMinor ?? ''} onChange={(event) => setDraft({ ...draft, yearlyPriceMinor: event.target.value === '' ? null : Number(event.target.value) })} placeholder="Optional" />
        </label>
        <label className="text-sm font-medium">Currency
          <input required minLength={3} maxLength={3} pattern="[A-Za-z]{3}" className={fieldClass} value={draft.currency} onChange={(event) => setDraft({ ...draft, currency: event.target.value.toUpperCase() })} />
        </label>
        <label className="text-sm font-medium">Trial duration (days)
          <input type="number" min={0} max={90} step={1} required className={fieldClass} value={draft.trialDays} onChange={(event) => setDraft({ ...draft, trialDays: Number(event.target.value) })} />
        </label>
        <label className="text-sm font-medium">Monthly token allowance
          <input inputMode="numeric" pattern="[0-9]*" maxLength={20} className={fieldClass} value={draft.monthlyTokenAllowance ?? ''} onChange={(event) => setDraft({ ...draft, monthlyTokenAllowance: event.target.value || null })} placeholder="Blank means unlimited" />
        </label>
      </div>

      <fieldset className="mt-5">
        <legend className="text-sm font-semibold">Feature access</legend>
        <div className="mt-2 flex flex-wrap gap-4">
          {(['chat', 'compare'] as const).map((feature) => <label key={feature} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.features.includes(feature)} onChange={() => toggleFeature(feature)} />{feature === 'chat' ? 'AI chat' : 'Model comparison'}</label>)}
        </div>
      </fieldset>

      <fieldset className="mt-5">
        <legend className="text-sm font-semibold">Operational models included</legend>
        {models.length ? <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {models.map((model) => <label key={model.key} className="flex items-start gap-2 text-sm"><input className="mt-1" type="checkbox" checked={draft.modelIds.includes(model.key)} onChange={() => toggleModel(model.key)} /><span>{model.name}<span className="block text-xs text-[var(--text-secondary)]">{model.key}</span></span></label>)}
        </div> : <p className="mt-2 text-sm text-[var(--text-secondary)]">No operational models are registered. Verify a real provider model before adding model entitlements.</p>}
      </fieldset>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button className="btn-primary" type="submit" disabled={busy}>{busy ? 'Saving…' : create ? 'Create plan' : 'Save plan'}</button>
        {message && <p role="status" className="text-sm text-[var(--text-secondary)]">{message}</p>}
      </div>
    </form>
  )
}

export default function AdminPlanManager({ plans, models }: { plans: Plan[]; models: ModelOption[] }) {
  return (
    <div className="mt-8 space-y-4">
      <div><h2 className="text-xl font-semibold">Plans and entitlements</h2><p className="mt-1 text-sm text-[var(--text-secondary)]">Changes are audited and enforced by server routes. Prices are stored in minor currency units; checkout is not connected.</p></div>
      {plans.map((plan) => <PlanEditor key={plan.id} plan={plan} models={models} />)}
      <PlanEditor plan={newPlan()} models={models} create />
    </div>
  )
}
