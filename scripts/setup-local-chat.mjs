import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../src/generated/prisma/client.ts'
const url = process.env.DATABASE_URL
const modelId = process.env.LOCAL_MODEL_ID ?? 'qwen2.5:1.5b'
const modelNames = { 'qwen2.5:1.5b': 'Qwen 2.5 1.5B', 'qwen2.5:0.5b': 'Qwen 2.5 0.5B', 'llama3.2:1b': 'Meta Llama 3.2 1B', 'gemma3:1b': 'Google Gemma 3 1B' }
if (!Object.hasOwn(modelNames, modelId)) throw new Error('Unsupported local setup model')
const email = process.env.LOCAL_CHAT_EMAIL?.trim().toLowerCase()
if (!email && process.env.LOCAL_CHAT_ALL_VERIFIED !== 'true') throw new Error('Set LOCAL_CHAT_EMAIL or explicitly opt in to all verified local accounts.')
if (!url || new URL(url).pathname !== '/omniai_development' || !new URL(url).searchParams.get('host')?.startsWith('/private/tmp/omniai-pg-test.')) throw new Error('Local development database required')
const response = await fetch('http://127.0.0.1:11434/v1/chat/completions', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model: modelId, messages: [{ role: 'user', content: 'Say hello.' }], max_tokens: 32, stream: false }) })
if (!response.ok || !(await response.json()).choices?.[0]?.message?.content) throw new Error('Local inference verification failed')
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) })
try {
 await db.$transaction(async (tx) => {
  const provider = await tx.provider.upsert({ where: { key: 'ollama' }, create: { key: 'ollama', name: 'Ollama (local)', status: 'OPERATIONAL', lastVerifiedAt: new Date() }, update: { status: 'OPERATIONAL', lastVerifiedAt: new Date() } })
  await tx.aIModel.upsert({ where: { providerId_providerModelId: { providerId: provider.id, providerModelId: modelId } }, create: { providerId: provider.id, providerModelId: modelId, displayName: `${modelNames[modelId]} · Local`, status: 'OPERATIONAL', contextWindow: 8192, maxOutputTokens: 1024, inputPricePerMTok: '0', outputPricePerMTok: '0', capabilities: { text: true, streaming: true }, lastVerifiedAt: new Date() }, update: { status: 'OPERATIONAL', displayName: `${modelNames[modelId]} · Local`, lastVerifiedAt: new Date() } })
  const models = await tx.aIModel.findMany({ where: { providerId: provider.id, status: 'OPERATIONAL' }, select: { providerModelId: true } })
  const featureEntitlements = { features: ['chat'], modelIds: models.map((model) => `ollama:${model.providerModelId}`) }
  const plan = await tx.subscriptionPlan.upsert({ where: { key: 'local-free' }, create: { key: 'local-free', name: 'Free local chat', monthlyTokenAllowance: BigInt(1000000), featureEntitlements }, update: { featureEntitlements } })
  const users = await tx.user.findMany({ where: { email, isActive: true, emailVerified: { not: null }, subscriptions: { none: {} } }, select: { id: true } })
  for (const user of users) await tx.subscription.create({ data: { userId: user.id, planId: plan.id, status: 'ACTIVE', currentPeriodEndsAt: new Date(Date.now() + 365 * 86400000) } })
 })
 console.log(`Verified and registered ${modelNames[modelId]}; updated bounded free local chat access.`)
} finally { await db.$disconnect() }
