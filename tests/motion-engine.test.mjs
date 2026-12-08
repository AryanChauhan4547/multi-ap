import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  classifyDeviceCapabilities,
  computeFramePacingMetrics,
  EFFECT_LIST,
  EFFECT_REGISTRY,
  evaluateAdaptiveStepDown,
  getNextMotionPreference,
  getRouteMotionPolicy,
  isEffectAllowedOnRoute,
  OSMO_EASE,
  resolveEffectiveQuality,
  SPRING_PRESETS,
  stepSpring,
} from '../src/lib/motion/index.ts'

describe('Shared Cinematic Interaction Engine (100-Effect Registry)', () => {
  it('registers all 100 distinct effects numbered 01 through 100 with complete metadata', () => {
    assert.equal(EFFECT_LIST.length, 100)

    const uniqueIds = new Set(EFFECT_LIST.map((e) => e.id))
    assert.equal(uniqueIds.size, 100, 'All 100 effect IDs must be unique')

    const expectedNumbers = Array.from({ length: 100 }, (_, i) => String(i + 1).padStart(2, '0'))
    const actualNumbers = EFFECT_LIST.map((e) => e.number).sort((a, b) => Number(a) - Number(b))
    assert.deepEqual(actualNumbers, expectedNumbers)

    const originalTen = [
      'glass-shatter',
      'silk-page',
      'flashlight-mode',
      'pour-scroll',
      'pond-ripple',
      'photo-trail',
      'sunset-scroll',
      'follow-text',
      'book-flip',
      'liquid-glass',
    ]
    for (const id of originalTen) {
      assert.ok(EFFECT_REGISTRY[id], `Missing original effect ${id}`)
    }

    for (const effect of EFFECT_LIST) {
      assert.ok(effect.name.length > 0, `Missing name for ${effect.id}`)
      assert.ok(effect.component.length > 0, `Missing component for ${effect.id}`)
      assert.ok(effect.mountedRoutes.length > 0, `Missing mountedRoutes for ${effect.id}`)
      assert.ok(effect.targetElement.includes(effect.id), `targetElement should reference ${effect.id}`)
      assert.ok(effect.trigger.length > 0, `Missing trigger for ${effect.id}`)
      assert.ok(effect.lifecycle.length > 0, `Missing lifecycle for ${effect.id}`)
      assert.ok(effect.dependencies.length > 0, `Missing dependencies for ${effect.id}`)
      assert.ok(effect.accessibility.length > 0, `Missing accessibility for ${effect.id}`)
      assert.ok(effect.mobileFallback.length > 0, `Missing mobileFallback for ${effect.id}`)
      assert.ok(effect.browserTestRef.length > 0, `Missing browserTestRef for ${effect.id}`)
    }
  })

  it('classifies constrained mobile, reduced-motion, and Save-Data devices to static fallback', () => {
    const slowPhone = classifyDeviceCapabilities({
      prefersReducedMotion: false,
      isTouchPrimary: true,
      saveData: false,
      hardwareConcurrency: 4,
      deviceMemoryGb: 2,
      viewportWidth: 390,
      devicePixelRatio: 2,
      webglSupported: true,
    })
    assert.equal(slowPhone.tier, 'constrained')
    assert.equal(slowPhone.recommendedQuality, 'static')

    const reducedMotionDesktop = classifyDeviceCapabilities({
      prefersReducedMotion: true,
      isTouchPrimary: false,
      saveData: false,
      hardwareConcurrency: 12,
      deviceMemoryGb: 16,
      viewportWidth: 1440,
      devicePixelRatio: 2,
      webglSupported: true,
    })
    assert.equal(reducedMotionDesktop.recommendedQuality, 'static')
    assert.equal(
      resolveEffectiveQuality('auto', reducedMotionDesktop, 0),
      'static',
      'Auto mode must honor OS prefers-reduced-motion: reduce',
    )
    assert.equal(
      resolveEffectiveQuality('full', reducedMotionDesktop, 0),
      'full',
      'Explicit user/QA full-motion override may opt back in to full motion',
    )

    const fastDesktop = classifyDeviceCapabilities({
      prefersReducedMotion: false,
      isTouchPrimary: false,
      saveData: false,
      hardwareConcurrency: 10,
      deviceMemoryGb: 16,
      viewportWidth: 1440,
      devicePixelRatio: 2,
      webglSupported: true,
    })
    assert.equal(fastDesktop.tier, 'high')
    assert.equal(fastDesktop.recommendedQuality, 'full')
    assert.equal(resolveEffectiveQuality('auto', fastDesktop, 0), 'full')
    assert.equal(resolveEffectiveQuality('auto', fastDesktop, 1), 'balanced')
    assert.equal(resolveEffectiveQuality('auto', fastDesktop, 2), 'static')
    assert.equal(resolveEffectiveQuality('reduced', fastDesktop, 0), 'static')
  })

  it('computes real frame-pacing metrics and applies hysteresis before stepping down quality', () => {
    const smoothDeltas = Array.from({ length: 40 }, () => 16.6)
    const smoothMetrics = computeFramePacingMetrics(smoothDeltas)
    assert.ok(smoothMetrics.currentFps >= 58 && smoothMetrics.currentFps <= 62)
    assert.equal(smoothMetrics.droppedFrames, 0)

    const slowDeltas = Array.from({ length: 40 }, () => 31.5)
    const slowMetrics = computeFramePacingMetrics(slowDeltas)
    assert.equal(slowMetrics.droppedFrames, 40)

    const step1 = evaluateAdaptiveStepDown(0, 0, slowMetrics)
    assert.equal(step1.nextStep, 0)
    assert.equal(step1.nextSlowWindows, 1)

    const step2 = evaluateAdaptiveStepDown(step1.nextStep, step1.nextSlowWindows, slowMetrics)
    assert.equal(step2.nextStep, 1)
    assert.equal(step2.nextSlowWindows, 0)
  })

  it('enforces route-level motion policies isolating Admin and Protected Video Search from heavy GPU effects', () => {
    const adminPolicy = getRouteMotionPolicy('/admin/users')
    assert.equal(adminPolicy.maxQuality, 'balanced')
    assert.equal(isEffectAllowedOnRoute('silk-page', '/admin'), false)
    assert.equal(isEffectAllowedOnRoute('fluid-shader-distortion', '/admin'), false)
    assert.equal(isEffectAllowedOnRoute('glass-shatter', '/admin'), false)
    assert.equal(isEffectAllowedOnRoute('elastic-tab-indicator', '/admin'), true)
    assert.equal(isEffectAllowedOnRoute('success-checkmark-drawing', '/admin'), true)

    assert.equal(isEffectAllowedOnRoute('pond-ripple', '/workspace/video/search'), false)
    assert.equal(isEffectAllowedOnRoute('liquid-glass', '/workspace/video/search'), true)
    assert.equal(isEffectAllowedOnRoute('liquid-glass', '/workspace/chat'), true)
    assert.equal(isEffectAllowedOnRoute('book-flip', '/workspace/research'), true)
    assert.equal(isEffectAllowedOnRoute('silk-page', '/workspace/ai-studio'), true)
    assert.equal(isEffectAllowedOnRoute('masked-text-reveal', '/auth'), true)
    assert.equal(isEffectAllowedOnRoute('glass-shatter', '/'), true)
  })

  it('defaults modern/unidentified browsers to full quality instead of static', () => {
    const unknownBrowser = classifyDeviceCapabilities({
      prefersReducedMotion: false,
      isTouchPrimary: false,
      saveData: false,
      hardwareConcurrency: 8,
      deviceMemoryGb: null,
      viewportWidth: 1280,
      devicePixelRatio: 2,
      webglSupported: true,
    })
    assert.equal(unknownBrowser.tier, 'high')
    assert.equal(unknownBrowser.recommendedQuality, 'full')
    assert.equal(resolveEffectiveQuality('auto', unknownBrowser, 0), 'full')
  })

  it('cycles motion preferences auto -> full -> reduced -> static and never bypasses OS prefers-reduced-motion', () => {
    const reducedMotionOs = classifyDeviceCapabilities({
      prefersReducedMotion: true,
      isTouchPrimary: false,
      saveData: false,
      hardwareConcurrency: 8,
      deviceMemoryGb: 8,
      viewportWidth: 1440,
      devicePixelRatio: 2,
      webglSupported: true,
    })

    // OS prefers-reduced-motion: reduce honors static in auto/reduced/static, while explicit 'full' opts back in
    assert.equal(resolveEffectiveQuality('auto', reducedMotionOs, 0), 'static')
    assert.equal(resolveEffectiveQuality('full', reducedMotionOs, 0), 'full')
    assert.equal(resolveEffectiveQuality('reduced', reducedMotionOs, 0), 'static')
    assert.equal(resolveEffectiveQuality('static', reducedMotionOs, 0), 'static')

    const constrainedNoReduce = classifyDeviceCapabilities({
      prefersReducedMotion: false,
      isTouchPrimary: false,
      saveData: true,
      hardwareConcurrency: 4,
      deviceMemoryGb: 2,
      viewportWidth: 390,
      devicePixelRatio: 2,
      webglSupported: false,
    })

    assert.equal(resolveEffectiveQuality('auto', constrainedNoReduce, 0), 'static')
    const step1 = getNextMotionPreference('auto')
    assert.equal(step1, 'full')
    assert.equal(resolveEffectiveQuality(step1, constrainedNoReduce, 0), 'full')
    const step2 = getNextMotionPreference(step1)
    assert.equal(step2, 'reduced')
    assert.equal(resolveEffectiveQuality(step2, constrainedNoReduce, 0), 'static')
    const step3 = getNextMotionPreference(step2)
    assert.equal(step3, 'static')
    assert.equal(resolveEffectiveQuality(step3, constrainedNoReduce, 0), 'static')
    assert.equal(getNextMotionPreference(step3), 'auto')
  })

  it('provides deterministic spring integration and Osmo easing tokens', () => {
    assert.equal(OSMO_EASE.expoOut, 'power4.out')
    let val = 0
    let vel = 0
    for (let i = 0; i < 120; i += 1) {
      const next = stepSpring(val, vel, 100, SPRING_PRESETS.snappy, 1 / 60)
      val = next.value
      vel = next.velocity
    }
    assert.ok(Math.abs(val - 100) < 0.5, `Spring should converge near target, got ${val}`)
  })
})
