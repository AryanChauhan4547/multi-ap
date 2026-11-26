// Activate only after the exact requested model returns a real response.
// node --env-file=.env --env-file=.env.local --experimental-strip-types scripts/verify-local-gemma.mjs
import { PrismaClient } from '../src/generated/prisma/client.ts'
import { PrismaPg } from '@prisma/adapter-pg'
import { MODEL_LINEUP } from '../src/lib/flagship-models.ts'
const modelId = process.argv[2] ?? 'gemma4:12b'
const model = MODEL_LINEUP.find(entry => entry.key === 'ollama' && entry.modelId === modelId)
if (!model) throw new Error('Choose a supported local Gemma model.')
const response = await fetch('http://127.0.0.1:11434/v1/chat/completions', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  signal: AbortSignal.timeout(120000),
  body: JSON.stringify({ model: modelId, stream: true, stream_options: { include_usage: true }, messages: [{ role: 'user', content: 'Reply with one short greeting in English.' }], max_tokens: 1024 }),
})
if (!response.ok) throw new Error(`Gemma verification failed (HTTP ${response.status}); model remains disabled.`)
const events = (await response.text()).split(/\r?\n/).filter(line => line.startsWith('data: ')).map(line => line.slice(6))
const chunks = events.filter(line => line !== '[DONE]').map(line => JSON.parse(line))
if (!events.includes('[DONE]') || !chunks.some(chunk => chunk.model === modelId && chunk.choices?.some(choice => choice.delta?.content?.trim()))) {
  throw new Error('Gemma returned no completed text; model remains disabled.')
}
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) })
try {
  await db.$transaction(async tx => {
    const provider = await tx.provider.upsert({ where: { key: 'ollama' }, create: { key: 'ollama', name: 'Ollama (local)', status: 'OPERATIONAL', lastVerifiedAt: new Date() }, update: { status: 'OPERATIONAL', lastVerifiedAt: new Date() } })
    const data = { displayName: model.label, status: 'OPERATIONAL', contextWindow: 4096, maxOutputTokens: 1024, inputPricePerMTok: 0, outputPricePerMTok: 0, capabilities: { text: true, streaming: true }, lastVerifiedAt: new Date() }
    await tx.aIModel.upsert({ where: { providerId_providerModelId: { providerId: provider.id, providerModelId: modelId } }, create: { providerId: provider.id, providerModelId: modelId, ...data }, update: data })
  })
  console.log('Gemma returned completed text and was registered. Existing user access limits still apply.')
} finally { await db.$disconnect() }
