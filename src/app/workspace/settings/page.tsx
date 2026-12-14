import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import AccountDeletionForm from '@/components/account-deletion-form'
import StripeCancellationForm from '@/components/stripe-cancellation-form'
import { AccountSettingsForm } from '@/components/account-settings-form'
import { MemorySettingsCard } from '@/components/memory-settings-card'
import { UserDataPrivacyCard } from '@/components/user-data-privacy-card'
import { SettingsConnectionsCard } from '@/components/settings-connections-card'
import { PasskeySecurityCard } from '@/components/PasskeySecurityCard'
import { SettingsShell } from '@/components/settings-shell'
import { getCurrentUser } from '@/lib/current-user'
import { getPrisma } from '@/lib/prisma'
import { isConfiguredOwnerEmail, isOwnerAccount } from '@/lib/access-control'
import { hasPendingBillingCheckout } from '@/lib/account-deletion-policy'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: 'no-referrer' }

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ deleteToken?: string; tab?: string }> }) {
  const user = await getCurrentUser()
  if (!user) redirect('/auth/signin?callbackUrl=/workspace/settings')
  const params = await searchParams
  const token = typeof params.deleteToken === 'string' && /^[A-Za-z0-9_-]{40,50}$/.test(params.deleteToken) ? params.deleteToken : ''
  const initialTab =
    params.tab === 'privacy' || params.tab === 'connections' || params.tab === 'security' || params.tab === 'account'
      ? params.tab
      : 'general'
  const [stripeSubscription, billingUser, [{ databaseNow }]] = await Promise.all([
    getPrisma().subscription.findFirst({
      where: { userId: user.id, paymentProvider: 'STRIPE', status: { in: ['ACTIVE', 'TRIALING', 'PAST_DUE'] } },
      select: { id: true, cancelAtPeriodEnd: true },
    }),
    getPrisma().user.findUnique({ where: { id: user.id }, select: { billingCheckoutExpiresAt: true } }),
    getPrisma().$queryRaw<Array<{ databaseNow: Date }>>`SELECT NOW() AS "databaseNow"`,
  ])

  const billingSection = (
    <div className="space-y-4">
      <section className="omni-card flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
        <div>
          <h2 className="text-sm font-semibold text-[var(--omni-text)]">Subscription &amp; plans</h2>
          <p className="mt-0.5 text-xs text-[var(--omni-text-muted)]">
            View active entitlements, upgrade your tier, or manage payment methods.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/workspace/premium" className="omni-btn-secondary h-9 px-4 text-xs">
            Plans &amp; Models
          </Link>
          <Link href="/billing" className="omni-btn-secondary h-9 px-4 text-xs">
            Open billing
          </Link>
        </div>
      </section>
      {stripeSubscription && !stripeSubscription.cancelAtPeriodEnd && <StripeCancellationForm />}
      {stripeSubscription?.cancelAtPeriodEnd && (
        <p className="omni-card p-4 text-xs leading-5 text-[var(--omni-text-muted)]">
          Stripe cancellation is scheduled for the end of the current billing period. Account deletion does not refund that period.
        </p>
      )}
    </div>
  )

  return (
    <SettingsShell
      initialTab={initialTab}
      generalSection={
        <div className="space-y-6">
          <AccountSettingsForm initialName={user.name ?? ''} initialEmail={user.email ?? ''} />
          <MemorySettingsCard />
        </div>
      }
      privacySection={<UserDataPrivacyCard />}
      connectionsSection={<SettingsConnectionsCard />}
      securitySection={<PasskeySecurityCard />}
      billingSection={billingSection}
      dangerSection={
        <AccountDeletionForm
          email={user.email ?? ''}
          isOwner={isOwnerAccount(user) || isConfiguredOwnerEmail(user.email)}
          hasActiveStripeSubscription={Boolean(stripeSubscription && !stripeSubscription.cancelAtPeriodEnd)}
          hasPendingCheckout={hasPendingBillingCheckout(billingUser?.billingCheckoutExpiresAt ?? null, databaseNow)}
          token={token}
        />
      }
    />
  )
}
