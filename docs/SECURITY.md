# Security

- Auth: NextAuth v5 + RBAC (admin permissions)
- Worker auth: HMAC-SHA256 JWT tokens, timing-safe compare, expiry check
- BYOK: AES-256-GCM encryption at rest, masked display, never returned raw
- Rate limiting: per-user/per-route via consumeRateLimit
- Quotas: server-side reservation + settleUsage
- Multi-tenant: user ownership checks on conversations, images
