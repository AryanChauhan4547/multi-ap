import { spawn } from 'node:child_process'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../src/generated/prisma/client.ts'

const directory = '.local/media'
const output = directory + '/musicgen-app-smoke.wav'
await mkdir(directory, { recursive: true })
await new Promise((resolve, reject) => {
  const child = spawn('.local/z-image-venv/bin/python', ['scripts/generate-local-music.py', output, '5'], { stdio: ['pipe', 'inherit', 'inherit'] })
  child.on('error', reject)
  child.stdin.on('error', reject)
  child.on('close', code => code === 0 ? resolve() : reject(new Error('MusicGen generation failed.')))
  child.stdin.end('Soft piano and acoustic guitar, instrumental')
})
const audio = await readFile(output)
if (audio.length < 1000 || audio.toString('ascii', 8, 12) !== 'WAVE') throw new Error('No valid WAV generated.')
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) })
try {
  await db.$transaction(async tx => {
    const verified = { status: 'OPERATIONAL', lastVerifiedAt: new Date() }
    const provider = await tx.provider.upsert({
      where: { key: 'local-musicgen' },
      create: { key: 'local-musicgen', name: 'Local MusicGen', ...verified },
      update: verified,
    })
    const identity = { providerId: provider.id, providerModelId: 'musicgen-small' }
    const model = { displayName: 'MusicGen Small', capabilities: { audioGeneration: true }, ...verified }
    await tx.aIModel.upsert({
      where: { providerId_providerModelId: identity },
      create: { ...identity, ...model, inputPricePerMTok: 0, outputPricePerMTok: 0 },
      update: model,
    })
  })
  await writeFile(directory + '/musicgen-ready', new Date().toISOString(), { mode: 0o600 })
  console.log('MusicGen generated a WAV and was activated.')
} finally {
  await db.$disconnect()
}
