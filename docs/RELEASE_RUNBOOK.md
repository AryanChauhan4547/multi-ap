# OMNI AI Studio — Production Release & Rollback Runbook

## Pre-Release Verification Gate
1. `npx prisma validate && npx prisma generate`
2. `npx prisma migrate status` (confirm 0 pending/failed migrations)
3. `npx tsc --noEmit`
4. `npx eslint --quiet .`
5. `npm test` (must pass 100%)
6. `npm run build` (standalone output at `.next/standalone/server.js`)
7. `npm start` (runs `scripts/start-production.mjs`, copies `.next/static` and `public` into `.next/standalone`, serves on port 3000)
8. Smoke check `/api/health` -> `200 {"status":"ok"}`

## Required Production Environment Variables
- `DATABASE_URL` (PostgreSQL with TLS `sslmode=require` in production)
- `NEXTAUTH_URL` (canonical HTTPS origin)
- `AUTH_SECRET` (32+ byte random secret)
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` (for paid checkout & webhook activation)
- Optional provider keys: `OPENAI_API_KEY`, `GEMINI_API_KEY`, `BRAVE_SEARCH_API_KEY`, `YOUTUBE_API_KEY`, `FREELLMAPI_API_KEY`

## Database Backup & Rollback Procedure
1. **Before any migration or release:**
   ```bash
   pg_dump "$DATABASE_URL" --format=custom --no-owner --no-acl -f "backup_$(date +%Y%m%d_%H%M%S).dump"
   ```
2. **Application rollback:**
   - Stop the current Node standalone process (`scripts/start-production.mjs`).
   - Redeploy the previous verified `.next/standalone` artifact or Git tag and restart `npm start`.
3. **Database rollback (only if a schema migration caused regression):**
   - Restore the pre-release `pg_dump` snapshot into a staging/recovery database first, verify `/api/health`, then swap traffic.
   - Never run `prisma migrate reset` or destructive `DROP` commands on production data.
