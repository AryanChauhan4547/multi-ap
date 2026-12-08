import type {
  DeviceCapabilitySnapshot,
  DevicePerformanceTier,
  FramePacingMetrics,
  MotionPreference,
  MotionQuality,
} from './types.ts'

export interface CapabilityInputs {
  prefersReducedMotion: boolean
  isTouchPrimary: boolean
  saveData: boolean
  hardwareConcurrency: number
  deviceMemoryGb: number | null
  viewportWidth: number
  devicePixelRatio: number
  webglSupported: boolean
}

export function classifyDeviceCapabilities(inputs: CapabilityInputs): DeviceCapabilitySnapshot {
  let tier: DevicePerformanceTier = 'high'

  const isSmallMobile = inputs.viewportWidth > 0 && inputs.viewportWidth < 640
  const veryLowCores = inputs.hardwareConcurrency > 0 && inputs.hardwareConcurrency <= 2
  const lowCores = inputs.hardwareConcurrency > 0 && inputs.hardwareConcurrency <= 4
  const veryLowRam = inputs.deviceMemoryGb !== null && inputs.deviceMemoryGb <= 2
  const lowRam = inputs.deviceMemoryGb !== null && inputs.deviceMemoryGb <= 4

  if (
    inputs.prefersReducedMotion ||
    inputs.saveData ||
    veryLowRam ||
    veryLowCores ||
    (isSmallMobile && lowCores && lowRam)
  ) {
    tier = 'constrained'
  } else if (inputs.isTouchPrimary || (lowCores && lowRam) || (!inputs.webglSupported && isSmallMobile)) {
    tier = 'medium'
  }

  const recommendedQuality: MotionQuality =
    tier === 'constrained' ? 'static' : tier === 'medium' ? 'balanced' : 'full'

  return {
    ...inputs,
    tier,
    recommendedQuality,
  }
}

export const MOTION_PREFERENCE_ORDER: readonly MotionPreference[] = [
  'auto',
  'full',
  'reduced',
  'static',
]

export function getNextMotionPreference(current: MotionPreference): MotionPreference {
  const idx = MOTION_PREFERENCE_ORDER.indexOf(current)
  return MOTION_PREFERENCE_ORDER[(idx + 1) % MOTION_PREFERENCE_ORDER.length] ?? 'auto'
}

export function resolveEffectiveQuality(
  preference: MotionPreference,
  snapshot: DeviceCapabilitySnapshot,
  adaptiveStepDown: 0 | 1 | 2 = 0,
): MotionQuality {
  // The explicit site-level `full` preference is an opt-in override. `auto`
  // continues to honor the OS reduced-motion setting by default.
  if (snapshot.prefersReducedMotion && preference !== 'full') return 'static'
  if (preference === 'static' || preference === 'reduced') return 'static'
  if (preference === 'full') return 'full'

  // 'auto' mode: start from device recommendation, then apply adaptive frame-pacing step-down
  const order: MotionQuality[] = ['full', 'balanced', 'static']
  const baseIdx = order.indexOf(snapshot.recommendedQuality)
  const nextIdx = Math.min(order.length - 1, baseIdx + adaptiveStepDown)
  return order[nextIdx] ?? 'static'
}

export function detectBrowserCapabilities(): DeviceCapabilitySnapshot {
  if (typeof window === 'undefined') {
    return classifyDeviceCapabilities({
      prefersReducedMotion: false,
      isTouchPrimary: false,
      saveData: false,
      hardwareConcurrency: 8,
      deviceMemoryGb: 8,
      viewportWidth: 1440,
      devicePixelRatio: 1,
      webglSupported: true,
    })
  }

  const prefersReducedMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches

  const isTouchPrimary =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches

  const nav = navigator as Navigator & {
    deviceMemory?: number
    connection?: { saveData?: boolean }
  }

  let webglSupported = false
  try {
    const canvas = document.createElement('canvas')
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl')
    webglSupported = Boolean(gl)
    if (gl && 'getExtension' in gl) {
      const ext = gl.getExtension('WEBGL_lose_context')
      ext?.loseContext()
    }
  } catch {
    webglSupported = false
  }

  return classifyDeviceCapabilities({
    prefersReducedMotion,
    isTouchPrimary,
    saveData: Boolean(nav.connection?.saveData),
    hardwareConcurrency:
      typeof navigator.hardwareConcurrency === 'number' && navigator.hardwareConcurrency > 0
        ? navigator.hardwareConcurrency
        : 8,
    deviceMemoryGb: typeof nav.deviceMemory === 'number' ? nav.deviceMemory : null,
    viewportWidth: window.innerWidth,
    devicePixelRatio: Math.min(2, window.devicePixelRatio || 1),
    webglSupported,
  })
}

export function computeFramePacingMetrics(frameDeltasMs: readonly number[]): FramePacingMetrics {
  const valid = frameDeltasMs.filter((d) => Number.isFinite(d) && d > 0 && d < 250)
  if (valid.length === 0) {
    return { currentFps: 0, avgFrameMs: 0, p95FrameMs: 0, droppedFrames: 0, sampleCount: 0 }
  }

  const sum = valid.reduce((acc, v) => acc + v, 0)
  const avgFrameMs = sum / valid.length
  const sorted = [...valid].sort((a, b) => a - b)
  const p95Index = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))
  const p95FrameMs = sorted[p95Index] ?? avgFrameMs
  const droppedFrames = valid.filter((d) => d > 22).length
  const currentFps = Math.min(120, Math.round(1000 / Math.max(8, avgFrameMs)))

  return {
    currentFps,
    avgFrameMs: Number(avgFrameMs.toFixed(2)),
    p95FrameMs: Number(p95FrameMs.toFixed(2)),
    droppedFrames,
    sampleCount: valid.length,
  }
}

/**
 * Hysteresis controller: requires consecutive slow windows before stepping down quality,
 * preventing oscillation between Full, Balanced, and Static modes.
 */
export function evaluateAdaptiveStepDown(
  currentStep: 0 | 1 | 2,
  consecutiveSlowWindows: number,
  metrics: FramePacingMetrics,
): { nextStep: 0 | 1 | 2; nextSlowWindows: number } {
  if (metrics.sampleCount < 20) {
    return { nextStep: currentStep, nextSlowWindows: consecutiveSlowWindows }
  }

  const isSlow = metrics.avgFrameMs > 24 || metrics.p95FrameMs > 36
  if (!isSlow) {
    return { nextStep: currentStep, nextSlowWindows: 0 }
  }

  const nextSlow = consecutiveSlowWindows + 1
  if (nextSlow >= 2 && currentStep < 2) {
    return {
      nextStep: (currentStep + 1) as 0 | 1 | 2,
      nextSlowWindows: 0,
    }
  }

  return { nextStep: currentStep, nextSlowWindows: nextSlow }
}
