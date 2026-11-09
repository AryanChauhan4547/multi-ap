import 'server-only'
import { createHash } from 'node:crypto'
import { isLocalEmailEnabled, storeLocalEmail } from '@/lib/local-email'

export function isEmailDeliveryConfigured(): boolean {
  return isLocalEmailEnabled() || Boolean(process.env.RESEND_API_KEY && process.env.RESEND_FROM && process.env.NEXTAUTH_URL)
}

export async function sendVerificationEmail(email: string, token: string): Promise<void> {
  const link = new URL('/auth/verify-email', requiredBaseUrl())
  link.searchParams.set('email', email)
  link.searchParams.set('token', token)
  await sendEmail({
    email,
    subject: 'Verify your OmniAI Studio email',
    text: `Open this link to verify your email address. It expires in one hour.\n\n${link.toString()}\n\nIf you did not request an account, you can ignore this message.`,
    idempotencyScope: 'email-verification',
    token,
  })
}

export async function sendPasswordResetEmail(email: string, token: string): Promise<void> {
  const link = new URL('/auth/reset-password', requiredBaseUrl())
  link.searchParams.set('email', email)
  link.searchParams.set('token', token)
  await sendEmail({
    email,
    subject: 'Reset your OmniAI Studio password',
    text: `Open this link to reset your password. It expires in 30 minutes and can be used once.\n\n${link.toString()}\n\nIf you did not request this change, you can ignore this message.`,
    idempotencyScope: 'password-reset',
    token,
  })
}

export async function sendAccountDeletionEmail(email: string, token: string): Promise<void> {
  const link = new URL('/workspace/settings', requiredBaseUrl())
  link.searchParams.set('deleteToken', token)
  await sendEmail({
    email,
    subject: 'Confirm deletion of your OmniAI Studio account',
    text: `A request was made to delete your OmniAI Studio account. Sign in to the same account and open this confirmation link within one hour. Your OmniAI data will be erased and the action cannot be undone. If you did not request this, ignore the message.\n\n${link.toString()}`,
    idempotencyScope: 'account-deletion',
    token,
  })
}

async function sendEmail(input: {
  email: string
  subject: string
  text: string
  idempotencyScope: string
  token: string
}): Promise<void> {
  if (isLocalEmailEnabled()) {
    await storeLocalEmail({ email: input.email, subject: input.subject, text: input.text })
    return
  }
  const apiKey = process.env.RESEND_API_KEY
  const from = process.env.RESEND_FROM
  if (!apiKey || !from) throw new Error('Email delivery is not configured.')
  const idempotencyKey = createHash('sha256')
    .update(`${input.idempotencyScope}:${input.email}:${input.token}`)
    .digest('hex')

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(10_000),
    headers: {
      authorization: `Bearer ${apiKey}`,
      'content-type': 'application/json',
      'idempotency-key': idempotencyKey,
    },
    body: JSON.stringify({
      from,
      to: [input.email],
      subject: input.subject,
      text: input.text,
    }),
  })
  if (!response.ok) throw new Error(`EMAIL_DELIVERY_HTTP_${response.status}`)
}

function requiredBaseUrl(): string {
  const baseUrl = process.env.NEXTAUTH_URL
  if (!baseUrl) throw new Error('NEXTAUTH_URL is required for email links.')
  return baseUrl
}
