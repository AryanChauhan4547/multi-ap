// Explicit opt-in for the local preview using the installed, zero-cost Ollama model.
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../src/generated/prisma/client.ts'
import { DEFAULT_GUEST_POLICY, guestPolicySchema } from '../src/lib/guest-policy.ts'
import { OllamaChatAdapter } from '../src/lib/providers/ollama.ts'

const url = new URL(process.env.DATABASE_URL)
if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ||
    url.pathname !== '/omniai_development' || url.searchParams.has('host')) {
  throw new Error('A loopback OmniAI development database is required')
}
if (process.env.OLLAMA_ENABLED !== 'true') throw new Error('Enable local Ollama first')
const modelId = 'qwen3.5:4b'
const reply = await new OllamaChatAdapter().generateText(modelId, 'Reply with one word: ready.')
if (!reply.trim()) throw new Error('Local model returned an empty reply')

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url.toString() }) })
try {
  const created = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended('omniai-guest-reservations', 0))::text`
    if (await tx.guestPolicy.findUnique({ where: { id: 'global' } })) return false
    const model = await tx.aIModel.findFirstOrThrow({
      where: {
        providerModelId: modelId, status: 'OPERATIONAL',
        provider: { key: 'ollama', status: 'OPERATIONAL', costCurrency: 'USD' },
        contextWindow: { gte: DEFAULT_GUEST_POLICY.maxInputTokens + DEFAULT_GUEST_POLICY.maxOutputTokens },
        maxOutputTokens: { gte: DEFAULT_GUEST_POLICY.maxOutputTokens },
      },
    })
    const prices = [model.inputPricePerMTok, model.outputPricePerMTok]
    if (prices.some((price) => price !== null && !price.equals(0))) throw new Error('Existing nonzero model pricing must be preserved')
    await tx.aIModel.update({
      where: { id: model.id },
      data: { inputPricePerMTok: '0', outputPricePerMTok: '0', lastVerifiedAt: new Date() },
    })
    const settings = guestPolicySchema.parse({
      ...DEFAULT_GUEST_POLICY, enabled: true, modelIds: [model.id], dailySpendLimitUsd: '0.01',
    })
    await tx.guestPolicy.create({ data: { settings } })
    await tx.auditLog.create({
      data: {
        action: 'GUEST_POLICY_UPDATED', targetType: 'guest_policy', targetId: 'global',
        metadata: { enabled: true, modelCount: 1, source: 'local-ollama-setup' },
      },
    })
    return true
  })
  console.log(created ? 'Enabled bounded local Guest Chat.' : 'Existing guest policy preserved.')
} finally {
  await db.$disconnect()
}
