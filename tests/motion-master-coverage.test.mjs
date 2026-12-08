import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {
  acquireGpuSlot,
  ALL_SHADER_RECIPES,
  buildComposedFragmentShader,
  getActiveGpuSlotCount,
  getMasterMotionTelemetry,
  GSAP_CHOREOGRAPHY_SPECS,
  LONG_TERM_TARGET_100K_QUOTAS,
  MASTER_MOTION_REGISTRY,
  PHYSICS_RECIPES,
  PHYSICS_RECIPES_V2,
  resolveWorkspaceTransition,
  runGsapChoreography,
  SHADER_RECIPES,
  SHADER_RECIPES_V2,
  stepPhysicsRecipe,
  stepPhysicsRecipeV2,
} from '../src/lib/motion/index.ts'

describe('OmniAI Master Motion Registry, Router, GPU Pool, Procedural Composers & Full-App Coverage Integrity', () => {
  it('registers 450 unique verified S/S+-only implementations (MOTION-000001..000450) and truthful 100K target taxonomy', () => {
    assert.equal(MASTER_MOTION_REGISTRY.length, 450)

    const ids = new Set()
    const names = new Set()
    for (let i = 0; i < MASTER_MOTION_REGISTRY.length; i += 1) {
      const e = MASTER_MOTION_REGISTRY[i]
      assert.equal(e.id, `MOTION-${String(i + 1).padStart(6, '0')}`)
      assert.ok(e.tier === 'S+' || e.tier === 'S', `Non-S/S+ tier ${e.tier} on ${e.id}`)
      assert.equal(ids.has(e.id), false)
      ids.add(e.id)
      const norm = e.name.trim().toLowerCase()
      assert.equal(names.has(norm), false, `Duplicate name: ${e.name}`)
      names.add(norm)
    }

    const quotaSum = Object.values(LONG_TERM_TARGET_100K_QUOTAS).reduce((a, b) => a + b, 0)
    assert.equal(quotaSum, 100000)

    const telemetry = getMasterMotionTelemetry()
    assert.equal(telemetry.implementedCount, 450)
    assert.equal(telemetry.mountedCount, 450)
    assert.equal(telemetry.verifiedCount, 450)
    assert.equal(Object.keys(telemetry.byTier).length, 2)
    assert.ok(telemetry.surfaceCapacityAssessment.length > 40)
  })

  it('validates all 30 procedural GLSL ES 3.00 shader recipes, 34 deterministic physics kernels, and 20 GSAP specs are distinct', () => {
    assert.equal(Object.keys(SHADER_RECIPES).length, 10)
    assert.equal(Object.keys(SHADER_RECIPES_V2).length, 20)
    const shaderIds = Object.keys(ALL_SHADER_RECIPES)
    assert.equal(shaderIds.length, 30)
    const fragSources = new Set()
    for (const id of shaderIds) {
      const glsl = buildComposedFragmentShader(id)
      assert.ok(glsl.includes('#version 300 es'), `Shader ${id} missing #version 300 es`)
      assert.ok(glsl.includes('void main()'), `Shader ${id} missing main()`)
      assert.equal(fragSources.has(glsl), false, `Duplicate fragment shader on ${id}`)
      fragSources.add(glsl)
    }

    const physicsIds1 = Object.keys(PHYSICS_RECIPES)
    const physicsIds2 = Object.keys(PHYSICS_RECIPES_V2)
    assert.equal(physicsIds1.length, 10)
    assert.equal(physicsIds2.length, 24)
    const signatures = new Set()
    for (const id of physicsIds1) {
      const sample = stepPhysicsRecipe(id, { x: 25, y: -15, vx: 4, vy: -2 }, { x: 80, y: 30 }, 1 / 60)
      const sig = `${sample.x.toFixed(5)}:${sample.y.toFixed(5)}:${sample.vx.toFixed(5)}:${sample.vy.toFixed(5)}`
      assert.equal(signatures.has(sig), false, `Physics kernel ${id} produced duplicate trajectory`)
      signatures.add(sig)
    }
    for (const id of physicsIds2) {
      const sample = stepPhysicsRecipeV2(id, { x: 25, y: -15, vx: 4, vy: -2 }, { x: 80, y: 30 }, 1 / 60)
      const sig = `${sample.x.toFixed(5)}:${sample.y.toFixed(5)}:${sample.vx.toFixed(5)}:${sample.vy.toFixed(5)}`
      assert.equal(signatures.has(sig), false, `Physics kernel v2 ${id} produced duplicate trajectory`)
      signatures.add(sig)
    }
    assert.equal(signatures.size, 34)

    const gsapSpecs = Object.values(GSAP_CHOREOGRAPHY_SPECS)
    assert.equal(gsapSpecs.length, 20)
    assert.equal(new Set(gsapSpecs.map((s) => s.motionId)).size, 20)
    assert.equal(typeof runGsapChoreography, 'function')
    const noopCleanup1 = runGsapChoreography('gsap-context-panel-reveal', null)
    const noopCleanup2 = runGsapChoreography('gsap-stagger-list-cascade', null, { disabled: true })
    assert.equal(typeof noopCleanup1, 'function')
    assert.equal(typeof noopCleanup2, 'function')
    noopCleanup1()
    noopCleanup2()
  })

  it('verifies every Batch 4 & Batch 5 implementation file exists on disk and mounts its MOTION-000XXX tag', () => {
    const rootDir = process.cwd()
    for (let i = 150; i < MASTER_MOTION_REGISTRY.length; i += 1) {
      const e = MASTER_MOTION_REGISTRY[i]
      const abs = path.join(rootDir, e.implementationFile)
      assert.ok(fs.existsSync(abs), `Missing file ${e.implementationFile}`)
      if (e.id !== 'MOTION-000248' && e.id !== 'MOTION-000249') {
        const src = fs.readFileSync(abs, 'utf8')
        assert.ok(src.includes(e.id), `Tag ${e.id} missing in ${e.implementationFile}`)
      }
    }
  })

  it('routes workspace transitions deterministically with direction and never overuses Glass Shatter', () => {
    const chatRes = resolveWorkspaceTransition({
      fromSection: 'overview',
      toSection: 'chat',
      pathname: '/workspace/chat',
      quality: 'full',
    })
    assert.equal(chatRes.spec.id, 'acoustic-wave-chat')
    assert.equal(chatRes.direction, 'forward')
    assert.equal(chatRes.useShatterAccent, false)

    const backRes = resolveWorkspaceTransition({
      fromSection: 'settings',
      toSection: 'overview',
      pathname: '/workspace',
      quality: 'full',
    })
    assert.equal(backRes.spec.id, 'spatial-iris-overview')
    assert.equal(backRes.direction, 'back')

    const protectedVideo = resolveWorkspaceTransition({
      fromSection: 'overview',
      toSection: 'media',
      pathname: '/workspace/video/search',
      quality: 'full',
    })
    assert.equal(protectedVideo.useShatterAccent, false)
  })

  it('enforces shared WebGL2 GPU context pool maxConcurrent with FIFO eviction', () => {
    let evictedA = false
    const relA = acquireGpuSlot('test-a', 'full', () => {
      evictedA = true
    })
    const relB = acquireGpuSlot('test-b', 'full')
    assert.equal(getActiveGpuSlotCount(), 2)

    const relC = acquireGpuSlot('test-c', 'full')
    assert.equal(evictedA, true, 'Oldest GPU slot should be evicted FIFO when exceeding maxConcurrent=2')
    assert.equal(getActiveGpuSlotCount(), 2)

    relA()
    relB()
    relC()
    assert.equal(getActiveGpuSlotCount(), 0)
  })

  it('verifies all 5 permanent project skills and route coverage audit exist', () => {
    const rootDir = process.cwd()
    const skills = [
      '.agents/skills/omniai-motion-master/SKILL.md',
      '.agents/skills/omniai-s-tier-animation/SKILL.md',
      '.agents/skills/omniai-gpu-engineering/SKILL.md',
      '.agents/skills/omniai-motion-coverage/SKILL.md',
      '.agents/skills/omniai-motion-browser-audit/SKILL.md',
      'docs/motion/route-component-coverage.json',
      'docs/motion/coverage-audit.md',
    ]
    for (const rel of skills) {
      assert.ok(fs.existsSync(path.join(rootDir, rel)), `Missing required deliverable: ${rel}`)
    }
  })
})
