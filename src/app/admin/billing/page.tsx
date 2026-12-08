import { redirect } from 'next/navigation'
import { getAdminViewerContext } from '@/lib/admin-auth'
import { hasAdminPermission } from '@/lib/admin-permissions'
import { getPrisma } from '@/lib/prisma'
import { AdminBillingClient } from '@/components/admin/admin-billing-client'

export const dynamic = 'force-dynamic'

export default async function AdminBillingPage() {
  const ctx = await getAdminViewerContext()
  if (!ctx) redirect('/auth/signin?callbackUrl=/admin/billing')
  if (!hasAdminPermission(ctx.permissions, 'billing.read')) redirect('/admin')

  const db = getPrisma()
  const now = new Date()

  const [activePaidSubs, webhooks] = await Promise.all([
    db.subscription.findMany({
      where: {
        status: 'ACTIVE',
        currentPeriodEndsAt: { gt: now },
        paymentProvider: { not: null },
      },
      select: {
        paymentProvider: true,
        billingInterval: true,
        plan: { select: { currency: true, monthlyPriceMinor: true, yearlyPriceMinor: true } },
      },
    }),
    db.paymentWebhookEvent.findMany({
      orderBy: { receivedAt: 'desc' },
      take: 50,
    }),
  ])

  const currencyMap = new Map<string, { monthlyMinor: number; activeCount: number }>()
  const providerCounts = new Map<string, number>()

  for (const sub of activePaidSubs) {
    const prov = sub.paymentProvider ?? 'MANUAL'
    providerCounts.set(prov, (providerCounts.get(prov) ?? 0) + 1)

    const cur = sub.plan.currency
    const entry = currencyMap.get(cur) ?? { monthlyMinor: 0, activeCount: 0 }
    const monthly =
      sub.billingInterval === 'YEARLY' && sub.plan.yearlyPriceMinor !== null
        ? Math.round(sub.plan.yearlyPriceMinor / 12)
        : (sub.plan.monthlyPriceMinor ?? 0)
    entry.monthlyMinor += monthly
    entry.activeCount += 1
    currencyMap.set(cur, entry)
  }

  return (
    <AdminBillingClient
      data={{
        stripeConfigured: Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_WEBHOOK_SECRET),
        razorpayConfigured: Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET),
        activeByProvider: [...providerCounts.entries()].map(([provider, count]) => ({ provider, count })),
        mrrByCurrency: [...currencyMap.entries()].map(([currency, v]) => ({ currency, ...v })),
        webhooks: webhooks.map((w) => ({
          id: w.id,
          provider: w.provider,
          eventId: w.eventId,
          eventType: w.eventType,
          receivedAt: w.receivedAt.toISOString(),
        })),
      }}
    />
  )
}
