# Deployment setup

## Required services

- A PostgreSQL database for users, sessions, subscriptions, provider models, conversations, quotas, and audit events.
- A deployment URL with HTTPS and a trusted host configuration.
- A verified email sender and Resend API key for password registration and verification.
- At least one supported provider credential (OpenAI, Anthropic, or Gemini) and a model that passes the admin generation verification before it is enabled for chat.

## Environment

Copy .env.example into your deployment's secret manager and set each value for the target environment. Generate AUTH_SECRET with a cryptographically secure random generator. Set AUTH_TRUST_HOST=true only if the server or trusted proxy validates the Host header. Set TRUSTED_PROXY=true only if the reverse proxy overwrites X-Real-IP or appends the actual client address to X-Forwarded-For; untrusted forwarding headers are ignored. Configure OWNER_EMAIL before bootstrapping the owner. Keep all credentials server-side. Environment-based provider keys remain managed by the deployment secret manager. To manage keys in the admin dashboard, set PROVIDER_CREDENTIAL_ENCRYPTION_KEY to the base64 output of `openssl rand -base64 32`; keep that key in a secret manager and back it up separately from PostgreSQL. Losing it makes database-stored provider keys undecryptable. Database-stored keys use authenticated AES-256-GCM encryption, are never returned to the browser, and can be replaced or removed from the provider admin panel.

The public registration and password-recovery pages remain unavailable until database, authentication, trusted-host, email delivery, and application URL settings are present. Google OAuth registration requires the corresponding provider credentials and a verified provider email. Model catalogue discovery is admin-only and uses server-side credentials; discovered models must still pass a real generation test before they are marked operational.

## Docker Compose deployment

The repository includes a multi-stage Dockerfile and a Compose stack with PostgreSQL, a one-shot migration service, and a non-root Next.js runner. Copy .env.example to .env and set POSTGRES_PASSWORD to a strong URL-safe value. Set AUTH_SECRET, AUTH_TRUST_HOST, NEXTAUTH_URL, and OWNER_EMAIL before starting the web service. The migration service does not require OWNER_EMAIL, so it can apply the schema before an owner account exists.

Run docker compose up --build. The web service is bound to 127.0.0.1 by default so a reverse proxy can provide HTTPS and validate Host headers. Set NEXTAUTH_URL to the public URL users will visit. Keep the database port private. Compose waits for PostgreSQL, applies migrations in a one-shot service, and starts the web service only after migration succeeds. The application health check returns success only when PostgreSQL responds. The image requires no provider or email credentials at build time; registration and AI chat stay unavailable until their respective deployment settings are present.

For a manual Node.js deployment, install with npm ci, run npm run db:deploy, build with npm run build, then start with npm run start. The start script uses the generated standalone server.

The Docker CLI is not installed in the current development environment, so the image and Compose stack have not been built or started here. Validate them with Docker on the deployment host before use. Compose interpolates POSTGRES_PASSWORD into a PostgreSQL URL, so use URL-safe characters or percent-encode reserved characters.

## Database and first owner

1. Install dependencies from the lockfile.
2. Set DATABASE_URL and, when migrations need a direct database connection, DIRECT_URL. For `prisma migrate diff --from-migrations`, set SHADOW_DATABASE_URL to a separate disposable database; Prisma resets its schema during drift checks.
3. Run npm run db:deploy.
4. Configure and verify the owner identity as described in ../security/owner-bootstrap.md.
5. For a manual Node.js deployment, run `npm run owner:bootstrap`. For Compose, set `OWNER_EMAIL` in `.env`, then run `docker compose run --rm migrate npm run owner:bootstrap`; the command receives the owner address and database connection from `.env`.
6. Load the provider's available models in the admin registry, choose a model, and verify a real generation before making it available.

The trial seed command requires a positive duration, allowance, and one or more already operational model IDs. In Compose, set `TRIAL_DURATION_DAYS`, `TRIAL_TOKEN_ALLOWANCE`, and comma-separated `TRIAL_MODEL_IDS` in `.env`, then run `docker compose run --rm migrate npm run db:seed-trial` after migrations and model verification. The web container receives the same trial settings so verified signups can receive the configured trial. The seed command does not fabricate a trial catalogue. Authorized administrators can also create, edit, and deactivate plans in the admin dashboard; re-running the seed command updates the free-trial duration, allowance, and model entitlements from environment settings.

## Current implementation limits

Authentication and protected route foundations, email verification, owner bootstrap, owner-only user management, manual subscription grants, OpenAI/Anthropic/Gemini/xAI/DeepSeek/Alibaba/OpenRouter/Mistral/Cohere/Moonshot text streaming, encrypted provider-key management, admin plan configuration, chat persistence, comparison, and quota reservations have code paths in this repository. They still require a configured database and deployment secrets for live end-to-end operation. Other provider and media adapters are not implemented. Billing checkout and payments, payment-provider subscription changes, Google OAuth production verification, consensus, and automated browser interaction checks are not complete.
