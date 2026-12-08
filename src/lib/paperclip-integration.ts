import 'server-only'

import { randomBytes, createHash, createHmac, timingSafeEqual } from 'node:crypto'
import { getPrisma } from '@/lib/prisma'
import { decryptProviderCredential, encryptProviderCredential } from '@/lib/providers/credential-crypto'

const PROTOCOL_VERSION = '2026-07-28'
const OAUTH_SCOPES_READ = ['paperclip:read', 'offline_access'] as const
const OAUTH_SCOPES_WRITE = ['paperclip:read', 'paperclip:write', 'offline_access'] as const
const SETTINGS_PREFIX = 'integration:paperclip:'

type TokenResponse = {
  access_token: string
  refresh_token?: string
  expires_in: number
  token_type: 'Bearer'
  scope: string
}

export type PaperclipConnection = {
  userId: string
  companyId: string
  companyName: string
  issuePrefix: string
  accessToken: string
  refreshToken?: string
  expiresAt: number
  scope: string
  clientId: string
  connectionId: string
}

type StoredConnection = Omit<PaperclipConnection, 'userId' | 'accessToken' | 'refreshToken'> & {
  accessToken: string
  refreshToken?: string
}

export type PaperclipAgent = {
  id: string
  name: string
  role: string
  title: string
  status: string
  capabilities: string[]
}

type McpTool = { name: string; description?: string; inputSchema: Record<string, unknown> }
type McpEnvelope<T> = { jsonrpc: '2.0'; id: string | number; result?: T; error?: { code: number; message: string; data?: unknown } }

export function paperclipEnabled() {
  return process.env.PAPERCLIP_INTEGRATION_ENABLED === 'true'
}

export async function paperclipEnabledForUser(userId: string, role: string) {
  if (!paperclipEnabled()) return false
  const flag = await getPrisma().featureFlag.findUnique({
    where: { key: 'paperclip_integration_enabled' },
    select: { enabled: true, rolloutPercentage: true, allowedRoles: true },
  })
  if (!flag) return true
  if (!flag.enabled || flag.rolloutPercentage <= 0) return false
  const roles = Array.isArray(flag.allowedRoles) ? flag.allowedRoles.filter((item): item is string => typeof item === 'string') : []
  if (roles.length > 0 && !roles.includes(role)) return false
  if (flag.rolloutPercentage >= 100) return true
  const bucket = createHash('sha256').update(`paperclip_integration_enabled:${userId}`).digest().readUInt32BE(0) % 100
  return bucket < flag.rolloutPercentage
}

export function getPaperclipAppOrigin(requestUrl: string) {
  const origin = new URL(requestUrl).origin
  assertLoopbackUrl(origin, 'OmniAI app origin')
  return origin
}

export function getPaperclipConfig(appOrigin?: string) {
  const mcpUrl = process.env.PAPERCLIP_MCP_URL || 'http://localhost:3100/mcp/paperclip'
  const oauthBaseUrl = process.env.PAPERCLIP_OAUTH_URL || 'http://localhost:3100/mcp/oauth'
  const redirectUri = appOrigin
    ? new URL('/api/integrations/paperclip/callback', appOrigin).toString()
    : process.env.PAPERCLIP_REDIRECT_URI || 'http://localhost:3000/api/integrations/paperclip/callback'
  assertLoopbackUrl(mcpUrl, 'MCP URL')
  assertLoopbackUrl(oauthBaseUrl, 'OAuth URL')
  assertLoopbackUrl(redirectUri, 'OAuth redirect URI')
  return { enabled: paperclipEnabled(), mcpUrl, oauthBaseUrl, redirectUri }
}

function assertLoopbackUrl(raw: string, label: string) {
  const url = new URL(raw)
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password ||
      !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
    throw new Error(`${label} must use a loopback host.`)
  }
}

function encryptionKey() {
  const value = process.env.PAPERCLIP_TOKEN_ENCRYPTION_KEY || process.env.CREDENTIAL_ENCRYPTION_KEY || process.env.PROVIDER_CREDENTIAL_ENCRYPTION_KEY
  if (!value) throw new Error('PAPERCLIP_TOKEN_ENCRYPTION_KEY is required for Paperclip token storage.')
  return value
}

function encrypt(value: string) {
  return encryptProviderCredential(value, encryptionKey())
}

function decrypt(value: string) {
  return decryptProviderCredential(value, encryptionKey())
}

function settingsKey(userId: string) {
  return `${SETTINGS_PREFIX}${userId}`
}

async function readStored(userId: string): Promise<StoredConnection | null> {
  const row = await getPrisma().systemSetting.findUnique({ where: { key: settingsKey(userId) }, select: { value: true } })
  if (!row || typeof row.value !== 'object' || row.value === null || Array.isArray(row.value)) return null
  const value = row.value as Record<string, unknown>
  if (typeof value.secret !== 'string') return null
  return JSON.parse(decrypt(value.secret)) as StoredConnection
}

async function writeStored(userId: string, connection: StoredConnection) {
  const value = { secret: encrypt(JSON.stringify(connection)) }
  await getPrisma().systemSetting.upsert({
    where: { key: settingsKey(userId) },
    create: { key: settingsKey(userId), category: 'integrations', description: 'Encrypted Paperclip OAuth connection', value },
    update: { value, category: 'integrations', description: 'Encrypted Paperclip OAuth connection' },
  })
}

function safeError(body: unknown) {
  if (body && typeof body === 'object') {
    const item = body as Record<string, unknown>
    return typeof item.error_description === 'string' ? item.error_description : typeof item.error === 'string' ? item.error : 'Paperclip request failed.'
  }
  return 'Paperclip request failed.'
}

async function oauthRequest<T>(url: string, body?: URLSearchParams): Promise<T> {
  const response = await fetch(url, {
    method: body ? 'POST' : 'GET',
    headers: body ? { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' } : { accept: 'application/json' },
    body,
    signal: AbortSignal.timeout(12_000),
    cache: 'no-store',
  })
  const result = await response.json().catch(() => null)
  if (!response.ok) throw new Error(safeError(result))
  return result as T
}

export async function registerPaperclipClient(redirectUri: string) {
  const { oauthBaseUrl } = getPaperclipConfig()
  // Paperclip's public MCP registration route consumes req.body as JSON. Its
  // token endpoint uses form encoding, but registration does not.
  const response = await fetch(`${oauthBaseUrl}/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({
      client_name: 'OmniAI Studio',
      token_endpoint_auth_method: 'none',
      redirect_uris: [redirectUri],
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
    }),
    signal: AbortSignal.timeout(12_000),
    cache: 'no-store',
  })
  const result = await response.json().catch(() => null)
  if (!response.ok) throw new Error(safeError(result))
  return result as { client_id: string }
}

export function assertPaperclipStorageReady() {
  encryptProviderCredential('paperclip-storage-check', encryptionKey())
}

export async function verifyPaperclipOAuthMetadata() {
  const { oauthBaseUrl } = getPaperclipConfig()
  const metadataUrl = new URL('/.well-known/oauth-authorization-server', oauthBaseUrl)
  const response = await fetch(metadataUrl, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(10_000), cache: 'no-store' })
  if (!response.ok) throw new Error(`Paperclip OAuth metadata returned HTTP ${response.status}.`)
  const metadata = await response.json() as Record<string, unknown>
  const endpointNames = ['authorization_endpoint', 'token_endpoint', 'registration_endpoint']
  for (const name of endpointNames) {
    if (typeof metadata[name] !== 'string') throw new Error(`Paperclip OAuth metadata is missing ${name}.`)
    const endpoint = new URL(metadata[name] as string)
    if (endpoint.origin !== new URL(oauthBaseUrl).origin) throw new Error(`Paperclip OAuth ${name} is outside the configured local service.`)
  }
  const methods = metadata.code_challenge_methods_supported
  const authMethods = metadata.token_endpoint_auth_methods_supported
  const scopes = metadata.scopes_supported
  if (!Array.isArray(methods) || !methods.includes('S256') || !Array.isArray(authMethods) || !authMethods.includes('none') ||
      !Array.isArray(scopes) || !scopes.includes('paperclip:read') || !scopes.includes('offline_access')) {
    throw new Error('Paperclip OAuth metadata does not advertise the required PKCE public-client read-only flow.')
  }
  return metadata
}

export function signOAuthTransaction(value: object) {
  const secret = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET
  if (!secret) throw new Error('AUTH_SECRET is required to protect the Paperclip OAuth transaction.')
  const encoded = Buffer.from(JSON.stringify(value)).toString('base64url')
  const signature = createHmac('sha256', secret).update(encoded).digest('base64url')
  return `${encoded}.${signature}`
}

export function verifyOAuthTransaction(value: string): Record<string, unknown> | null {
  const secret = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET
  if (!secret) return null
  const [encoded, signature, extra] = value.split('.')
  if (!encoded || !signature || extra) return null
  const expected = createHmac('sha256', secret).update(encoded).digest()
  const actual = Buffer.from(signature, 'base64url')
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null
  try {
    const parsed: unknown = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'))
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : null
  } catch { return null }
}

export function createPkcePair() {
  const verifier = randomBytes(32).toString('base64url')
  return { verifier, challenge: createHash('sha256').update(verifier).digest('base64url') }
}

export function buildPaperclipAuthorizationUrl(input: { clientId: string; redirectUri: string; state: string; challenge: string; writeAccess: boolean }) {
  const { oauthBaseUrl, mcpUrl } = getPaperclipConfig()
  const scopes = input.writeAccess ? OAUTH_SCOPES_WRITE : OAUTH_SCOPES_READ
  const resource = new URL(mcpUrl).origin + new URL(mcpUrl).pathname
  const url = new URL(`${oauthBaseUrl}/authorize`)
  url.search = new URLSearchParams({
    client_id: input.clientId,
    redirect_uri: input.redirectUri,
    response_type: 'code',
    resource,
    scope: scopes.join(' '),
    state: input.state,
    code_challenge_method: 'S256',
    code_challenge: input.challenge,
  }).toString()
  return url.toString()
}

export async function exchangePaperclipCode(input: { code: string; clientId: string; redirectUri: string; verifier: string }) {
  const { oauthBaseUrl, mcpUrl } = getPaperclipConfig()
  return oauthRequest<TokenResponse>(`${oauthBaseUrl}/token`, new URLSearchParams({
    grant_type: 'authorization_code', code: input.code, redirect_uri: input.redirectUri,
    client_id: input.clientId, code_verifier: input.verifier, resource: new URL(mcpUrl).origin + new URL(mcpUrl).pathname,
  }))
}

async function refreshTokens(connection: StoredConnection): Promise<StoredConnection> {
  if (connection.expiresAt > Date.now() + 60_000) return connection
  if (!connection.refreshToken) throw new Error('Paperclip access expired. Reconnect with user consent.')
  const { oauthBaseUrl, mcpUrl } = getPaperclipConfig()
  const token = await oauthRequest<TokenResponse>(`${oauthBaseUrl}/token`, new URLSearchParams({
    grant_type: 'refresh_token', refresh_token: connection.refreshToken, client_id: connection.clientId,
    resource: new URL(mcpUrl).origin + new URL(mcpUrl).pathname,
  }))
  const refreshed = { ...connection, accessToken: token.access_token, refreshToken: token.refresh_token, expiresAt: Date.now() + token.expires_in * 1000, scope: token.scope }
  return refreshed
}

export class PaperclipMcpClient {
  private id = 0
  private tools?: McpTool[]

  constructor(private readonly accessToken: string) {}

  private async request<T>(method: string, params: Record<string, unknown> = {}, toolName?: string): Promise<T> {
    const { mcpUrl } = getPaperclipConfig()
    const id = ++this.id
    const payload = { jsonrpc: '2.0', id, method, params: {
      ...params,
      _meta: { 'io.modelcontextprotocol/protocolVersion': PROTOCOL_VERSION, 'io.modelcontextprotocol/clientCapabilities': {} },
    } }
    const headers: Record<string, string> = {
      accept: 'application/json', 'content-type': 'application/json', authorization: `Bearer ${this.accessToken}`,
      'mcp-protocol-version': PROTOCOL_VERSION, 'mcp-method': method,
    }
    if (toolName) headers['mcp-name'] = toolName
    const response = await fetch(mcpUrl, { method: 'POST', headers, body: JSON.stringify(payload), signal: AbortSignal.timeout(15_000), cache: 'no-store' })
    const envelope = await response.json().catch(() => null) as McpEnvelope<T> | null
    if (!response.ok) throw new Error(`Paperclip MCP returned HTTP ${response.status}.`)
    if (!envelope || envelope.jsonrpc !== '2.0' || envelope.id !== id) throw new Error('Paperclip returned an invalid MCP response envelope.')
    if (envelope.error) throw new Error(`Paperclip MCP error ${envelope.error.code}: ${envelope.error.message}`)
    if (envelope.result === undefined) throw new Error('Paperclip MCP response did not include a result.')
    return envelope.result
  }

  async discover() {
    await this.request<{ capabilities?: Record<string, unknown> }>('server/discover')
    const result = await this.request<{ tools: McpTool[] }>('tools/list')
    if (!Array.isArray(result.tools)) throw new Error('Paperclip tools/list response did not contain a tools array.')
    this.tools = result.tools.filter((tool) => typeof tool?.name === 'string' && tool.inputSchema && typeof tool.inputSchema === 'object')
    return this.tools
  }

  async callTool<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
    const tools = this.tools ?? await this.discover()
    const tool = tools.find((item) => item.name === name)
    if (!tool) throw new Error(`Paperclip did not advertise the ${name} tool for this authorization.`)
    const result = await this.request<{ structuredContent?: T; content?: Array<{ type: string; text?: string }>; isError?: boolean }>(
      'tools/call', { name, arguments: args }, name,
    )
    if (result.isError) throw new Error('Paperclip rejected the requested tool call.')
    if (result.structuredContent !== undefined) return result.structuredContent
    const text = result.content?.find((item) => item.type === 'text')?.text
    if (text) {
      try { return JSON.parse(text) as T } catch { throw new Error('Paperclip tool returned unstructured text.') }
    }
    throw new Error('Paperclip tool returned no structured result.')
  }
}

export async function getPaperclipConnection(userId: string): Promise<PaperclipConnection | null> {
  const value = await readStored(userId)
  if (!value) return null
  return { ...value, userId }
}

export async function withPaperclipClient<T>(userId: string, operation: (client: PaperclipMcpClient, connection: StoredConnection) => Promise<T>): Promise<T> {
  if (!paperclipEnabled()) throw new Error('Paperclip integration is disabled.')
  const connection = await readStored(userId)
  if (!connection) throw new Error('Paperclip is not connected for this OmniAI account.')
  const fresh = await refreshTokens(connection)
  if (fresh !== connection) await writeStored(userId, fresh)
  return operation(new PaperclipMcpClient(fresh.accessToken), fresh)
}

export async function storePaperclipConnection(userId: string, tokens: TokenResponse, clientId: string, connectionInfo: { companyId: string; companyName: string; issuePrefix: string; connectionId: string }) {
  if (!tokens.access_token || !Number.isFinite(tokens.expires_in) || tokens.expires_in <= 0) throw new Error('Paperclip returned invalid OAuth tokens.')
  const scopes = tokens.scope.split(/\s+/).filter(Boolean)
  if (!scopes.includes('paperclip:read')) throw new Error('Paperclip authorization did not grant paperclip:read.')
  const stored: StoredConnection = {
    ...connectionInfo, clientId, accessToken: tokens.access_token, refreshToken: tokens.refresh_token,
    expiresAt: Date.now() + tokens.expires_in * 1000, scope: tokens.scope,
  }
  await writeStored(userId, stored)
}

export async function revokePaperclipConnection(userId: string) {
  const connection = await readStored(userId)
  if (!connection) return
  const { oauthBaseUrl } = getPaperclipConfig()
  const token = connection.refreshToken || connection.accessToken
  await oauthRequest<unknown>(`${oauthBaseUrl}/revoke`, new URLSearchParams({ token, client_id: connection.clientId }))
  await getPrisma().systemSetting.deleteMany({ where: { key: settingsKey(userId) } })
}

export function hasPaperclipScope(scope: string, required: string) {
  return scope.split(/\s+/).includes(required)
}
