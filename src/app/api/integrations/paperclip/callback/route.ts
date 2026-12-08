import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/current-user'
import {
  exchangePaperclipCode,
  getPaperclipAppOrigin,
  getPaperclipConfig,
  PaperclipMcpClient,
  paperclipEnabledForUser,
  storePaperclipConnection,
  verifyOAuthTransaction,
} from '@/lib/paperclip-integration'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function appUrl(path: string, request: Request) {
  return new URL(path, getPaperclipAppOrigin(request.url))
}

function cookieValue(request: Request, name: string) {
  const prefix = `${name}=`
  const item = request.headers.get('cookie')?.split(';').map((part) => part.trim()).find((part) => part.startsWith(prefix))
  return item ? decodeURIComponent(item.slice(prefix.length)) : null
}

function finish(location: URL) {
  const response = NextResponse.redirect(location)
  response.cookies.set('paperclip_oauth_tx', '', { httpOnly: true, sameSite: 'lax', path: '/api/integrations/paperclip/callback', maxAge: 0 })
  return response
}

export async function GET(request: Request) {
  const user = await getCurrentUser()
  if (!user) {
    const callback = new URL(request.url)
    return NextResponse.redirect(appUrl(`/auth/signin?callbackUrl=${encodeURIComponent(callback.pathname + callback.search)}`, request))
  }
  if (!await paperclipEnabledForUser(user.id, user.role)) return finish(appUrl('/workspace/agents?paperclip=disabled', request))

  const url = new URL(request.url)
  if (url.searchParams.has('error')) return finish(appUrl('/workspace/agents?paperclip=authorization_denied', request))
  const code = url.searchParams.get('code')
  const returnedState = url.searchParams.get('state')
  const signedTransaction = cookieValue(request, 'paperclip_oauth_tx')
  const transaction = signedTransaction ? verifyOAuthTransaction(signedTransaction) : null

  if (!code || !returnedState || !transaction || transaction.state !== returnedState ||
      transaction.userId !== user.id || typeof transaction.clientId !== 'string' ||
      typeof transaction.verifier !== 'string' || typeof transaction.expiresAt !== 'number' || transaction.expiresAt < Date.now()) {
    return finish(appUrl('/workspace/agents?paperclip=invalid_oauth_state', request))
  }

  try {
    const config = getPaperclipConfig(getPaperclipAppOrigin(request.url))
    const tokens = await exchangePaperclipCode({ code, clientId: transaction.clientId, redirectUri: config.redirectUri, verifier: transaction.verifier })
    const client = new PaperclipMcpClient(tokens.access_token)
    await client.discover()
    const connection = await client.callTool<{
      user: { id: string; name: string }
      companyId: string
      company: { id: string; name: string; issuePrefix: string }
      connectionId: string
    }>('paperclip_connection')
    if (!connection.companyId || !connection.company?.name || !connection.company?.issuePrefix || !connection.connectionId) {
      throw new Error('Paperclip returned incomplete connection identity data.')
    }
    await storePaperclipConnection(user.id, tokens, transaction.clientId, {
      companyId: connection.companyId,
      companyName: connection.company.name,
      issuePrefix: connection.company.issuePrefix,
      connectionId: connection.connectionId,
    })
    return finish(appUrl('/workspace/agents?paperclip=connected', request))
  } catch (error) {
    console.error('Paperclip OAuth callback failed:', error instanceof Error ? error.message : 'unknown error')
    return finish(appUrl('/workspace/agents?paperclip=connection_failed', request))
  }
}
