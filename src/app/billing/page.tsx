import Link from 'next/link'
import { redirect } from 'next/navigation'
import { isOwnerAccount } from '@/lib/access-control'
import { getCurrentUser } from '@/lib/current-user'
import { getPrisma } from '@/lib/prisma'
import CheckoutButton from '@/components/checkout-button'

export const dynamic = 'force-dynamic'

export default async function BillingPage({ searchParams }: { searchParams: Promise<{ checkout?: string | string[] }> }) {
  const user = await getCurrentUser()
  if (!user) redirect('/auth/signin?callbackUrl=/billing')
  if (isOwnerAccount(user)) redirect('/workspace')
  const query = await searchParams
  const checkoutState = typeof query.checkout === 'string' ? query.checkout : ''

  const plans = await getPrisma().subscriptionPlan.findMany({
    where: { isActive: true },
    orderBy: { createdAt: 'asc' },
    select: { id: true, name: true, description: true, monthlyPriceMinor: true, yearlyPriceMinor: true, currency: true },
  })

  return (
    <main className="min-h-screen bg-[var(--background)] px-5 py-12 text-[var(--foreground)] sm:px-8">
      <div className="mx-auto max-w-3xl">
        <div className="flex items-center justify-between gap-4">
          <Link href="/workspace" className="text-sm font-medium text-[var(--primary)]">← Workspace</Link>
          <Link href="/workspace/settings" className="text-sm font-medium text-[var(--primary)]">Account settings</Link>
        </div>
        <h1 className="mt-6 text-3xl font-semibold">Plan and billing</h1>
        {checkoutState === 'success' && <p role="status" className="mt-4 rounded-lg border border-[var(--success)]/30 bg-emerald-50 p-4 text-sm leading-6 text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-100">Checkout completed. Stripe is confirming your subscription. Access will appear here after its signed update is processed; refresh this page in a moment.</p>}
        {checkoutState === 'cancel' && <p role="status" className="mt-4 rounded-lg border border-[var(--border)] bg-[var(--sidebar)] p-4 text-sm leading-6 text-[var(--text-secondary)]">Checkout was canceled. No subscription change was recorded. You can start checkout again whenever you are ready.</p>}
        {user.subscriptions[0] && <p className="mt-3 rounded-lg border border-[var(--border)] bg-[var(--sidebar)] p-4 text-sm">Current access: {user.subscriptions[0].plan.key} ({user.subscriptions[0].status.toLowerCase()})</p>}
        {plans.length === 0 ? (
          <p className="mt-4 rounded-xl border border-[var(--border)] bg-[var(--sidebar)] p-5 text-sm leading-6 text-[var(--text-secondary)]">
            No subscription plans are published in this environment yet. Access is not granted until a valid trial or active subscription is recorded.
          </p>
        ) : (
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            {plans.map((plan) => (
              <article key={plan.id} className="rounded-xl border border-[var(--border)] bg-[var(--sidebar)] p-5">
                <h2 className="font-semibold">{plan.name}</h2>
                {plan.description && <p className="mt-2 text-sm text-[var(--text-secondary)]">{plan.description}</p>}
                <p className="mt-4 text-sm">{plan.monthlyPriceMinor === null ? 'Monthly price not configured' : `${plan.currency} ${(plan.monthlyPriceMinor / 100).toFixed(2)} / month`}</p>
                <p className="mt-1 text-sm">{plan.yearlyPriceMinor === null ? 'Yearly price not configured' : `${plan.currency} ${(plan.yearlyPriceMinor / 100).toFixed(2)} / year`}</p>
                {plan.monthlyPriceMinor !== null && <CheckoutButton planId={plan.id} interval="MONTHLY" />}
                {plan.yearlyPriceMinor !== null && <CheckoutButton planId={plan.id} interval="YEARLY" />}
              </article>
            ))}
          </div>
        )}
      </div>
    </main>
  )
}
