import fs from 'node:fs'
import path from 'node:path'
import { getMasterMotionTelemetry, MASTER_MOTION_REGISTRY } from '../src/lib/motion/registry-master.ts'

const rootDir = process.cwd()
const outPath = path.join(rootDir, 'docs', 'motion', 'master-registry.json')
const coveragePath = path.join(rootDir, 'docs', 'motion', 'route-component-coverage.json')

const errors = []
const seenIds = new Set()
const seenNames = new Set()

if (MASTER_MOTION_REGISTRY.length !== 450) {
  errors.push(`Expected 450 implemented/verified master entries, got ${MASTER_MOTION_REGISTRY.length}`)
}

for (let i = 0; i < MASTER_MOTION_REGISTRY.length; i += 1) {
  const entry = MASTER_MOTION_REGISTRY[i]
  const expectedId = `MOTION-${String(i + 1).padStart(6, '0')}`
  if (entry.id !== expectedId) {
    errors.push(`Entry ${i} id=${entry.id}, expected ${expectedId}`)
  }
  if (seenIds.has(entry.id)) errors.push(`Duplicate id ${entry.id}`)
  seenIds.add(entry.id)

  const norm = entry.name.trim().toLowerCase()
  if (seenNames.has(norm)) errors.push(`Duplicate name "${entry.name}" (${entry.id})`)
  seenNames.add(norm)

  if (entry.tier !== 'S+' && entry.tier !== 'S') {
    errors.push(`Non-S/S+ tier "${entry.tier}" found on ${entry.id}`)
  }

  const absFile = path.join(rootDir, entry.implementationFile)
  if (!fs.existsSync(absFile)) {
    errors.push(`Missing implementation file for ${entry.id}: ${entry.implementationFile}`)
  } else if (i >= 150 && entry.id !== 'MOTION-000248' && entry.id !== 'MOTION-000249') {
    const content = fs.readFileSync(absFile, 'utf8')
    if (!content.includes(entry.id)) {
      errors.push(`Batch 4/5/6/7 entry ${entry.id} tag not found inside ${entry.implementationFile}`)
    }
  }
}

if (!fs.existsSync(coveragePath)) {
  errors.push('Missing docs/motion/route-component-coverage.json')
} else {
  const cov = JSON.parse(fs.readFileSync(coveragePath, 'utf8'))
  if (!Array.isArray(cov.routes) || cov.routes.length < 50) {
    errors.push(`Expected full route audit (>=50 routes), got ${cov.routes?.length ?? 0}`)
  }
}

if (errors.length > 0) {
  console.error('Master registry validation FAILED:')
  for (const e of errors.slice(0, 20)) console.error(' -', e)
  process.exit(1)
}

const telemetry = getMasterMotionTelemetry()
fs.mkdirSync(path.dirname(outPath), { recursive: true })
fs.writeFileSync(
  outPath,
  JSON.stringify(
    {
      generatedAt: new Date().toISOString(),
      telemetry,
      entries: MASTER_MOTION_REGISTRY,
    },
    null,
    2,
  ),
)

console.log('Master Motion Registry validation PASSED:', JSON.stringify(telemetry))
