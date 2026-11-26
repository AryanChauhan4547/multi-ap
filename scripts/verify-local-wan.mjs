import { spawn } from 'node:child_process'
import { writeFile } from 'node:fs/promises'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../src/generated/prisma/client.ts'

const directory = '.local/media'
const output = directory + '/wan-smoke.mp4'
await new Promise((resolve, reject) => {
  const child = spawn(directory + '/wan-venv/bin/ffmpeg', ['-v', 'error', '-xerror', '-i', output, '-map', '0:v:0', '-f', 'null', '-'], { stdio: ['ignore', 'inherit', 'inherit'] })
  child.on('error', reject)
  child.on('close', code => code === 0 ? resolve() : reject(new Error('Wan smoke clip could not be decoded.')))
})
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) })
try {
  await db.$transaction(async tx => {
    const verified = { status: 'OPERATIONAL', lastVerifiedAt: new Date() }
    const provider = await tx.provider.upsert({
      where: { key: 'local-wan' },
      create: { key: 'local-wan', name: 'Local Wan', ...verified },
      update: verified,
    })
    const identity = { providerId: provider.id, providerModelId: 'wan2.1-t2v-1.3b' }
    const model = { displayName: 'Wan 2.1 1.3B', capabilities: { videoGeneration: true, animationGeneration: true }, ...verified }
    await tx.aIModel.upsert({
      where: { providerId_providerModelId: identity },
      create: { ...identity, ...model, inputPricePerMTok: 0, outputPricePerMTok: 0 },
      update: model,
    })
  })
  await writeFile(directory + '/wan-ready', new Date().toISOString(), { mode: 0o600 })
  console.log('Wan generated a decodable MP4 and was activated.')
} finally {
  await db.$disconnect()
}
