'use client'

import React from 'react'
import Link from 'next/link'
import { CreditCard, Receipt, ShieldAlert } from 'lucide-react'
import {
  AdminEmptyState,
  AdminPageHeader,
  AdminPanelCard,
  KpiCard,
  StatusBadge,
} from './admin-ui'

type BillingData = {
  stripeConfigured: boolean
  razorpayConfigured: boolean
  activeByProvider: Array<{ provider: string; count: number }>
  mrrByCurrency: Array<{ currency: string; monthlyMinor: number; activeCount: number }>
  webhooks: Array<{
    id: string
    provider: string
    eventId: string
    eventType: string
    receivedAt: string
  }>
}

export function AdminBillingClient({ data }: { data: BillingData }) {
  return (
    <div className="space-y-6">
      <AdminPageHeader
        eyebrow="Revenue & Gateways"
        title="Billing & Payment Gateways"
        description="Live Stripe & Razorpay integration status, estimated recurring revenue by currency, and idempotent webhook event log."
        actions={
          <Link
            href="/admin/plans"
            data-motion-id="MOTION-000322"
            className="omni-btn-secondary px-3.5 py-2 text-xs transition-transform duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97]"
          >
            Plans &amp; Coupons
          </Link>
        }
      />

      <div
        data-motion-id="MOTION-000321"
        className="omni-card-stagger grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
      >
        {data.mrrByCurrency.length > 0 ? (
          data.mrrByCurrency.map((row) => (
            <KpiCard
              key={row.currency}
              label={`Estimated MRR (${row.currency})`}
              value={`${row.currency} ${(row.monthlyMinor / 100).toLocaleString(undefined, {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}`}
              sublabel={`From ${row.activeCount} active paid subscriptions`}
              icon={<CreditCard className="h-5 w-5" />}
              tone="success"
            />
          ))
        ) : (
          <KpiCard
            label="Estimated MRR"
            value="0.00"
            sublabel="No active paid gateway subscriptions"
            icon={<CreditCard className="h-5 w-5" />}
            tone="neutral"
          />
        )}
        <KpiCard
          label="Stripe Gateway"
          value={data.stripeConfigured ? 'Configured' : 'Unconfigured'}
          sublabel={
            data.stripeConfigured
              ? 'STRIPE_SECRET_KEY & STRIPE_WEBHOOK_SECRET active'
              : 'Set STRIPE_SECRET_KEY & STRIPE_WEBHOOK_SECRET to enable'
          }
          tone={data.stripeConfigured ? 'success' : 'warning'}
        />
        <KpiCard
          label="Razorpay Gateway"
          value={data.razorpayConfigured ? 'Configured' : 'Unconfigured'}
          sublabel={
            data.razorpayConfigured
              ? 'RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET active'
              : 'Set RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET to enable'
          }
          tone={data.razorpayConfigured ? 'success' : 'warning'}
        />
      </div>

      {(!data.stripeConfigured || !data.razorpayConfigured) && (
        <div className="flex items-start gap-3 rounded-lg border border-[var(--ds-warning)]/30 bg-[var(--ds-warning-soft)] p-4 text-xs leading-relaxed text-[var(--ds-text-2)]">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
          <div>
            <strong className="text-[var(--omni-text)]">Unconfigured payment gateways detected.</strong>{' '}
            OmniAI never simulates payments. Configure the environment variables in your deployment secret manager to accept live checkouts and webhooks.
          </div>
        </div>
      )}

      <AdminPanelCard
        title="Payment Webhook Event Log"
        description="Idempotent webhook deliveries recorded in payment_webhook_events."
      >
        {data.webhooks.length === 0 ? (
          <AdminEmptyState
            icon={<Receipt className="h-5 w-5" />}
            title="No webhook events recorded"
            description="Verified Stripe and Razorpay webhook deliveries will appear here."
          />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-[var(--omni-border)]">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--omni-border)] bg-[var(--omni-surface-2)]/60 text-left text-[11px] font-semibold uppercase tracking-wider text-[var(--omni-text-subtle)]">
                  <th className="px-4 py-2.5">Provider</th>
                  <th className="px-4 py-2.5">Event Type</th>
                  <th className="px-4 py-2.5">Event ID</th>
                  <th className="px-4 py-2.5 text-right">Received At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--omni-border)]">
                {data.webhooks.map((w) => (
                  <tr key={w.id} className="transition-colors hover:bg-[var(--omni-surface-2)]/50">
                    <td className="px-4 py-2.5">
                      <StatusBadge tone="primary">{w.provider}</StatusBadge>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs text-[var(--omni-text)]">{w.eventType}</td>
                    <td className="px-4 py-2.5 font-mono text-xs text-[var(--omni-text-muted)]">{w.eventId}</td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums text-[var(--omni-text-muted)]">
                      {new Date(w.receivedAt).toLocaleString()}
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
