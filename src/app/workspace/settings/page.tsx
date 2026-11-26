import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import AccountDeletionForm from '@/components/account-deletion-form'
import StripeCancellationForm from '@/components/stripe-cancellation-form'
import { AccountSettingsForm } from '@/components/account-settings-form'
import { getCurrentUser } from '@/lib/current-user'
import { getPrisma } from '@/lib/prisma'
import { isConfiguredOwnerEmail, isOwnerAccount } from '@/lib/access-control'
import { hasPendingBillingCheckout } from '@/lib/account-deletion-policy'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: 'no-referrer' }

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ deleteToken?: string }> }) {
  const user = await getCurrentUser()
  if (!user) redirect('/auth/signin?callbackUrl=/workspace/settings')
  const params = await searchParams
  const token = typeof params.deleteToken === 'string' && /^[A-Za-z0-9_-]{40,50}$/.test(params.deleteToken) ? params.deleteToken : ''
  const [stripeSubscription, billingUser, [{ databaseNow }]] = await Promise.all([getPrisma().subscription.findFirst({
    where: { userId: user.id, paymentProvider: 'STRIPE', status: { in: ['ACTIVE', 'TRIALING', 'PAST_DUE'] } },
    select: { id: true, cancelAtPeriodEnd: true },
  }), getPrisma().user.findUnique({ where: { id: user.id }, select: { billingCheckoutExpiresAt: true } }), getPrisma().$queryRaw<Array<{ databaseNow: Date }>>`SELECT NOW() AS "databaseNow"`])

  return (
    <main className="min-h-screen bg-[var(--background)] px-5 py-10 text-[var(--foreground)] sm:px-8">
      <div className="mx-auto max-w-3xl">
        <Link href="/workspace" className="text-sm font-medium text-[var(--primary)]">← Workspace</Link>
        <h1 className="mt-8 text-3xl font-semibold">Account settings</h1>
        <AccountSettingsForm initialName={user.name ?? ''} initialEmail={user.email ?? ''} />
        {stripeSubscription && !stripeSubscription.cancelAtPeriodEnd && <StripeCancellationForm />}
        {stripeSubscription?.cancelAtPeriodEnd && <p className="mt-8 rounded-xl border border-[var(--border)] bg-[var(--sidebar)] p-4 text-sm text-[var(--text-secondary)]">Stripe cancellation is scheduled for the end of the current billing period. Account deletion does not refund that period.</p>}
        <AccountDeletionForm email={user.email ?? ''} isOwner={isOwnerAccount(user) || isConfiguredOwnerEmail(user.email)} hasActiveStripeSubscription={Boolean(stripeSubscription && !stripeSubscription.cancelAtPeriodEnd)} hasPendingCheckout={hasPendingBillingCheckout(billingUser?.billingCheckoutExpiresAt ?? null, databaseNow)} token={token} />
      </div>
    </main>
  )
}
