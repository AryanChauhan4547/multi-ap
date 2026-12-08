import 'server-only'
import { createHmac } from 'node:crypto'
import { getPrisma } from '@/lib/prisma'
import { getClientAddress } from '@/lib/client-address'

export { getClientAddress } from '@/lib/client-address'
export { isRateLimitAllowed } from '@/lib/rate-limit-status'

/** Atomically consume a PostgreSQL window. Only a keyed digest is stored. */
export async function consumeRateLimit(
  scope: string,
  identity: string,
  limit: number,
  windowSeconds: number,
): Promise<{ status: 'ok' | 'limited' | 'unavailable'; remaining?: number }> {
  const secret = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET
  if (!secret || !process.env.DATABASE_URL) return { status: 'unavailable' }
  if (!Number.isInteger(limit) || limit < 1 || !Number.isInteger(windowSeconds) || windowSeconds < 1) return { status: 'unavailable' }

  const id = createHmac('sha256', secret)
    .update(`${scope}:${identity.trim().toLowerCase().slice(0, 320)}`)
    .digest('hex')
  const db = getPrisma()
  try {
    const rows = await db.$queryRaw<Array<{ count: number }>>`
      INSERT INTO "rate_limit_buckets" ("id", "count", "window_ends_at", "updated_at")
      VALUES (${id}, 1, NOW() + make_interval(secs => ${windowSeconds}), NOW())
      ON CONFLICT ("id") DO UPDATE SET
        "count" = CASE
          WHEN "rate_limit_buckets"."window_ends_at" <= NOW() THEN 1
          ELSE "rate_limit_buckets"."count" + 1
        END,
        "window_ends_at" = CASE
          WHEN "rate_limit_buckets"."window_ends_at" <= NOW()
            THEN NOW() + make_interval(secs => ${windowSeconds})
          ELSE "rate_limit_buckets"."window_ends_at"
        END,
        "updated_at" = NOW()
      RETURNING "count"
    `

    const count = rows[0]?.count ?? Number.POSITIVE_INFINITY
    if (count % 100 === 0) {
      await db.$executeRaw`DELETE FROM "rate_limit_buckets" WHERE "window_ends_at" < NOW() - INTERVAL '1 day'`
    }
    if (count > limit) {
      return { status: 'limited', remaining: 0 }
    }
    return { status: 'ok', remaining: limit - count }
  } catch {
    return { status: 'unavailable' }
  }
}
