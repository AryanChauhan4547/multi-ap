# Deployment

## Stack
- App: Cloud Run (Next.js)
- DB: Neon PostgreSQL
- Storage: Cloudflare R2 (images/media)
- Free-tier AI: Groq + Google AI Studio (Gemini) + BYOK user keys
- Local AI: Mac worker via Ollama

## Env
Set in Cloud Run: DATABASE_URL, AUTH_SECRET, NEXTAUTH_SECRET, OWNER_EMAIL,
PROVIDER_CREDENTIAL_ENCRYPTION_KEY, AI_ROUTER_JWT_SECRET, GEMINI_API_KEY,
GROQ_API_KEY, etc.

## Costs (monthly, low-budget launch)
| Item | Fixed | Variable |
|---|---|---|
| Cloud Run (min instances 0) | $0 | ~$5-20 |
| Neon Postgres (free tier) | $0 | $0-$19 |
| Cloudflare R2 | $0 | ~$0.015/GB |
| Groq / Gemini free tiers | $0 | $0 (rate-limited) |
| Mac worker (local) | $0 | $0 (electricity) |
| Total baseline | ~$0-5 | usage-based |
