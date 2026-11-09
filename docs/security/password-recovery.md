# Password recovery

Password recovery is available for active, verified accounts that have a password credential. OAuth-only accounts receive the same public response but no reset email.

## Flow and safeguards

1. The user submits an email address from the forgot-password page.
2. The API returns the same message whether the account exists or is eligible.
3. For an eligible account, the server creates a cryptographically random token, stores only its SHA-256 hash, expires it after 30 minutes, invalidates older reset links, and emails the new link.
4. The user submits the token and a new password. A transaction consumes the token once, updates the bcrypt password hash, increments the session version, deletes other reset tokens, and records an audit event.

Reset requests and completions are rate limited by account email. IP rate limits apply only when TRUSTED_PROXY=true and a trusted proxy supplies a validated client address. The reset page sends no referrer and is marked noindex. Use a verified sender and HTTPS in production.

Password reset depends on the password_reset_tokens migration, PostgreSQL, AUTH_SECRET, AUTH_TRUST_HOST, NEXTAUTH_URL, RESEND_API_KEY, and RESEND_FROM. This flow has unit-level token hashing coverage, but no live database or email test has been run here.
