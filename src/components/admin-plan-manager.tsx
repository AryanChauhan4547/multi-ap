'use client'

import { FormEvent, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Check, Lock, Plus, Save } from 'lucide-react'
import { AdminNoticeBanner, AdminPanelCard, StatusBadge } from '@/components/admin/admin-ui'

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
    id: '',
    key: '',
    name: '',
    description: '',
    monthlyPriceMinor: null,
    yearlyPriceMinor: null,
    currency: 'INR',
    trialDays: 0,
    monthlyTokenAllowance: null,
    isActive: true,
    features: [],
    modelIds: [],
  }
}

function nullableInteger(value: string): number | null {
  if (!value.trim()) return null
  const parsed = Number(value)
  return Number.isSafeInteger(parsed) ? parsed : Number.NaN
}

function formatMinorPrice(minor: number | null, currency: string): string {
  if (minor === null) return '—'
  return `${currency} ${(minor / 100).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

function PlanEditor({ plan, models, create = false }: { plan: Plan; models: ModelOption[]; create?: boolean }) {
  const router = useRouter()
  const [draft, setDraft] = useState(plan)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)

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
    setNotice(null)
    const monthlyPriceMinor = nullableInteger(String(draft.monthlyPriceMinor ?? ''))
    const yearlyPriceMinor = nullableInteger(String(draft.yearlyPriceMinor ?? ''))
    if (
      (monthlyPriceMinor !== null && !Number.isSafeInteger(monthlyPriceMinor)) ||
      (yearlyPriceMinor !== null && !Number.isSafeInteger(yearlyPriceMinor))
    ) {
      setNotice({
        tone: 'error',
        text: 'Enter whole-number prices in minor currency units, such as paise or cents.',
      })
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
      setNotice({
        tone: 'success',
        text: create ? 'Plan created and enforced server-side.' : 'Plan saved. Limits and access rules are now enforced server-side.',
      })
      if (create) {
        setDraft(newPlan())
      }
      router.refresh()
    } catch (error) {
      setNotice({
        tone: 'error',
        text: error instanceof Error ? error.message : 'Could not save the subscription plan.',
      })
    } finally {
      setBusy(false)
    }
  }

  const fieldClass = 'omni-input mt-1.5 w-full rounded-xl px-3 py-2 text-sm'

  return (
    <form onSubmit={save} data-motion-id="MOTION-000343" className="ds-panel omni-section-settle p-5">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--omni-border)] pb-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h3 className="text-base font-semibold text-[var(--omni-text)]">
              {create ? 'Create new plan' : draft.name || draft.key}
            </h3>
            {!create && (
              <StatusBadge tone={draft.isActive ? 'success' : 'neutral'} dot>
                {draft.isActive ? 'Active' : 'Inactive'}
              </StatusBadge>
            )}
          </div>
          <p className="mt-1 font-mono text-xs text-[var(--omni-text-muted)]">
            {create ? 'New subscription tier' : `key: ${draft.key}`}
          </p>
        </div>
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)] px-3 py-1.5 text-xs font-medium text-[var(--omni-text)]">
          <input
            type="checkbox"
            checked={draft.isActive}
            onChange={(event) => setDraft({ ...draft, isActive: event.target.checked })}
            className="h-3.5 w-3.5 accent-[var(--omni-accent)]"
          />
          Published and active
        </label>
      </div>

      {notice && (
        <div className="mt-4">
          <AdminNoticeBanner tone={notice.tone} message={notice.text} onDismiss={() => setNotice(null)} />
        </div>
      )}

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        {create && (
          <label className="text-xs font-medium text-[var(--omni-text-muted)]">
            Plan key
            <input
              required
              pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
              minLength={2}
              maxLength={64}
              className={`${fieldClass} font-mono`}
              value={draft.key}
              onChange={(event) => setDraft({ ...draft, key: event.target.value.toLowerCase() })}
              placeholder="starter"
            />
          </label>
        )}
        <label className="text-xs font-medium text-[var(--omni-text-muted)]">
          Plan name
          <input
            required
            maxLength={80}
            className={fieldClass}
            value={draft.name}
            onChange={(event) => setDraft({ ...draft, name: event.target.value })}
          />
        </label>
        <label className="text-xs font-medium text-[var(--omni-text-muted)] sm:col-span-2">
          Description
          <textarea
            maxLength={500}
            rows={2}
            className={fieldClass}
            value={draft.description ?? ''}
            onChange={(event) => setDraft({ ...draft, description: event.target.value })}
          />
        </label>
        <label className="text-xs font-medium text-[var(--omni-text-muted)]">
          Monthly price (minor units)
          <input
            type="number"
            min={0}
            step={1}
            className={fieldClass}
            value={draft.monthlyPriceMinor ?? ''}
            onChange={(event) =>
              setDraft({ ...draft, monthlyPriceMinor: event.target.value === '' ? null : Number(event.target.value) })
            }
            placeholder="Optional"
          />
        </label>
        <label className="text-xs font-medium text-[var(--omni-text-muted)]">
          Yearly price (minor units)
          <input
            type="number"
            min={0}
            step={1}
            className={fieldClass}
            value={draft.yearlyPriceMinor ?? ''}
            onChange={(event) =>
              setDraft({ ...draft, yearlyPriceMinor: event.target.value === '' ? null : Number(event.target.value) })
            }
            placeholder="Optional"
          />
        </label>
        <label className="text-xs font-medium text-[var(--omni-text-muted)]">
          Currency (ISO 4217)
          <input
            required
            minLength={3}
            maxLength={3}
            pattern="[A-Za-z]{3}"
            className={`${fieldClass} font-mono uppercase`}
            value={draft.currency}
            onChange={(event) => setDraft({ ...draft, currency: event.target.value.toUpperCase() })}
          />
        </label>
        <label className="text-xs font-medium text-[var(--omni-text-muted)]">
          Trial duration (days)
          <input
            type="number"
            min={0}
            max={90}
            step={1}
            required
            className={fieldClass}
            value={draft.trialDays}
            onChange={(event) => setDraft({ ...draft, trialDays: Number(event.target.value) })}
          />
        </label>
        <label className="text-xs font-medium text-[var(--omni-text-muted)] sm:col-span-2">
          Monthly token allowance
          <input
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={20}
            className={`${fieldClass} font-mono`}
            value={draft.monthlyTokenAllowance ?? ''}
            onChange={(event) => setDraft({ ...draft, monthlyTokenAllowance: event.target.value || null })}
            placeholder="Leave blank for unlimited"
          />
        </label>
      </div>

      <fieldset className="mt-5 border-t border-[var(--omni-border)] pt-4">
        <legend className="text-xs font-semibold uppercase tracking-wider text-[var(--omni-text-muted)]">
          Feature access
        </legend>
        <div className="mt-2.5 flex flex-wrap gap-3">
          {(['chat', 'compare'] as const).map((feature) => {
            const active = draft.features.includes(feature)
            return (
              <label
                key={feature}
                className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
                  active
                    ? 'border-[var(--omni-accent)] bg-[var(--omni-accent-soft)] text-[var(--omni-text)]'
                    : 'border-[var(--omni-border)] bg-[var(--omni-surface-2)] text-[var(--omni-text-muted)]'
                }`}
              >
                <input
                  type="checkbox"
                  checked={active}
                  onChange={() => toggleFeature(feature)}
                  className="h-3.5 w-3.5 accent-[var(--omni-accent)]"
                />
                {feature === 'chat' ? 'AI chat' : 'Model comparison'}
              </label>
            )
          })}
        </div>
      </fieldset>

      <fieldset className="mt-5 border-t border-[var(--omni-border)] pt-4">
        <legend className="text-xs font-semibold uppercase tracking-wider text-[var(--omni-text-muted)]">
          Operational models included ({draft.modelIds.length} selected)
        </legend>
        {models.length ? (
          <div className="mt-2.5 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {models.map((model) => {
              const selected = draft.modelIds.includes(model.key)
              return (
                <label
                  key={model.key}
                  className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-2.5 text-xs transition-colors ${
                    selected
                      ? 'border-[var(--omni-accent)] bg-[var(--omni-accent-soft)]'
                      : 'border-[var(--omni-border)] bg-[var(--omni-surface-2)] hover:border-[var(--omni-border-strong)]'
                  }`}
                >
                  <input
                    className="mt-0.5 h-3.5 w-3.5 accent-[var(--omni-accent)]"
                    type="checkbox"
                    checked={selected}
                    onChange={() => toggleModel(model.key)}
                  />
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-[var(--omni-text)]">{model.name}</span>
                    <span className="block truncate font-mono text-[11px] text-[var(--omni-text-muted)]">
                      {model.key}
                    </span>
                  </span>
                </label>
              )
            })}
          </div>
        ) : (
          <p className="mt-2 text-xs text-[var(--omni-text-muted)]">
            No operational models are registered. Verify a real provider model before adding model entitlements.
          </p>
        )}
      </fieldset>

      <div className="mt-5 flex flex-wrap items-center justify-end gap-3 border-t border-[var(--omni-border)] pt-4">
        <button className="omni-btn-primary text-xs" type="submit" disabled={busy}>
          {create ? <Plus className="h-3.5 w-3.5" /> : <Save className="h-3.5 w-3.5" />}
          {busy ? 'Saving…' : create ? 'Create plan' : 'Save changes'}
        </button>
      </div>
    </form>
  )
}

export default function AdminPlanManager({
  plans,
  models,
  canWrite = false,
}: {
  plans: Plan[]
  models: ModelOption[]
  canWrite?: boolean
}) {
  if (!canWrite) {
    return (
      <div className="space-y-4">
        <div className="flex items-center gap-2 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)] px-4 py-3 text-xs text-[var(--omni-text-muted)]">
          <Lock className="h-3.5 w-3.5 shrink-0 text-[var(--omni-accent)]" />
          <span>Read-only view. Plan creation and editing are restricted to the Super Admin Owner.</span>
        </div>

        <AdminPanelCard
          title="Subscription Plans"
          description={`${plans.length} configured tiers. Limits and entitlements are enforced server-side.`}
        >
          {plans.length === 0 ? (
            <p className="py-6 text-center text-xs text-[var(--omni-text-muted)]">No subscription plans configured.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="border-b border-[var(--omni-border)] text-left text-xs text-[var(--omni-text-muted)]">
                    <th className="pb-2.5 pr-4 font-medium">Plan</th>
                    <th className="pb-2.5 pr-4 font-medium">Monthly</th>
                    <th className="pb-2.5 pr-4 font-medium">Yearly</th>
                    <th className="pb-2.5 pr-4 font-medium">Trial</th>
                    <th className="pb-2.5 pr-4 font-medium">Token Allowance</th>
                    <th className="pb-2.5 pr-4 font-medium">Entitlements</th>
                    <th className="pb-2.5 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--omni-border)]">
                  {plans.map((plan) => (
                    <tr key={plan.id}>
                      <td className="py-3 pr-4">
                        <div className="font-medium text-[var(--omni-text)]">{plan.name}</div>
                        <div className="font-mono text-xs text-[var(--omni-text-muted)]">{plan.key}</div>
                      </td>
                      <td className="py-3 pr-4 font-mono text-xs tabular-nums text-[var(--omni-text)]">
                        {formatMinorPrice(plan.monthlyPriceMinor, plan.currency)}
                      </td>
                      <td className="py-3 pr-4 font-mono text-xs tabular-nums text-[var(--omni-text)]">
                        {formatMinorPrice(plan.yearlyPriceMinor, plan.currency)}
                      </td>
                      <td className="py-3 pr-4 text-xs tabular-nums text-[var(--omni-text-muted)]">
                        {plan.trialDays}d
                      </td>
                      <td className="py-3 pr-4 font-mono text-xs tabular-nums text-[var(--omni-text-muted)]">
                        {plan.monthlyTokenAllowance ? Number(plan.monthlyTokenAllowance).toLocaleString() : 'Unlimited'}
                      </td>
                      <td className="py-3 pr-4 text-xs text-[var(--omni-text-muted)]">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {plan.features.map((f) => (
                            <span key={f} className="omni-badge inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px]">
                              <Check className="h-2.5 w-2.5 text-[var(--omni-success)]" />
                              {f}
                            </span>
                          ))}
                          <span className="text-[11px]">{plan.modelIds.length} models</span>
                        </div>
                      </td>
                      <td className="py-3">
                        <StatusBadge tone={plan.isActive ? 'success' : 'neutral'} dot>
                          {plan.isActive ? 'Active' : 'Inactive'}
                        </StatusBadge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </AdminPanelCard>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-base font-semibold text-[var(--omni-text)]">Plans &amp; Entitlements</h2>
        <p className="mt-1 text-xs text-[var(--omni-text-muted)]">
          Changes are audited and enforced by server routes. Prices are stored in minor currency units.
        </p>
      </div>
      {plans.map((plan) => (
        <PlanEditor key={plan.id} plan={plan} models={models} />
      ))}
      <PlanEditor plan={newPlan()} models={models} create />
    </div>
  )
}
