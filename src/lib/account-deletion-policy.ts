export type DeletionSubscription = {
  paymentProvider: 'STRIPE' | 'RAZORPAY' | null
  status: 'TRIALING' | 'ACTIVE' | 'PAST_DUE' | 'CANCELED' | 'EXPIRED'
  cancelAtPeriodEnd?: boolean
}

export function hasUnsettledStripeSubscription(subscriptions: DeletionSubscription[]): boolean {
  return subscriptions.some((subscription) =>
    subscription.paymentProvider === 'STRIPE' &&
    subscription.cancelAtPeriodEnd !== true &&
    (subscription.status === 'ACTIVE' || subscription.status === 'TRIALING' || subscription.status === 'PAST_DUE'),
  )
}

export function hasPendingBillingCheckout(expiresAt: Date | null, now: Date): boolean {
  return Boolean(expiresAt && expiresAt > now)
}
