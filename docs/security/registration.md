# Registration and email verification

Registration accepts only a name, email address, and password; role and billing fields are never accepted from the client. Passwords are bcrypt-hashed, email addresses are normalized to lowercase, and verification tokens are random, single-use, and stored only as hashes. Verification links expire after one hour. Migration `20261114_normalized_user_email` normalizes legacy stored addresses and adds case-insensitive uniqueness; it stops with an explicit error if existing duplicate addresses need operator resolution.

The registration endpoint returns the same public response for new, existing, and unverified accounts. Repeating registration for an unverified address rotates its prior verification token and sends a fresh link. Each token stores that attempt's bcrypt password hash; a new pending account has no active password. Consuming the link installs its bound password and verifies the account in one locked transaction, so an earlier unverified signup cannot retain its password when a later signup is verified. The endpoint applies per-address rate limits and, when configured behind a trusted proxy, per-IP rate limits. Verification and reset email delivery run after the HTTP response.

Apply migration `20261118_verification_password_binding` before deploying this flow. Previously issued tokens have no password binding and are rejected; unverified users must submit registration again to receive a fresh link. Existing verified accounts keep their passwords.

After an address is verified, the user can sign in normally. If the user needs to replace a password they no longer know, use password recovery after verification.

If initial verification-email delivery fails, cleanup locks the account and removes it only while it remains unverified with that attempt's original token. A newer registration token, completed verification, or changed account email prevents the old callback from deleting the account.

The flow requires PostgreSQL, `AUTH_SECRET`, `AUTH_TRUST_HOST=true`, `NEXTAUTH_URL`, `RESEND_API_KEY`, and `RESEND_FROM`. Database and email delivery have not been live-tested in this environment.
