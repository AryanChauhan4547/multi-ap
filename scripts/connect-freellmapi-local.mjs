// Local, explicit connection to the user's FreeLLMAPI instance. Never prints secrets.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runInNewContext } from 'node:vm'
import { randomUUID } from 'node:crypto'
import ts from 'typescript'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../src/generated/prisma/client.ts'
import { encryptProviderCredential, decryptProviderCredential } from '../src/lib/providers/credential-crypto.ts'
const selectedId = process.env.FREELLMAPI_MODEL ?? 'qwen3.5-397b'
const selected = selectedId === 'qwen3.5-397b' ? { id: selectedId, label: 'Qwen 3.5 397B · FreeLLMAPI', context: 262144, output: 8192 } : selectedId === 'dots3-note-preview' ? { id: selectedId, label: 'Dots3 Note Preview · Free via Kilo', context: 512000, output: 65536 } : null
if (!selected) throw new Error('Unsupported curated gateway model')
const url = process.env.DATABASE_URL
if (!url || new URL(url).pathname !== '/omniai_development') throw new Error('Local development database required')
const root = fileURLToPath(new URL('../', import.meta.url)), cache = new Map()
function load(path) {
  if (cache.has(path)) return cache.get(path)
  const exports = {}; cache.set(path, exports)
  runInNewContext(ts.transpileModule(readFileSync(path, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, {
    exports, fetch, Buffer, TextEncoder, TextDecoder, AbortSignal, URL, Date, setTimeout, clearTimeout,
    require(name) { if (name === 'server-only') return {}; return load(resolve(dirname(path), name)) },
  })
  return exports
}
const connection = JSON.parse(readFileSync(resolve(root, '.local/freellmapi-connection.json'), 'utf8'))
assert.equal(connection.baseUrl, 'http://127.0.0.1:3001/v1')
const { FreeLLMAPIAdapter } = load(resolve(root, 'src/lib/providers/freellmapi.ts'))
const { consumeProviderEventStream } = load(resolve(root, 'src/lib/providers/sse.ts'))
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) })
try {
  const owner = await db.user.findUniqueOrThrow({ where: { email: process.env.OWNER_EMAIL } })
  assert.equal(owner.role, 'SUPER_ADMIN'); assert.ok(owner.emailVerified)
  const previous = await db.provider.findUnique({ where: { key: 'freellmapi' } })
  const sameCredential = previous?.encryptedCredential && decryptProviderCredential(previous.encryptedCredential, process.env.PROVIDER_CREDENTIAL_ENCRYPTION_KEY) === connection.apiKey
  const encryptedCredential = sameCredential ? previous.encryptedCredential : encryptProviderCredential(connection.apiKey, process.env.PROVIDER_CREDENTIAL_ENCRYPTION_KEY)
  const provider = sameCredential ? previous : await db.provider.upsert({ where: { key: 'freellmapi' }, create: { key: 'freellmapi', name: 'FreeLLMAPI · Free routes', encryptedCredential, status: 'CONFIGURED_UNVERIFIED' }, update: { encryptedCredential, status: 'CONFIGURED_UNVERIFIED' } })
  const startedAt = Date.now()
  const response = await new FreeLLMAPIAdapter(connection.apiKey).streamText(selected.id, [{ role: 'user', content: 'Reply with only: OmniAI connected.' }], undefined, 1024)
  assert.equal(response.status, 200, 'Gateway generation must succeed')
  const result = await consumeProviderEventStream('freellmapi', response, () => {}, selected.id)
  assert.ok(result.text.trim(), 'Real model text is required for activation')
  await db.$transaction(async (tx) => {
    const current = await tx.provider.findUniqueOrThrow({ where: { id: provider.id } })
    if (current.encryptedCredential !== encryptedCredential) throw new Error('GATEWAY_CONFIGURATION_CHANGED')
    const modelData = { displayName: selected.label, status: 'OPERATIONAL', lastVerifiedAt: new Date(), contextWindow: selected.context, maxOutputTokens: selected.output, capabilities: { text: true, streaming: true }, ...(selected.id === 'dots3-note-preview' ? { inputPricePerMTok: '0', outputPricePerMTok: '0' } : {}) }
    const model = await tx.aIModel.upsert({ where: { providerId_providerModelId: { providerId: provider.id, providerModelId: selected.id } }, create: { providerId: provider.id, providerModelId: selected.id, ...modelData }, update: modelData })
    await tx.provider.update({ where: { id: provider.id }, data: { name: 'FreeLLMAPI · Free routes', status: 'OPERATIONAL', lastVerifiedAt: new Date() } })
    await tx.usageRecord.create({ data: { requestId: randomUUID(), userId: owner.id, modelId: model.id, providerKey: 'freellmapi', providerModelId: model.providerModelId, inputTokens: BigInt(result.usage?.inputTokens ?? 5), outputTokens: BigInt(result.usage?.outputTokens ?? Math.ceil(result.text.length / 4)), tokenCountsEstimated: !result.usage, platformBillingExempt: true, billableUnits: 0n, success: true, latencyMs: Date.now() - startedAt } })
    await tx.auditLog.create({ data: { actorId: owner.id, action: 'MODEL_VERIFIED', targetType: 'ai_model', targetId: model.id, metadata: { provider: 'freellmapi', modelId: model.providerModelId } } })
  })
  console.log('PASS: real FreeLLMAPI production adapter generation; encrypted credential, verified model, usage and audit saved.')
} finally { await db.$disconnect() }
