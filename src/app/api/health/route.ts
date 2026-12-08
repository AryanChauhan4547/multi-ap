import { NextResponse } from 'next/server'
import { getPrisma } from '@/lib/prisma'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

let cachedAt = 0
let cachedHealth: boolean | null = null
let healthCheck: Promise<boolean> | null = null

async function isDatabaseHealthy(): Promise<boolean> {
  if (!process.env.DATABASE_URL) return false
  if (cachedHealth !== null && Date.now() - cachedAt < 3_000) return cachedHealth
  if (!healthCheck) {
    healthCheck = (async () => {
      try {
        // LIMIT 0 checks required tables/columns without reading account data.
        await getPrisma().$queryRaw`SELECT u.id, v.pending_password_hash, r.estimated_input_tokens,
          r.conversation_id, r.user_message_id
          FROM users u CROSS JOIN verification_tokens v CROSS JOIN usage_reservations r LIMIT 0`
        cachedHealth = true
      } catch (err) {
        if (typeof console !== 'undefined' && typeof console.error === 'function') {
          console.error('[health] database readiness check failed:', err instanceof Error ? err.message : 'Unknown error')
        }
        cachedHealth = false
      }
      cachedAt = Date.now()
      return cachedHealth
    })().finally(() => {
      healthCheck = null
    })
  }
  return healthCheck
}

export async function GET() {
  const ready = await isDatabaseHealthy()
  return NextResponse.json(
    { status: ready ? 'ok' : 'unavailable' },
    {
      status: ready ? 200 : 503,
      headers: { 'cache-control': 'no-store' },
    },
  )
}
