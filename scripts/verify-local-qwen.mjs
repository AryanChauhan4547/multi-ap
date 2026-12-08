// Activate only after the exact requested model returns a real response.
// node --env-file=.env --env-file=.env.local --experimental-strip-types scripts/verify-local-qwen.mjs
import { PrismaClient } from '../src/generated/prisma/client.ts'
import { PrismaPg } from '@prisma/adapter-pg'
import { MODEL_LINEUP } from '../src/lib/flagship-models.ts'
const modelId = process.argv[2] ?? 'qwen3.5:4b'
const model = MODEL_LINEUP.find(entry => entry.key === 'ollama' && entry.modelId === modelId)
if (!model) throw new Error('Choose a supported local Qwen model.')
const response = await fetch('http://127.0.0.1:11434/v1/chat/completions', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  signal: AbortSignal.timeout(120000),
  body: JSON.stringify({ model: modelId, reasoning_effort: 'none', stream: true, stream_options: { include_usage: true }, messages: [{ role: 'user', content: 'Reply with one short greeting in English.' }], max_tokens: 1024 }),
})
if (!response.ok) throw new Error(`Qwen verification failed (HTTP ${response.status}); model remains disabled.`)
const events = (await response.text()).split(/\r?\n/).filter(line => line.startsWith('data: ')).map(line => line.slice(6))
const chunks = events.filter(line => line !== '[DONE]').map(line => JSON.parse(line))
if (!events.includes('[DONE]') || !chunks.some(chunk => chunk.model === modelId && chunk.choices?.some(choice => choice.delta?.content?.trim()))) {
  throw new Error('Qwen returned no completed text; model remains disabled.')
}
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) })
try {
  await db.$transaction(async tx => {
    const provider = await tx.provider.upsert({ where: { key: 'ollama' }, create: { key: 'ollama', name: 'Ollama (local)', status: 'OPERATIONAL', lastVerifiedAt: new Date() }, update: { status: 'OPERATIONAL', lastVerifiedAt: new Date() } })
    const data = { displayName: model.label, status: 'OPERATIONAL', contextWindow: 32768, maxOutputTokens: 8192, inputPricePerMTok: 0, outputPricePerMTok: 0, capabilities: { text: true, streaming: true }, lastVerifiedAt: new Date() }
    await tx.aIModel.upsert({ where: { providerId_providerModelId: { providerId: provider.id, providerModelId: modelId } }, create: { providerId: provider.id, providerModelId: modelId, ...data }, update: data })
    // Remove the old gemma4:12b DB entry if it still exists
    await tx.aIModel.deleteMany({ where: { providerModelId: 'gemma4:12b', provider: { key: 'ollama' } } })
  })
  console.log('Qwen 3.5 4B returned completed text and was registered. Old Gemma entry removed. Existing user access limits still apply.')
} finally { await db.$disconnect() }
