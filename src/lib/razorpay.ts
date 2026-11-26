import 'server-only'
import { createHmac, timingSafeEqual } from 'node:crypto'
import Razorpay from 'razorpay'

/** Razorpay verifies payment signatures with HMAC-SHA256(key, "orderId|paymentId"). */
export function verifyRazorpaySignature(orderId: string, paymentId: string, signature: string, secret: string): boolean {
  if (!orderId || !paymentId || !signature || !secret) return false
  const expected = createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex')
  if (expected.length !== signature.length) return false
  try {
    return timingSafeEqual(Buffer.from(signature, 'utf-8'), Buffer.from(expected, 'utf-8'))
  } catch {
    return false
  }
}

/** Map Razorpay subscription statuses to the platform enum. */
export function razorpayStatus(status: unknown): 'ACTIVE' | 'TRIALING' | 'PAST_DUE' | 'CANCELED' | null {
  if (status === 'active') return 'ACTIVE'
  if (status === 'trialing') return 'TRIALING'
  if (status === 'authenticated' || status === 'paid') return 'ACTIVE'
  if (status === 'expired' || status === 'cancelled' || status === 'failed') return 'CANCELED'
  if (status === 'due' || status === 'abandoned') return 'PAST_DUE'
  return null
}

export function getRazorpayClient(): Razorpay | null {
  const keyId = process.env.RAZORPAY_KEY_ID
  const keySecret = process.env.RAZORPAY_KEY_SECRET
  if (!keyId || !keySecret) return null
  return new Razorpay({ key_id: keyId, key_secret: keySecret })
}