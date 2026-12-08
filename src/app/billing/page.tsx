import Link from 'next/link'
import { redirect } from 'next/navigation'
import { isOwnerAccount } from '@/lib/access-control'
import { isTestFixturePlan } from '@/lib/plan-catalog'
import { getCurrentUser } from '@/lib/current-user'
import { getPrisma } from '@/lib/prisma'
import CheckoutButton from '@/components/checkout-button'
import { OmniBrand } from '@/components/omni-logo'
import { ArrowLeft, CreditCard, Settings } from 'lucide-react'

export const dynamic = 'force-dynamic'

export default async function BillingPage({ searchParams }: { searchParams: Promise<{ checkout?: string | string[] }> }) {
  const user = await getCurrentUser()
  if (!user) redirect('/auth/signin?callbackUrl=/billing')
  if (isOwnerAccount(user)) redirect('/workspace')
  const query = await searchParams
  const checkoutState = typeof query.checkout === 'string' ? query.checkout : ''

  const rawPlans = await getPrisma().subscriptionPlan.findMany({
    where: { isActive: true },
    orderBy: { createdAt: 'asc' },
    select: { id: true, key: true, name: true, description: true, monthlyPriceMinor: true, yearlyPriceMinor: true, currency: true },
  })
  const plans = rawPlans.filter((p) => !isTestFixturePlan(p))

  return (
    <main
      data-motion-id="MOTION-000209"
      className="omni-shell min-h-screen px-5 py-10 sm:px-8"
    >
      <div className="mx-auto max-w-4xl">
        <div
          className="omni-card-stagger flex flex-wrap items-center justify-between gap-4 border-b border-[var(--omni-border)] pb-5"
          style={{ animationDelay: '0ms' }}
        >
          <div className="flex items-center gap-4">
            <OmniBrand href="/workspace" />
          </div>
          <div className="flex items-center gap-2">
            <Link href="/workspace" className="omni-btn-secondary h-9 px-3.5 text-xs">
              <ArrowLeft className="h-3.5 w-3.5" />
              Workspace
            </Link>
            <Link href="/workspace/settings" className="omni-btn-secondary h-9 px-3.5 text-xs">
              <Settings className="h-3.5 w-3.5" />
              Settings
            </Link>
          </div>
        </div>

        <div className="omni-card-stagger mt-8" style={{ animationDelay: '45ms' }}>
          <p className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold uppercase tracking-wider text-[var(--omni-accent)]">
            <CreditCard className="h-3.5 w-3.5" />
            Subscription & Billing
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em] text-[var(--omni-text)]">
            Plan and billing
          </h1>
          <p className="mt-1.5 text-sm text-[var(--omni-text-muted)]">
            Manage your active plan and upgrade capacity whenever your workspace needs more headroom.
          </p>
        </div>

        {checkoutState === 'success' && (
          <p
            role="status"
            className="omni-card-stagger mt-5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm leading-6 text-emerald-800 dark:text-emerald-200"
            style={{ animationDelay: '75ms' }}
          >
            Checkout completed. Your payment provider is confirming your subscription; access will appear here once the signed webhook is processed.
          </p>
        )}
        {checkoutState === 'cancel' && (
          <p
            role="status"
            className="omni-card-stagger mt-5 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface)] p-4 text-sm leading-6 text-[var(--omni-text-muted)]"
            style={{ animationDelay: '75ms' }}
          >
            Checkout was canceled. No subscription change was recorded.
          </p>
        )}
        {user.subscriptions[0] && (
          <div
            className="omni-card omni-card-stagger mt-5 flex items-center justify-between px-5 py-4"
            style={{ animationDelay: '90ms' }}
          >
            <div>
              <p className="text-xs font-medium text-[var(--omni-text-subtle)]">Current plan</p>
              <p className="mt-0.5 text-sm font-semibold text-[var(--omni-text)]">
                {user.subscriptions[0].plan.key}
              </p>
            </div>
            <span className="rounded-full border border-[var(--omni-border-strong)] bg-[var(--omni-surface-2)] px-3 py-1 font-mono text-xs font-medium uppercase text-[var(--omni-text)]">
              {user.subscriptions[0].status.toLowerCase()}
            </span>
          </div>
        )}

        {plans.length === 0 ? (
          <p
            className="omni-card omni-card-stagger mt-6 p-6 text-sm leading-6 text-[var(--omni-text-muted)]"
            style={{ animationDelay: '115ms' }}
          >
            No subscription plans are published in this environment yet. Access is not granted until a valid trial or active subscription is recorded.
          </p>
        ) : (
          <div className="mt-6 grid gap-5 sm:grid-cols-2">
            {plans.map((plan, index) => (
              <article
                key={plan.id}
                className="omni-card omni-card-interactive omni-card-stagger flex flex-col justify-between p-6"
                style={{ animationDelay: `${Math.min(index, 8) * 55 + 110}ms` }}
              >
                <div>
                  <h2 className="text-lg font-semibold tracking-tight text-[var(--omni-text)]">{plan.name}</h2>
                  {plan.description && (
                    <p className="mt-1.5 text-sm leading-6 text-[var(--omni-text-muted)]">{plan.description}</p>
                  )}
                  <div className="mt-5 space-y-1.5 border-t border-[var(--omni-border)] pt-4">
                    <p className="text-sm font-medium text-[var(--omni-text)]">
                      {plan.monthlyPriceMinor === null
                        ? 'Monthly price not configured'
                        : `${plan.currency} ${(plan.monthlyPriceMinor / 100).toFixed(2)} / month`}
                    </p>
                    <p className="text-xs text-[var(--omni-text-muted)]">
                      {plan.yearlyPriceMinor === null
                        ? 'Yearly price not configured'
                        : `${plan.currency} ${(plan.yearlyPriceMinor / 100).toFixed(2)} / year`}
                    </p>
                  </div>
                </div>
                <div className="mt-5 flex flex-wrap gap-2">
                  {plan.monthlyPriceMinor !== null && <CheckoutButton planId={plan.id} interval="MONTHLY" />}
                  {plan.yearlyPriceMinor !== null && <CheckoutButton planId={plan.id} interval="YEARLY" />}
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </main>
  )
}
