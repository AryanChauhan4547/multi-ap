import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {
  CATEGORY_QUOTAS_1000,
  getManifest1000Summary,
  MOTION_MANIFEST_1000,
  TIER_QUOTAS_1000,
} from '../src/lib/motion/manifest-1000.ts'

describe('OmniAI 1,000-Animation Manifest Integrity', () => {
  it('defines exactly 1,000 unique entries MOTION-0001..MOTION-1000 matching exact 15-category and S+/S/A+ quotas', () => {
    assert.equal(MOTION_MANIFEST_1000.length, 1000)

    const ids = new Set()
    const names = new Set()
    for (let i = 0; i < MOTION_MANIFEST_1000.length; i += 1) {
      const e = MOTION_MANIFEST_1000[i]
      assert.equal(e.id, `MOTION-${String(i + 1).padStart(4, '0')}`)
      assert.equal(ids.has(e.id), false, `Duplicate ID ${e.id}`)
      ids.add(e.id)
      const norm = e.name.trim().toLowerCase()
      assert.equal(names.has(norm), false, `Duplicate name ${e.name}`)
      names.add(norm)
    }

    const summary = getManifest1000Summary()
    assert.deepEqual(summary.byCategory, CATEGORY_QUOTAS_1000)
    assert.deepEqual(summary.byTier, TIER_QUOTAS_1000)
    assert.equal(summary.byStatus.verified, 150)
    assert.equal(summary.byStatus.planned, 850)
  })

  it('guarantees every non-planned entry points to a real file on disk and carries verification evidence', () => {
    const rootDir = process.cwd()
    for (const e of MOTION_MANIFEST_1000) {
      if (e.status === 'planned') {
        assert.equal(e.browserEvidence, null)
        assert.equal(e.qualityScore, null)
      } else {
        const absPath = path.join(rootDir, e.implementationFile)
        assert.ok(fs.existsSync(absPath), `Missing implementation file ${e.implementationFile} for ${e.id}`)
        if (e.status === 'verified') {
          assert.ok(e.browserEvidence && e.browserEvidence.length > 0, `Missing browserEvidence for ${e.id}`)
        }
      }
    }
  })
})
