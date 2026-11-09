import 'server-only'
import { createHmac, timingSafeEqual } from 'node:crypto'

const SIGNATURE_TOLERANCE_SECONDS = 300

export function verifyStripeSignature(payload: string, signature: string, secret: string, nowSeconds = Math.floor(Date.now() / 1000)) {
  const fields = signature.split(',').map((field) => field.split('=', 2))
  const timestamp = Number(fields.find(([key]) => key === 't')?.[1])
  const signatures = fields.filter(([key]) => key === 'v1').map(([, value]) => value)
  if (!Number.isInteger(timestamp) || Math.abs(nowSeconds - timestamp) > SIGNATURE_TOLERANCE_SECONDS || signatures.length === 0) return false
  const expected = createHmac('sha256', secret).update(`${timestamp}.${payload}`).digest()
  return signatures.some((value) => {
    if (!value || !/^[a-f0-9]{64}$/i.test(value)) return false
    const actual = Buffer.from(value, 'hex')
    return actual.length === expected.length && timingSafeEqual(actual, expected)
  })
}

export function stripeStatus(status: unknown): 'ACTIVE' | 'TRIALING' | 'PAST_DUE' | 'CANCELED' | null {
  if (status === 'active') return 'ACTIVE'
  if (status === 'trialing') return 'TRIALING'
  if (status === 'past_due' || status === 'unpaid') return 'PAST_DUE'
  if (status === 'canceled' || status === 'incomplete_expired') return 'CANCELED'
  return null
}
