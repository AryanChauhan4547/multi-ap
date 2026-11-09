import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../src/generated/prisma/client.ts'
import { MODEL_LINEUP, isAllowedChatModel } from '../src/lib/flagship-models.ts'
const url = process.env.DATABASE_URL
if (!url || new URL(url).pathname !== '/omniai_development') throw new Error('Local development database required')
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) })
try {
 await db.$transaction(async (tx) => {
  const existing = await tx.aIModel.findMany({ include: { provider: { select: { key: true } } } })
  const removed = existing.filter((model) => !isAllowedChatModel(model.provider.key, model.providerModelId))
  await tx.aIModel.updateMany({ where: { id: { in: removed.map((model) => model.id) } }, data: { status: 'DISABLED' } })
  await tx.provider.updateMany({ where: { key: { notIn: MODEL_LINEUP.map((model) => model.key) } }, data: { status: 'DISABLED' } })
  for (const selected of MODEL_LINEUP) {
   const provider = await tx.provider.upsert({ where: { key: selected.key }, create: { key: selected.key, name: selected.label, status: 'NOT_CONFIGURED' }, update: {} })
   await tx.aIModel.upsert({ where: { providerId_providerModelId: { providerId: provider.id, providerModelId: selected.modelId } }, create: { providerId: provider.id, providerModelId: selected.modelId, displayName: selected.label, status: 'CONFIGURED_UNVERIFIED', capabilities: { text: true, streaming: true } }, update: { displayName: selected.label } })
  }
  console.log(`Configured flagship and approved gateway lineup; disabled ${removed.length} other model records. Verification states preserved; history retained.`)
 })
} finally { await db.$disconnect() }
