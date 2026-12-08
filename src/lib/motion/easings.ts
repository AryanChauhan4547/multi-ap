/**
 * Osmo-inspired easing curves, timing tokens, and spring presets
 * shared across GSAP timelines, CSS transitions, and physics simulations.
 */

export const OSMO_EASE = {
  /** Signature Osmo editorial entrance — fast decisive acceleration, long silk settle */
  expoOut: 'power4.out',
  /** Crisp UI microinteraction curve (Emil Design Engineering) */
  snappyOut: 'power3.out',
  /** Symmetric panel wipe / curtain reveal */
  editorialInOut: 'power4.inOut',
  /** Tactile spring-like overshoot for magnetic / dock / tab indicators */
  elasticOut: 'elastic.out(1, 0.55)',
  /** Controlled back overshoot for popovers and command palette */
  backOut: 'back.out(1.4)',
  /** Smooth continuous scrub for ScrollTrigger */
  none: 'none',
} as const

export const CSS_EASE = {
  osmoExpo: 'cubic-bezier(0.16, 1, 0.3, 1)',
  osmoInOut: 'cubic-bezier(0.76, 0, 0.24, 1)',
  emilSnappy: 'cubic-bezier(0.22, 1, 0.36, 1)',
  emilQuick: 'cubic-bezier(0.2, 0, 0, 1)',
  springSoft: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
} as const

export const DURATION = {
  instant: 0.12,
  micro: 0.22,
  ui: 0.36,
  panel: 0.55,
  editorial: 0.78,
  cinematic: 1.05,
} as const

export interface SpringPreset {
  readonly stiffness: number
  readonly damping: number
  readonly mass: number
}

export const SPRING_PRESETS: Readonly<Record<'snappy' | 'gentle' | 'wobbly' | 'heavy' | 'cursor', SpringPreset>> = {
  snappy: { stiffness: 360, damping: 28, mass: 1 },
  gentle: { stiffness: 180, damping: 24, mass: 1 },
  wobbly: { stiffness: 220, damping: 14, mass: 1 },
  heavy: { stiffness: 140, damping: 26, mass: 1.6 },
  cursor: { stiffness: 280, damping: 24, mass: 0.7 },
}

/**
 * Single fixed-step damped spring integrator for zero-allocation physics loops.
 */
export function stepSpring(
  value: number,
  velocity: number,
  target: number,
  preset: SpringPreset,
  dtSec = 1 / 60,
): { value: number; velocity: number } {
  const clampedDt = Math.min(0.05, Math.max(0.001, dtSec))
  const force = (target - value) * preset.stiffness
  const dampingForce = velocity * preset.damping
  const accel = (force - dampingForce) / preset.mass
  const nextVel = velocity + accel * clampedDt
  const nextVal = value + nextVel * clampedDt
  return { value: nextVal, velocity: nextVel }
}
