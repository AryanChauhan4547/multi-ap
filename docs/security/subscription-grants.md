# Owner subscription grants

The configured, verified Super Admin can grant access to an eligible account from the owner user-management panel. This is a manual support or administrative access workflow; it does not create a payment, charge a customer, or represent a completed checkout.

## Rules

- The configured owner, all Super Admin accounts, and the acting owner cannot receive a grant through this interface.
- The recipient must be active and have a verified email address.
- Only active plans can be assigned.
- A `TRIALING` assignment must use the `free-trial` plan and its configured duration. Each user may receive this plan once, even after its subscription expires or is canceled.
- An `ACTIVE` manual grant must use a non-trial plan and a duration from 1 to 366 days.
- Existing current subscriptions are canceled in the same transaction before the new assignment is created.
- Each assignment writes an audit event. Existing login sessions remain valid: protected requests reload subscription access from PostgreSQL, so the updated plan applies without signing the recipient out. Grants do not set payment-provider fields.

The migration backfills the permanent trial-use timestamp from existing free-trial subscriptions before enforcing new assignments. Payment checkout, provider webhooks, renewals, and customer self-service changes remain separate work.
