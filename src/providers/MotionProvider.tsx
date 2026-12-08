'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import {
  computeFramePacingMetrics,
  detectBrowserCapabilities,
  evaluateAdaptiveStepDown,
  resolveEffectiveQuality,
  type DeviceCapabilitySnapshot,
  type FramePacingMetrics,
  type MotionPreference,
  type MotionQuality,
} from '@/lib/motion'

const MOTION_PREF_KEY = 'omniai-motion-preference'
const MOTION_MIGRATION_KEY = 'omniai-motion-v3-enable-all'
const MOTION_PAUSED_KEY = 'omniai-motion-paused'

interface MotionContextValue {
  preference: MotionPreference
  setPreference: (pref: MotionPreference) => void
  isPaused: boolean
  togglePaused: () => void
  capabilities: DeviceCapabilitySnapshot
  effectiveQuality: MotionQuality
  isPageVisible: boolean
  activeEffects: number
  registerActiveEffect: () => () => void
  frameMetrics: FramePacingMetrics
  setMonitoringEnabled: (enabled: boolean) => void
}

const DEFAULT_CAPABILITIES: DeviceCapabilitySnapshot = {
  prefersReducedMotion: false,
  isTouchPrimary: false,
  saveData: false,
  hardwareConcurrency: 8,
  deviceMemoryGb: 8,
  viewportWidth: 1440,
  devicePixelRatio: 1,
  webglSupported: true,
  tier: 'high',
  recommendedQuality: 'full',
}

const EMPTY_METRICS: FramePacingMetrics = {
  currentFps: 0,
  avgFrameMs: 0,
  p95FrameMs: 0,
  droppedFrames: 0,
  sampleCount: 0,
}

const MotionContext = createContext<MotionContextValue | null>(null)

function isMotionPreference(val: unknown): val is MotionPreference {
  return val === 'auto' || val === 'full' || val === 'reduced' || val === 'static'
}

export function MotionProvider({ children }: { children: ReactNode }) {
  const [preference, setPreferenceState] = useState<MotionPreference>('auto')
  const [isPaused, setIsPaused] = useState(false)
  const [dismissedBanner, setDismissedBanner] = useState(false)
  const [capabilities, setCapabilities] = useState<DeviceCapabilitySnapshot>(DEFAULT_CAPABILITIES)
  const [adaptiveStepDown, setAdaptiveStepDown] = useState<0 | 1 | 2>(0)
  const [isPageVisible, setIsPageVisible] = useState(true)
  const [activeEffects, setActiveEffects] = useState(0)
  const [monitoringEnabled, setMonitoringEnabled] = useState(false)
  const [frameMetrics, setFrameMetrics] = useState<FramePacingMetrics>(EMPTY_METRICS)

  const slowWindowsRef = useRef(0)
  const stepDownRef = useRef<0 | 1 | 2>(0)

  useEffect(() => {
    try {
      const migrated = window.localStorage.getItem(MOTION_MIGRATION_KEY)
      if (!migrated) {
        // Clear any orphaned pause/reduced state and unlock full animations
        window.localStorage.removeItem(MOTION_PAUSED_KEY)
        window.localStorage.setItem(MOTION_PREF_KEY, 'full')
        window.localStorage.setItem(MOTION_MIGRATION_KEY, '1')
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setIsPaused(false)
        setPreferenceState('full')
      } else {
        const saved = window.localStorage.getItem(MOTION_PREF_KEY)
        if (isMotionPreference(saved)) {
          setPreferenceState(saved)
        }
        if (saved !== 'full' && window.localStorage.getItem(MOTION_PAUSED_KEY) === '1') {
          setIsPaused(true)
        }
      }
    } catch {
      // Ignore storage access errors
    }

    const updateCaps = () => setCapabilities(detectBrowserCapabilities())
    updateCaps()

    const mqReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    const mqPointer = window.matchMedia?.('(pointer: coarse)')
    mqReduced?.addEventListener?.('change', updateCaps)
    mqPointer?.addEventListener?.('change', updateCaps)
    window.addEventListener('resize', updateCaps, { passive: true })

    const onVisibility = () => setIsPageVisible(document.visibilityState === 'visible')
    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      mqReduced?.removeEventListener?.('change', updateCaps)
      mqPointer?.removeEventListener?.('change', updateCaps)
      window.removeEventListener('resize', updateCaps)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [])

  const setPreference = useCallback((next: MotionPreference) => {
    setPreferenceState(next)
    stepDownRef.current = 0
    slowWindowsRef.current = 0
    setAdaptiveStepDown(0)
    if (next === 'full' || next === 'auto') {
      setIsPaused(false)
    }
    try {
      window.localStorage.setItem(MOTION_PREF_KEY, next)
      if (next === 'full' || next === 'auto') {
        window.localStorage.removeItem(MOTION_PAUSED_KEY)
      }
    } catch {
      // Ignore storage write errors
    }
  }, [])

  const effectiveQuality = useMemo<MotionQuality>(() => {
    if (isPaused) return 'static'
    // Cap adaptive step-down at 1 ('balanced') for capable devices so transient jank never freezes all animations
    const boundedStep = (capabilities.tier === 'high' ? Math.min(1, adaptiveStepDown) : adaptiveStepDown) as 0 | 1 | 2
    const effectiveCapabilities =
      preference === 'full' && capabilities.prefersReducedMotion
        ? { ...capabilities, prefersReducedMotion: false }
        : capabilities
    return resolveEffectiveQuality(preference, effectiveCapabilities, boundedStep)
  }, [adaptiveStepDown, capabilities, isPaused, preference])

  const [motionFeedback, setMotionFeedback] = useState<string | null>(null)
  const feedbackTimerRef = useRef<number>(0)

  const flashMotionFeedback = useCallback((label: string) => {
    if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current)
    setMotionFeedback(label)
    feedbackTimerRef.current = window.setTimeout(() => {
      setMotionFeedback(null)
    }, 1100)
  }, [])

  const togglePaused = useCallback(() => {
    if (capabilities.prefersReducedMotion && preference !== 'full') {
      flashMotionFeedback('OS Reduce Motion active')
      return
    }
    const isEffectivelyStatic = effectiveQuality === 'static'
    if (isEffectivelyStatic) {
      setIsPaused(false)
      setDismissedBanner(true)
      try {
        window.localStorage.setItem(MOTION_PAUSED_KEY, '0')
      } catch {
        // Ignore storage write errors
      }
      setPreference('full')
      flashMotionFeedback('Animations enabled')
      return
    }

    setIsPaused(true)
    try {
      window.localStorage.setItem(MOTION_PAUSED_KEY, '1')
    } catch {
      // Ignore storage write errors
    }
    flashMotionFeedback('Animations paused')
  }, [capabilities.prefersReducedMotion, effectiveQuality, flashMotionFeedback, preference, setPreference])

  useEffect(() => {
    if (typeof document === 'undefined') return
    document.documentElement.dataset.motionQuality = effectiveQuality
    if (preference === 'full' && !isPaused) {
      document.documentElement.dataset.motionOverride = 'full'
    } else {
      delete document.documentElement.dataset.motionOverride
    }
    return () => {
      delete document.documentElement.dataset.motionOverride
      delete document.documentElement.dataset.motionQuality
    }
  }, [capabilities.prefersReducedMotion, effectiveQuality, isPaused, preference])

  const registerActiveEffect = useCallback(() => {
    setActiveEffects((c) => c + 1)
    return () => setActiveEffects((c) => Math.max(0, c - 1))
  }, [])

  // Only run real RAF frame-pacing measurement when monitoring is requested or animated effects are active
  useEffect(() => {
    if (!isPageVisible || (!monitoringEnabled && (activeEffects === 0 || effectiveQuality === 'static'))) {
      return
    }

    let rafId = 0
    let lastTs = performance.now()
    const deltas: number[] = []
    let lastReportTs = lastTs

    const tick = (now: number) => {
      const dt = now - lastTs
      lastTs = now
      if (dt > 0 && dt < 250) {
        deltas.push(dt)
        if (deltas.length > 60) deltas.shift()
      }

      if (now - lastReportTs >= 900 && deltas.length >= 12) {
        lastReportTs = now
        const metrics = computeFramePacingMetrics(deltas)
        setFrameMetrics(metrics)

        if (preference === 'auto') {
          const decision = evaluateAdaptiveStepDown(stepDownRef.current, slowWindowsRef.current, metrics)
          slowWindowsRef.current = decision.nextSlowWindows
          if (decision.nextStep !== stepDownRef.current) {
            stepDownRef.current = decision.nextStep
            setAdaptiveStepDown(decision.nextStep)
          }
        }
      }

      rafId = window.requestAnimationFrame(tick)
    }

    rafId = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(rafId)
  }, [activeEffects, effectiveQuality, isPageVisible, monitoringEnabled, preference])

  const value = useMemo<MotionContextValue>(
    () => ({
      preference,
      setPreference,
      isPaused,
      togglePaused,
      capabilities,
      effectiveQuality,
      isPageVisible,
      activeEffects,
      registerActiveEffect,
      frameMetrics,
      setMonitoringEnabled,
    }),
    [
      activeEffects,
      capabilities,
      effectiveQuality,
      frameMetrics,
      isPageVisible,
      isPaused,
      preference,
      registerActiveEffect,
      setPreference,
      togglePaused,
    ],
  )

  const showReducedMotionNotice =
    capabilities.prefersReducedMotion && preference !== 'full' && effectiveQuality === 'static' && !isPaused && !dismissedBanner

  return (
    <MotionContext.Provider value={value}>
      {children}
      {showReducedMotionNotice && (
        <div
          role="status"
          aria-live="polite"
          data-reduced-motion-notice="true"
          style={{
            position: 'fixed',
            bottom: '16px',
            right: '16px',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            maxWidth: '24rem',
            padding: '10px 14px',
            borderRadius: '12px',
          }}
          className="border border-[var(--ds-line-strong)] bg-[var(--ds-panel)] text-xs text-[var(--ds-text)] shadow-lg"
        >
          <span className="text-[var(--ds-text-2)]">Reduced motion active (OS setting)</span>
          <button
            type="button"
            onClick={() => {
              setPreference('full')
              setDismissedBanner(true)
              flashMotionFeedback('All animations enabled')
            }}
            style={{ padding: '3px 8px', borderRadius: '6px', flexShrink: 0, cursor: 'pointer' }}
            className="border border-[var(--ds-line-strong)] bg-[var(--ds-surface-2)] text-[11px] font-medium text-[var(--ds-text)] hover:bg-[var(--ds-hover)]"
          >
            Enable all animations
          </button>
          <button
            type="button"
            onClick={() => setDismissedBanner(true)}
            aria-label="Dismiss reduced motion notice"
            style={{ padding: '2px 6px', borderRadius: '6px', flexShrink: 0, cursor: 'pointer' }}
            className="text-[var(--ds-text-3)] hover:bg-[var(--ds-hover)] hover:text-[var(--ds-text)]"
          >
            ×
          </button>
        </div>
      )}
      {motionFeedback && (
        <div
          role="status"
          aria-live="polite"
          data-motion-id="MOTION-0150"
          style={{
            position: 'fixed',
            bottom: '18px',
            right: '18px',
            zIndex: 9999,
            padding: '7px 12px',
            borderRadius: '9999px',
            pointerEvents: 'none',
            animation: 'omniChipPop 220ms cubic-bezier(0.34, 1.56, 0.64, 1) both',
          }}
          className="border border-[var(--ds-line-strong)] bg-[var(--ds-panel)] text-xs font-medium text-[var(--ds-text)] shadow-lg"
        >
          {motionFeedback}
        </div>
      )}
    </MotionContext.Provider>
  )
}

export function useMotion(): MotionContextValue {
  const ctx = useContext(MotionContext)
  if (!ctx) {
    return {
      preference: 'auto',
      setPreference: () => {},
      isPaused: false,
      togglePaused: () => {},
      capabilities: DEFAULT_CAPABILITIES,
      effectiveQuality: 'full',
      isPageVisible: true,
      activeEffects: 0,
      registerActiveEffect: () => () => {},
      frameMetrics: EMPTY_METRICS,
      setMonitoringEnabled: () => {},
    }
  }
  return ctx
}
