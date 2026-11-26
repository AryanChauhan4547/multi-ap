// Run with: node --env-file=.env --env-file=.env.local --experimental-strip-types scripts/verify-local-z-image.mjs
// Activation follows a real successful generation, never installation alone.
import { spawn } from 'node:child_process'
import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { PrismaClient } from '../src/generated/prisma/client.ts'
import { PrismaPg } from '@prisma/adapter-pg'
const root = path.join(process.cwd(), '.local')
const output = path.join(root, `z-image-verification-${randomUUID()}.png`)
await new Promise((resolve, reject) => {
  const child = spawn(path.join(root, 'z-image-venv/bin/mflux-generate-z-image-turbo'), [
    '--model', 'mflux-community/z-image-turbo-mflux-q4', '--base-model', 'z-image-turbo', '--low-ram',
    '--width', '256', '--height', '256', '--steps', '9', '--seed', '42', '--prompt', 'A red ceramic cup on a wooden table in soft daylight', '--output', output,
  ], { stdio: 'inherit' })
  child.on('error', reject)
  child.on('exit', code => code === 0 ? resolve() : reject(new Error(`Image verification failed (${code}). Model remains disabled.`)))
})
const bytes = await readFile(output)
if (bytes.length < 1000 || bytes.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') throw new Error('No valid PNG generated.')
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) })
try {
  await db.$transaction(async tx => {
    const provider = await tx.provider.upsert({ where: { key: 'local-z-image' }, create: { key: 'local-z-image', name: 'Local Z-Image', status: 'OPERATIONAL', lastVerifiedAt: new Date() }, update: { status: 'OPERATIONAL', lastVerifiedAt: new Date() } })
    await tx.aIModel.upsert({ where: { providerId_providerModelId: { providerId: provider.id, providerModelId: 'z-image-turbo-q4' } }, create: { providerId: provider.id, providerModelId: 'z-image-turbo-q4', displayName: 'Z-Image Turbo (local Q4)', capabilities: { imageGeneration: true }, status: 'OPERATIONAL', lastVerifiedAt: new Date(), inputPricePerMTok: 0, outputPricePerMTok: 0 }, update: { status: 'OPERATIONAL', lastVerifiedAt: new Date(), capabilities: { imageGeneration: true } } })
  })
  await writeFile(path.join(root, 'z-image-ready'), new Date().toISOString(), { mode: 0o600 })
  console.log(`Verified and activated local Z-Image Turbo. Output: ${output}. Existing user entitlements still apply.`)
} finally { await db.$disconnect() }
