# Stripe subscription checkout

OmniAI Studio uses Stripe Checkout in subscription mode. The server creates the checkout session from the active plan price stored in PostgreSQL; the browser sends only a plan ID and billing interval. The owner identity cannot start a paid checkout.

## Configuration

1. Set `STRIPE_SECRET_KEY` to a Stripe API secret. Use a test-mode key during development.
2. Set `STRIPE_WEBHOOK_SECRET` to the signing secret for the webhook endpoint.
3. Set `NEXTAUTH_URL` to the public application origin.
4. Apply migrations with `npm run db:deploy`.
5. Configure a Stripe webhook at `/api/billing/stripe/webhook` for `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.payment_failed`, and `invoice.payment_succeeded`.
6. Keep checkout prices and plan currencies current in the admin dashboard.

The webhook verifies Stripe's timestamped HMAC signature, rejects signatures older than five minutes, and records event IDs under a unique constraint so repeated delivery does not repeat a state transition. Checkout completion is confirmed by retrieving the subscription from Stripe and checking its server-created metadata before access is granted. Subscription state changes and audit records are written transactionally.

Billing events and cancellation do not revoke login sessions. Protected requests load current subscription access from PostgreSQL; session-version revocation remains reserved for account security changes such as password reset, role changes, and account deletion.

Supported transitions currently include subscription activation, trialing, past due, cancellation, period end updates, and invoice payment failure or recovery. Invoice and subscription update events retrieve the current Stripe subscription state before applying a transition, which helps avoid replaying stale event snapshots over newer state. An `incomplete` Stripe subscription does not grant platform access. Customer portal flows, refunds, invoice history, tax, proration, plan changes, and recovery after a terminal subscription state are not yet implemented.

Live checkout and webhook verification require Stripe credentials, a migrated PostgreSQL database, and a reachable webhook URL. Automated tests cover signature verification and conservative status mapping only; they do not represent live Stripe testing.
