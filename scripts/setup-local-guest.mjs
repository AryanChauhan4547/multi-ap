// Explicit local-only setup for the verified anonymous OVH demo. Never enables paid routes.
import { readFileSync } from 'node:fs'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../src/generated/prisma/client.ts'
import { decryptProviderCredential } from '../src/lib/providers/credential-crypto.ts'
const url = new URL(process.env.DATABASE_URL || 'http://invalid')
if (url.pathname !== '/omniai_development' || !url.searchParams.get('host')?.startsWith('/private/tmp/omniai-pg-test.')) throw new Error('Local development database required')
if (process.env.TRUSTED_PROXY !== 'true' || (process.env.TRUSTED_PROXY_SECRET?.length ?? 0) < 32 || (process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET ?? '').length < 32) throw new Error('Configure signed ingress and authentication first')
const connection = JSON.parse(readFileSync(new URL('../.local/freellmapi-connection.json', import.meta.url), 'utf8'))
if (connection.baseUrl !== 'http://127.0.0.1:3001/v1') throw new Error('Fixed local gateway required')
const response = await fetch('http://127.0.0.1:3001/api/keys', { headers: { authorization: `Bearer ${connection.adminToken}` }, signal: AbortSignal.timeout(10000) })
if (!response.ok) throw new Error('Gateway configuration could not be verified')
const enabled = (await response.json()).filter((key) => key.enabled)
if (!enabled.length || enabled.some((key) => key.platform !== 'ovh' || key.keyless !== true || (key.baseUrl && key.baseUrl !== 'https://oai.endpoints.kepler.ai.cloud.ovh.net/v1'))) throw new Error('Only anonymous native OVH keys may be enabled for this free local setup')
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url.toString() }) })
try {
  const owner = await db.user.findUnique({ where: { email: process.env.OWNER_EMAIL } })
  if (!owner?.isActive || !owner.emailVerified || owner.role !== 'SUPER_ADMIN') throw new Error('Verified configured owner required')
  const provider = await db.provider.findUniqueOrThrow({ where: { key: 'freellmapi' } })
  if (provider.status !== 'OPERATIONAL' || provider.costCurrency !== 'USD' || !provider.encryptedCredential) throw new Error('Verified USD gateway required')
  if (decryptProviderCredential(provider.encryptedCredential, process.env.PROVIDER_CREDENTIAL_ENCRYPTION_KEY) !== connection.apiKey) throw new Error('Stored gateway credential differs from this local service')
  const model = await db.aIModel.findUniqueOrThrow({ where: { providerId_providerModelId: { providerId: provider.id, providerModelId: 'qwen3.5-397b' } } })
  if (model.status !== 'OPERATIONAL' || !model.lastVerifiedAt || model.contextWindow < 3048 || model.maxOutputTokens < 2048) throw new Error('Real verified model and sufficient context/output are required')
  if ((model.inputPricePerMTok !== null && !model.inputPricePerMTok.equals(0)) || (model.outputPricePerMTok !== null && !model.outputPricePerMTok.equals(0))) throw new Error('Preserving existing nonzero pricing; configure guest access explicitly through the owner dashboard')
  await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended('omniai-guest-reservations', 0))::text`
    const existing = await tx.guestPolicy.findUnique({ where: { id: 'global' } })
    if (existing?.settings?.enabled) throw new Error('Guest Mode is already enabled; existing settings were preserved')
    // This is configured pricing for an anonymous endpoint with no billable
    // upstream account, not a fabricated provider-reported cost measurement.
    await tx.aIModel.update({ where: { id: model.id }, data: { inputPricePerMTok: '0', outputPricePerMTok: '0' } })
    const settings = { enabled: true, modelIds: [model.id], requestsPerSession: 3, dailyRequestsPerIp: 5, maxInputTokens: 1000, maxOutputTokens: 2048, concurrentRequests: 1, sessionHours: 2, dailySpendLimitUsd: '0.01' }
    await tx.guestPolicy.upsert({ where: { id: 'global' }, create: { settings }, update: { settings } })
    await tx.auditLog.create({ data: { actorId: owner.id, action: 'GUEST_POLICY_UPDATED', targetType: 'guest_policy', targetId: 'global', metadata: { enabled: true, modelCount: 1, source: 'verified-anonymous-local-OVH', pricingBasis: 'configured-anonymous-zero-rates' } } })
  })
  console.log('Configured bounded local Guest Mode for the verified anonymous OVH route. No paid credential or service was added; live guest HTTP testing is still required.')
} finally { await db.$disconnect() }
