# Owner account bootstrap

The platform owner is selected through the server-side OWNER_EMAIL setting and a verified account in PostgreSQL. Public registration accepts no role field and cannot grant an administrative role.

## Configuration

Set DATABASE_URL, AUTH_SECRET, NEXTAUTH_URL, AUTH_TRUST_HOST, OWNER_EMAIL, RESEND_API_KEY, and RESEND_FROM in the deployment environment. Set AUTH_TRUST_HOST=true only when the application host or its trusted reverse proxy validates incoming Host headers. Keep provider and mail credentials on the server.

Use a unique, verified email address for OWNER_EMAIL. Create that account through the email verification flow or a configured OAuth provider. The bootstrap command refuses to promote an unverified or missing account and refuses to replace a different existing Super Admin.

Provider keys may be configured through deployment environment variables or stored from the admin dashboard. Dashboard-managed keys require `PROVIDER_CREDENTIAL_ENCRYPTION_KEY`, generated as a base64-encoded 32-byte key. The encryption key must be backed up separately from the database. A configured environment variable takes precedence and locks dashboard editing for that provider.

## Bootstrap sequence

1. Apply the Prisma migration with npm run db:deploy. In Compose, migrations can run before OWNER_EMAIL is configured.
2. Configure the verified account's exact email in OWNER_EMAIL.
3. Sign up or sign in through the configured authentication flow and complete email verification.
4. Run npm run owner:bootstrap from the deployed application environment.
5. Confirm the bootstrap command reports the expected address and inspect the audit log through a trusted database administration channel.

The database enforces a single Super Admin. Owner access checks require a verified persisted SUPER_ADMIN account whose email matches OWNER_EMAIL. The owner skips platform subscription and trial checks; calls to AI providers can still incur provider charges. Keep database backups and deployment secrets under the normal production access controls.

## Recovery

The bootstrap command is intentionally not a password reset or a general role editor. If the configured owner account is unavailable, use a separately authorized database recovery process with an audited change, then update OWNER_EMAIL to match. Do not add a public owner-promotion endpoint.
