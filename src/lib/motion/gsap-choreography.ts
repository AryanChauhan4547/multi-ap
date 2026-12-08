export type GsapChoreographyId =
  | 'gsap-context-panel-reveal'
  | 'gsap-quickto-pointer-glow'
  | 'gsap-scrolltrigger-batch'
  | 'gsap-timeline-morph-stage'
  | 'gsap-kinetic-drawer-spring'
  | 'gsap-modal-perspective-fold'
  | 'gsap-split-pane-momentum'
  | 'gsap-flip-card-detail'
  | 'gsap-elastic-pill-glide'
  | 'gsap-scroll-velocity-skew'
  | 'gsap-magnetic-icon-pull'
  | 'gsap-kinetic-badge-roll'
  | 'gsap-stagger-list-cascade'
  | 'gsap-tab-indicator-spring'
  | 'gsap-toast-stack-physics'
  | 'gsap-command-bar-drop'
  | 'gsap-stream-caret-pulse'
  | 'gsap-citation-sweep-highlight'
  | 'gsap-filter-chip-wave'
  | 'gsap-skeleton-shimmer-dissolve'

export interface GsapChoreographySpec {
  id: GsapChoreographyId
  motionId: string
  name: string
  tier: 'S+' | 'S'
  durationSec: number
  ease: string
  properties: readonly string[]
  behavior: string
}

export const GSAP_CHOREOGRAPHY_SPECS: Readonly<Record<GsapChoreographyId, GsapChoreographySpec>> = {
  'gsap-context-panel-reveal': {
    id: 'gsap-context-panel-reveal',
    motionId: 'MOTION-000377',
    name: 'GSAP Scoped Context Panel Reveal',
    tier: 'S+',
    durationSec: 0.34,
    ease: 'power4.out',
    properties: ['opacity', 'y', 'scale'],
    behavior: 'gsap.context()-scoped GPU panel arrival with clean revert on unmount',
  },
  'gsap-quickto-pointer-glow': {
    id: 'gsap-quickto-pointer-glow',
    motionId: 'MOTION-000378',
    name: 'GSAP quickTo 60fps Pointer Tracker',
    tier: 'S+',
    durationSec: 0.22,
    ease: 'power3.out',
    properties: ['x', 'y'],
    behavior: 'Allocation-free gsap.quickTo() pointer inertia tracking for interactive cards and spotlights',
  },
  'gsap-scrolltrigger-batch': {
    id: 'gsap-scrolltrigger-batch',
    motionId: 'MOTION-000379',
    name: 'GSAP ScrollTrigger Batch Cascade',
    tier: 'S+',
    durationSec: 0.42,
    ease: 'expo.out',
    properties: ['opacity', 'y'],
    behavior: 'Viewport-batched scroll reveal staggering visible cards in 35ms intervals',
  },
  'gsap-timeline-morph-stage': {
    id: 'gsap-timeline-morph-stage',
    motionId: 'MOTION-000380',
    name: 'GSAP Sequenced Timeline Stage Morph',
    tier: 'S+',
    durationSec: 0.48,
    ease: 'expo.out',
    properties: ['opacity', 'clipPath', 'y'],
    behavior: 'Master timeline orchestrating backdrop, header, and content layers with overlapping offsets',
  },
  'gsap-kinetic-drawer-spring': {
    id: 'gsap-kinetic-drawer-spring',
    motionId: 'MOTION-000381',
    name: 'GSAP Kinetic Drawer Spring Slide',
    tier: 'S+',
    durationSec: 0.32,
    ease: 'back.out(1.2)',
    properties: ['x', 'opacity'],
    behavior: 'Symmetrical slide-in/slide-out inspector drawer choreography',
  },
  'gsap-modal-perspective-fold': {
    id: 'gsap-modal-perspective-fold',
    motionId: 'MOTION-000382',
    name: 'GSAP 3D Perspective Dialog Fold',
    tier: 'S+',
    durationSec: 0.28,
    ease: 'power3.out',
    properties: ['rotateX', 'scale', 'opacity'],
    behavior: 'Subtle 3D perspective unfold on dialog open with crisp reverse fold on close',
  },
  'gsap-split-pane-momentum': {
    id: 'gsap-split-pane-momentum',
    motionId: 'MOTION-000383',
    name: 'GSAP Split-Pane Momentum Settle',
    tier: 'S',
    durationSec: 0.26,
    ease: 'power2.out',
    properties: ['x', 'opacity'],
    behavior: 'Smooth damped momentum settle when toggling dual-pane workspace splits',
  },
  'gsap-flip-card-detail': {
    id: 'gsap-flip-card-detail',
    motionId: 'MOTION-000384',
    name: 'GSAP FLIP Card-to-Detail Morph',
    tier: 'S+',
    durationSec: 0.38,
    ease: 'expo.inOut',
    properties: ['x', 'y', 'scaleX', 'scaleY'],
    behavior: 'Layout-invariant FLIP bounding-box interpolation between summary tile and detail panel',
  },
  'gsap-elastic-pill-glide': {
    id: 'gsap-elastic-pill-glide',
    motionId: 'MOTION-000385',
    name: 'GSAP Elastic Segmented Pill Glide',
    tier: 'S+',
    durationSec: 0.3,
    ease: 'back.out(1.4)',
    properties: ['x', 'width'],
    behavior: 'Spring-overshoot active pill glide tracking segmented workspace tabs',
  },
  'gsap-scroll-velocity-skew': {
    id: 'gsap-scroll-velocity-skew',
    motionId: 'MOTION-000386',
    name: 'GSAP Scroll-Velocity Micro-Skew',
    tier: 'S+',
    durationSec: 0.25,
    ease: 'power3.out',
    properties: ['skewY'],
    behavior: 'Clamped subtle skew reacting to fast gallery scroll velocity and settling smoothly to 0deg',
  },
  'gsap-magnetic-icon-pull': {
    id: 'gsap-magnetic-icon-pull',
    motionId: 'MOTION-000387',
    name: 'GSAP Magnetic Action Icon Pull',
    tier: 'S',
    durationSec: 0.24,
    ease: 'elastic.out(1, 0.55)',
    properties: ['x', 'y'],
    behavior: 'Bounded magnetic attraction on primary toolbar icons with elastic spring release',
  },
  'gsap-kinetic-badge-roll': {
    id: 'gsap-kinetic-badge-roll',
    motionId: 'MOTION-000388',
    name: 'GSAP Kinetic Counter Badge Roll',
    tier: 'S',
    durationSec: 0.28,
    ease: 'power3.out',
    properties: ['y', 'opacity'],
    behavior: 'Odometer-style vertical roll transition when live badge counters update',
  },
  'gsap-stagger-list-cascade': {
    id: 'gsap-stagger-list-cascade',
    motionId: 'MOTION-000389',
    name: 'GSAP Staggered List Row Cascade',
    tier: 'S',
    durationSec: 0.26,
    ease: 'power2.out',
    properties: ['opacity', 'y'],
    behavior: 'Crisp 28ms staggered row entrance for filtered history, audit, and search results',
  },
  'gsap-tab-indicator-spring': {
    id: 'gsap-tab-indicator-spring',
    motionId: 'MOTION-000390',
    name: 'GSAP Active Tab Hairline Spring',
    tier: 'S',
    durationSec: 0.26,
    ease: 'back.out(1.3)',
    properties: ['x', 'scaleX'],
    behavior: 'GPU scaleX/translateX hairline indicator snapping cleanly across navigation tabs',
  },
  'gsap-toast-stack-physics': {
    id: 'gsap-toast-stack-physics',
    motionId: 'MOTION-000391',
    name: 'GSAP Toast Stack Spring Physics',
    tier: 'S+',
    durationSec: 0.3,
    ease: 'back.out(1.35)',
    properties: ['y', 'scale', 'opacity'],
    behavior: 'Stacked notification entrance and smooth upward collapse on dismissal',
  },
  'gsap-command-bar-drop': {
    id: 'gsap-command-bar-drop',
    motionId: 'MOTION-000392',
    name: 'GSAP Command Palette Drop & Stagger',
    tier: 'S+',
    durationSec: 0.24,
    ease: 'expo.out',
    properties: ['y', 'scale', 'opacity'],
    behavior: 'Zero-jank Cmd+K command bar reveal with staggered action row highlights',
  },
  'gsap-stream-caret-pulse': {
    id: 'gsap-stream-caret-pulse',
    motionId: 'MOTION-000393',
    name: 'GSAP AI Streaming Caret Harmonic Pulse',
    tier: 'S',
    durationSec: 0.65,
    ease: 'sine.inOut',
    properties: ['opacity', 'scaleY'],
    behavior: 'Organic breathing pulse for active AI token streaming indicators',
  },
  'gsap-citation-sweep-highlight': {
    id: 'gsap-citation-sweep-highlight',
    motionId: 'MOTION-000394',
    name: 'GSAP Research Citation Sweep Highlight',
    tier: 'S',
    durationSec: 0.36,
    ease: 'power2.out',
    properties: ['opacity', 'x'],
    behavior: 'Directional luminous highlight sweep when jumping to a linked research citation',
  },
  'gsap-filter-chip-wave': {
    id: 'gsap-filter-chip-wave',
    motionId: 'MOTION-000395',
    name: 'GSAP Filter Chip Detent Wave',
    tier: 'S',
    durationSec: 0.22,
    ease: 'back.out(1.5)',
    properties: ['scale', 'y'],
    behavior: 'Tactile micro-bounce wave across selected filter chips and workspace tags',
  },
  'gsap-skeleton-shimmer-dissolve': {
    id: 'gsap-skeleton-shimmer-dissolve',
    motionId: 'MOTION-000396',
    name: 'GSAP Skeleton-to-Content Crossfade Dissolve',
    tier: 'S+',
    durationSec: 0.3,
    ease: 'power2.out',
    properties: ['opacity', 'y'],
    behavior: 'Seamless handoff from loading shimmer skeleton to hydrated interactive content',
  },
}

export function getGsapChoreographySpec(id: GsapChoreographyId): GsapChoreographySpec {
  return GSAP_CHOREOGRAPHY_SPECS[id]
}

export interface RunGsapChoreographyOptions {
  disabled?: boolean
  delay?: number
}

function buildFromVars(spec: GsapChoreographySpec): Record<string, string | number> {
  const from: Record<string, string | number> = {}
  for (const prop of spec.properties) {
    if (prop === 'opacity') from.opacity = 0
    else if (prop === 'y') from.y = 14
    else if (prop === 'x') from.x = -12
    else if (prop === 'scale') from.scale = 0.96
    else if (prop === 'scaleX') from.scaleX = 0.94
    else if (prop === 'scaleY') from.scaleY = 0.94
    else if (prop === 'rotateX') from.rotateX = -8
    else if (prop === 'skewY') from.skewY = 2
    else if (prop === 'clipPath') from.clipPath = 'inset(0% 0% 12% 0%)'
  }
  return from
}

function buildToVars(spec: GsapChoreographySpec, delay: number): Record<string, string | number> {
  const to: Record<string, string | number> = {
    duration: spec.durationSec,
    ease: spec.ease,
    delay,
    clearProps: 'transform,clipPath',
  }
  for (const prop of spec.properties) {
    if (prop === 'opacity') to.opacity = 1
    else if (prop === 'y') to.y = 0
    else if (prop === 'x') to.x = 0
    else if (prop === 'scale') to.scale = 1
    else if (prop === 'scaleX') to.scaleX = 1
    else if (prop === 'scaleY') to.scaleY = 1
    else if (prop === 'rotateX') to.rotateX = 0
    else if (prop === 'skewY') to.skewY = 0
    else if (prop === 'clipPath') to.clipPath = 'inset(0% 0% 0% 0%)'
  }
  return to
}

/**
 * Executes a scoped GSAP choreography spec on a live browser element using `gsap.context()`.
 * Safely no-ops on SSR, when disabled (static/reduced-motion), or when element is null.
 * Returns a synchronous cleanup function that reverts the GSAP context on unmount.
 */
export function runGsapChoreography(
  id: GsapChoreographyId,
  element: HTMLElement | null,
  options: RunGsapChoreographyOptions = {},
): () => void {
  if (options.disabled || !element || typeof window === 'undefined') {
    return () => {}
  }

  const spec = GSAP_CHOREOGRAPHY_SPECS[id]
  let cancelled = false
  let revertCtx: (() => void) | null = null

  void import('gsap')
    .then((mod) => {
      if (cancelled) return
      const gsap = mod.default ?? mod.gsap
      if (!gsap || typeof gsap.context !== 'function') return
      const fromVars = buildFromVars(spec)
      const toVars = buildToVars(spec, options.delay ?? 0)
      const ctx = gsap.context(() => {
        gsap.fromTo(element, fromVars, toVars)
      }, element)
      revertCtx = () => ctx.revert()
    })
    .catch(() => {
      // Non-fatal fallback: element remains visible at rest
    })

  return () => {
    cancelled = true
    revertCtx?.()
    revertCtx = null
  }
}
