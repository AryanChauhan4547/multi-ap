import 'server-only'
import type { PrismaClient } from '@/generated/prisma/client'

/** Scrub expired temporary content, preserving the quota/spending ledger. Bounded per call. */
export async function expireGuestHistory(db: PrismaClient) {
  return db.$executeRaw`
    UPDATE guest_requests SET prompt = NULL, response_text = NULL
    WHERE id IN (
      SELECT r.id FROM guest_requests r JOIN guest_sessions s ON s.id = r.session_id
      WHERE s.expires_at <= (clock_timestamp() AT TIME ZONE 'UTC') AND (r.prompt IS NOT NULL OR r.response_text IS NOT NULL)
      ORDER BY s.expires_at, r.id LIMIT 500
    )
  `
}

// The provider deadline is four minutes. Allow six further minutes for settlement.
export async function recoverStalledGuestRequests(db: PrismaClient) {
  return db.$executeRaw`
    WITH stale AS (
      SELECT id FROM guest_requests
      WHERE status = 'reserved'
        AND created_at < (clock_timestamp() AT TIME ZONE 'UTC') - INTERVAL '10 minutes'
      ORDER BY created_at, id LIMIT 500 FOR UPDATE SKIP LOCKED
    )
    UPDATE guest_requests r
    SET status = 'finished', success = false, error_code = 'GUEST_REQUEST_INTERRUPTED',
        completed_at = clock_timestamp() AT TIME ZONE 'UTC'
    FROM stale WHERE r.id = stale.id AND r.status = 'reserved'
  `
}
