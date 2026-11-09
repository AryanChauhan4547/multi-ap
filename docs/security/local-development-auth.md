# Local authentication

The local preview at `http://127.0.0.1:3217` uses a separate `omniai_development` PostgreSQL database and an ignored, mode-0600 `.env.local` with a randomly generated Auth.js secret. It does not use the integration-test owner or grant administrative access.

Start from the project directory:

```sh
npm run dev -- --hostname 127.0.0.1 --port 3217
```

Create an account at `/auth/register`, open `/auth/local-inbox`, follow the verification link and confirm verification, then sign in at `/auth/signin`. The local inbox must be refreshed after registration. Messages remain on disk in ignored `.local/mail` files with mode 0600. This is local delivery, not actual delivery to the entered email address. Anyone with access to this development server can read this inbox; bind the development server only to loopback.

Local delivery requires all three: `NODE_ENV=development`, `LOCAL_EMAIL_DELIVERY=true`, and an HTTP loopback `NEXTAUTH_URL`. Production builds cannot enable it. Production registration still requires a real Resend key and sender configuration. The inbox requires the configured Host and returns 404 when disabled.

The local PostgreSQL cluster currently uses the private socket directory `/private/tmp/omniai-pg-test.SxJ9b0` on port 55439. If stopped, restart the existing cluster without reinitializing it:

```sh
/opt/homebrew/opt/postgresql@16/bin/pg_ctl -D /private/tmp/omniai-pg-test.SxJ9b0/data -l /private/tmp/omniai-pg-test.SxJ9b0/server.log start
```

The temporary directory is not a durable production database. Never reset it to recover a startup error. A permanent local/production database remains a separate setup decision.

Successful authentication does not create a subscription. Accounts can open `/workspace` without a plan and see an access notice. Generation still requires an owner-configured trial or plan. Provider credentials, operational models, trial configuration, and real owner initialization remain separate requirements.

Regression test (disposable randomly named example.invalid account, deleted afterward):

```sh
TEST_DATABASE_URL='postgresql://aryanchauhan@localhost:55439/omniai_development?host=/private/tmp/omniai-pg-test.SxJ9b0' node scripts/test-local-registration-http.mjs
```
