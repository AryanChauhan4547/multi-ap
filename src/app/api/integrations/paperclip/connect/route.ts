import { randomBytes } from 'node:crypto'
import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/current-user'
import {
  assertPaperclipStorageReady,
  buildPaperclipAuthorizationUrl,
  createPkcePair,
  getPaperclipAppOrigin,
  getPaperclipConfig,
  paperclipEnabledForUser,
  registerPaperclipClient,
  signOAuthTransaction,
  verifyPaperclipOAuthMetadata,
} from '@/lib/paperclip-integration'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function appUrl(path: string, request: Request) {
  return new URL(path, getPaperclipAppOrigin(request.url))
}

export async function GET(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.redirect(appUrl('/auth/signin?callbackUrl=%2Fworkspace%2Fagents', request))
  if (!await paperclipEnabledForUser(user.id, user.role)) return NextResponse.redirect(appUrl('/workspace/agents?paperclip=disabled', request))

  try {
    assertPaperclipStorageReady()
    const config = getPaperclipConfig(getPaperclipAppOrigin(request.url))
    await verifyPaperclipOAuthMetadata()
    const access = new URL(request.url).searchParams.get('access')
    const writeAccess = access === 'write'
    const { verifier, challenge } = createPkcePair()
    const state = randomBytes(32).toString('base64url')
    const registration = await registerPaperclipClient(config.redirectUri)
    if (!registration.client_id) throw new Error('Paperclip did not return a public OAuth client ID.')
    const transaction = signOAuthTransaction({
      state,
      verifier,
      clientId: registration.client_id,
      userId: user.id,
      writeAccess,
      expiresAt: Date.now() + 10 * 60_000,
    })
    const response = NextResponse.redirect(buildPaperclipAuthorizationUrl({
      clientId: registration.client_id,
      redirectUri: config.redirectUri,
      state,
      challenge,
      writeAccess,
    }))
    response.cookies.set('paperclip_oauth_tx', transaction, {
      httpOnly: true,
      secure: new URL(request.url).protocol === 'https:',
      sameSite: 'lax',
      path: '/api/integrations/paperclip/callback',
      maxAge: 600,
    })
    return response
  } catch (error) {
    console.error('Paperclip connection setup failed:', error instanceof Error ? error.message : 'unknown error')
    return NextResponse.redirect(appUrl('/workspace/agents?paperclip=setup_failed', request))
  }
}
