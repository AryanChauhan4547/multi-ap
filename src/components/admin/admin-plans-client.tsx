'use client'

import React, { FormEvent, useState } from 'react'
import { Plus, Tag, Trash2 } from 'lucide-react'
import AdminPlanManager from '@/components/admin-plan-manager'
import {
  AdminEmptyState,
  AdminNoticeBanner,
  AdminPageHeader,
  AdminPanelCard,
  StatusBadge,
} from './admin-ui'

type PlanValue = {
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

type CouponRow = {
  id: string
  code: string
  discountPercentage: number | null
  discountAmount: string | null
  expiresAt: string | null
  maxUses: number | null
  perUserLimit: number | null
  usedCount: number
  isActive: boolean
  subscriptionPlan: { id: string; key: string; name: string; currency: string } | null
}

export function AdminPlansClient({
  plans,
  models,
  initialCoupons,
  canWrite,
  isOwner = false,
}: {
  plans: PlanValue[]
  models: Array<{ key: string; name: string }>
  initialCoupons: CouponRow[]
  canWrite: boolean
  isOwner?: boolean
}) {
  const [tab, setTab] = useState<'plans' | 'coupons'>('plans')
  const [coupons, setCoupons] = useState<CouponRow[]>(initialCoupons)
  const [code, setCode] = useState('')
  const [discountType, setDiscountType] = useState<'percentage' | 'amount'>('percentage')
  const [discountValue, setDiscountValue] = useState('20')
  const [planId, setPlanId] = useState('')
  const [maxUses, setMaxUses] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)

  async function reloadCoupons() {
    const res = await fetch('/api/admin/coupons', { cache: 'no-store' })
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string }
      throw new Error(body.error || 'Could not reload coupons.')
    }
    const data = await res.json()
    setCoupons(data.coupons)
  }

  async function createCoupon(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setNotice(null)
    try {
      const res = await fetch('/api/admin/coupons', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          code: code.trim().toUpperCase(),
          ...(discountType === 'percentage'
            ? { discountPercentage: Number(discountValue) }
            : { discountAmount: discountValue.trim() }),
          ...(maxUses.trim() ? { maxUses: Number(maxUses) } : {}),
          ...(planId ? { subscriptionPlanId: planId } : {}),
        }),
      })
      const body = await res.json()
      if (!res.ok) throw new Error(body.error || 'Could not create coupon.')
      setCode('')
      await reloadCoupons()
      setNotice({ tone: 'success', text: `Coupon ${body.code} created.` })
    } catch (err) {
      setNotice({ tone: 'error', text: err instanceof Error ? err.message : 'Creation failed.' })
    } finally {
      setBusy(false)
    }
  }

  async function toggleCoupon(c: CouponRow) {
    setBusy(true)
    setNotice(null)
    try {
      const res = await fetch('/api/admin/coupons', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ couponId: c.id, isActive: !c.isActive }),
      })
      if (!res.ok) throw new Error('Could not update coupon.')
      await reloadCoupons()
    } catch (err) {
      setNotice({ tone: 'error', text: err instanceof Error ? err.message : 'Update failed.' })
    } finally {
      setBusy(false)
    }
  }

  async function deleteCoupon(c: CouponRow) {
    setBusy(true)
    setNotice(null)
    try {
      const res = await fetch(`/api/admin/coupons?id=${encodeURIComponent(c.id)}`, {
        method: 'DELETE',
      })
      if (!res.ok) throw new Error('Could not delete coupon.')
      await reloadCoupons()
      setNotice({ tone: 'success', text: `Deleted coupon ${c.code}.` })
    } catch (err) {
      setNotice({ tone: 'error', text: err instanceof Error ? err.message : 'Delete failed.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        eyebrow="Revenue & Pricing"
        title="Plans & Coupons"
        description="Configure subscription tiers, monthly token allowances, operational model entitlements, and promotional discount codes."
        actions={
          <div
            data-motion-id="MOTION-000330"
            className="omni-section-settle inline-flex rounded-xl border border-[var(--border)] bg-[var(--sidebar)] p-1"
          >
            <button
              type="button"
              onClick={() => setTab('plans')}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition-[background-color,color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97] ${
                tab === 'plans'
                  ? 'bg-[var(--primary)] text-white'
                  : 'text-[var(--text-secondary)] hover:text-[var(--foreground)]'
              }`}
            >
              Plans ({plans.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('coupons')}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition-[background-color,color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97] ${
                tab === 'coupons'
                  ? 'bg-[var(--primary)] text-white'
                  : 'text-[var(--text-secondary)] hover:text-[var(--foreground)]'
              }`}
            >
              Coupons ({coupons.length})
            </button>
          </div>
        }
      />

      {notice && (
        <AdminNoticeBanner tone={notice.tone} message={notice.text} onDismiss={() => setNotice(null)} />
      )}

      {tab === 'plans' ? (
        <div key="plans" data-motion-id="MOTION-000329" className="omni-card-stagger">
          <AdminPlanManager plans={plans} models={models} canWrite={isOwner} />
        </div>
      ) : (
        <div key="coupons" data-motion-id="MOTION-000329" className="omni-tab-enter space-y-6">
          {canWrite && (
            <AdminPanelCard title="Create Promo Coupon" description="Create percentage or fixed-amount discount codes.">
              <form onSubmit={createCoupon} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5 items-end">
                <label className="text-xs font-medium text-[var(--omni-text-muted)]">
                  Coupon Code
                  <input
                    required
                    minLength={2}
                    maxLength={40}
                    placeholder="LAUNCH25"
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                    className="omni-recessed-input mt-1.5 w-full rounded-xl px-3 py-2 text-sm font-mono uppercase"
                  />
                </label>
                <label className="text-xs font-medium text-[var(--omni-text-muted)]">
                  Discount Type
                  <select
                    value={discountType}
                    onChange={(e) => setDiscountType(e.target.value as 'percentage' | 'amount')}
                    className="omni-recessed-input mt-1.5 w-full rounded-xl px-3 py-2 text-sm"
                  >
                    <option value="percentage">Percentage (%)</option>
                    <option value="amount">Fixed Amount</option>
                  </select>
                </label>
                <label className="text-xs font-medium text-[var(--omni-text-muted)]">
                  {discountType === 'percentage' ? 'Percentage (1-100)' : 'Amount'}
                  <input
                    required
                    value={discountValue}
                    onChange={(e) => setDiscountValue(e.target.value)}
                    className="omni-recessed-input mt-1.5 w-full rounded-xl px-3 py-2 text-sm"
                  />
                </label>
                <label className="text-xs font-medium text-[var(--omni-text-muted)]">
                  Target Plan (Optional)
                  <select
                    value={planId}
                    onChange={(e) => setPlanId(e.target.value)}
                    className="omni-recessed-input mt-1.5 w-full rounded-xl px-3 py-2 text-sm"
                  >
                    <option value="">All plans</option>
                    {plans.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </label>
                <button type="submit" disabled={busy} className="ds-btn-primary inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 px-4 text-xs font-medium">
                  <Plus className="h-3.5 w-3.5" /> Create Coupon
                </button>
              </form>
            </AdminPanelCard>
          )}

          <AdminPanelCard title="Active & Archived Coupons" description="Manage existing promotional codes.">
            {coupons.length === 0 ? (
              <AdminEmptyState
                icon={<Tag className="h-5 w-5" />}
                title="No coupons created"
                description="Create a discount code above to offer promotional pricing."
              />
            ) : (
              <div className="overflow-x-auto rounded-xl border border-[var(--omni-border)]">
                <table className="min-w-full text-sm">
                  <thead>
                    <tr className="border-b border-[var(--omni-border)] bg-[var(--omni-surface-2)]/60 text-left text-[11px] font-semibold uppercase tracking-wider text-[var(--omni-text-subtle)]">
                      <th className="px-4 py-2.5">Code</th>
                      <th className="px-4 py-2.5">Discount</th>
                      <th className="px-4 py-2.5">Plan</th>
                      <th className="px-4 py-2.5">Usage</th>
                      <th className="px-4 py-2.5">Status</th>
                      {canWrite && <th className="px-4 py-2.5 text-right">Actions</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--omni-border)]">
                    {coupons.map((c) => (
                      <tr key={c.id} className="transition-colors hover:bg-[var(--omni-surface-2)]/50">
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-[var(--omni-text)]">{c.code}</td>
                        <td className="px-4 py-3 text-xs text-[var(--omni-text)]">
                          {c.discountPercentage !== null
                            ? `${c.discountPercentage}% off`
                            : `${c.discountAmount} ${c.subscriptionPlan?.currency ?? 'INR'}`}
                        </td>
                        <td className="px-4 py-3 text-xs text-[var(--omni-text-muted)]">
                          {c.subscriptionPlan?.name ?? 'All plans'}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs tabular-nums text-[var(--omni-text-muted)]">
                          {c.usedCount} / {c.maxUses ?? '∞'}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge tone={c.isActive ? 'success' : 'neutral'} dot>
                            {c.isActive ? 'Active' : 'Disabled'}
                          </StatusBadge>
                        </td>
                        {canWrite && (
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex gap-2">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void toggleCoupon(c)}
                                className="omni-btn-secondary !px-2.5 !py-1 !text-xs"
                              >
                                {c.isActive ? 'Disable' : 'Enable'}
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void deleteCoupon(c)}
                                className="rounded-lg border border-rose-500/30 p-1.5 text-rose-600 transition-colors hover:bg-rose-500/10 dark:text-rose-400"
                                aria-label={`Delete ${c.code}`}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </AdminPanelCard>
        </div>
      )}
    </div>
  )
}
