import fs from 'node:fs'
import path from 'node:path'
import {
  CATEGORY_QUOTAS_1000,
  getManifest1000Summary,
  MOTION_MANIFEST_1000,
  TIER_QUOTAS_1000,
} from '../src/lib/motion/manifest-1000.ts'

const rootDir = process.cwd()
const outPath = path.join(rootDir, 'docs', 'motion', 'manifest-1000.json')

const errors = []
const seenIds = new Set()
const seenNames = new Set()

if (MOTION_MANIFEST_1000.length !== 1000) {
  errors.push(`Expected 1000 manifest entries, got ${MOTION_MANIFEST_1000.length}`)
}

for (let i = 0; i < MOTION_MANIFEST_1000.length; i += 1) {
  const entry = MOTION_MANIFEST_1000[i]
  const expectedId = `MOTION-${String(i + 1).padStart(4, '0')}`
  if (entry.id !== expectedId) {
    errors.push(`Entry ${i} has id ${entry.id}, expected ${expectedId}`)
  }
  if (seenIds.has(entry.id)) {
    errors.push(`Duplicate id: ${entry.id}`)
  }
  seenIds.add(entry.id)

  const normName = entry.name.trim().toLowerCase()
  if (seenNames.has(normName)) {
    errors.push(`Duplicate name: ${entry.name} (${entry.id})`)
  }
  seenNames.add(normName)

  if (entry.status !== 'planned') {
    const absFile = path.join(rootDir, entry.implementationFile)
    if (!fs.existsSync(absFile)) {
      errors.push(`Missing implementation file for ${entry.id} (${entry.status}): ${entry.implementationFile}`)
    }
    if (entry.status === 'verified' && !entry.browserEvidence) {
      errors.push(`Verified entry ${entry.id} is missing browserEvidence`)
    }
  }
}

const summary = getManifest1000Summary()

for (const [cat, expected] of Object.entries(CATEGORY_QUOTAS_1000)) {
  if (summary.byCategory[cat] !== expected) {
    errors.push(`Category ${cat}: expected ${expected}, got ${summary.byCategory[cat] ?? 0}`)
  }
}

for (const [tier, expected] of Object.entries(TIER_QUOTAS_1000)) {
  if (summary.byTier[tier] !== expected) {
    errors.push(`Tier ${tier}: expected ${expected}, got ${summary.byTier[tier] ?? 0}`)
  }
}

if (errors.length > 0) {
  console.error('Manifest 1000 validation FAILED:')
  for (const err of errors.slice(0, 20)) console.error(' -', err)
  process.exit(1)
}

fs.mkdirSync(path.dirname(outPath), { recursive: true })
fs.writeFileSync(
  outPath,
  JSON.stringify(
    {
      generatedAt: new Date().toISOString(),
      summary,
      entries: MOTION_MANIFEST_1000,
    },
    null,
    2,
  ),
)

console.log('Manifest 1000 validation PASSED:', JSON.stringify(summary))
