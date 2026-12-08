export type MotionQuality = 'full' | 'balanced' | 'static'

export type MotionPreference = 'auto' | 'full' | 'reduced' | 'static'

export type DevicePerformanceTier = 'high' | 'medium' | 'constrained'

export type EffectCategory =
  | 'original'
  | 'transition'
  | 'cursor-physics'
  | 'scroll'
  | 'typography'
  | 'webgl-visual'
  | 'gallery'
  | 'navigation'
  | 'ai-workflow'
  | 'app-interaction'

export type PerformanceTier = 'light-css' | 'medium-dom-gsap' | 'heavy-canvas-2d' | 'heavy-webgl-gpu'

export type VerificationStatus = 'pending' | 'implemented' | 'mounted' | 'verified'

export type EffectId =
  // 01–10: Original Cinematic Effects
  | 'glass-shatter'
  | 'silk-page'
  | 'flashlight-mode'
  | 'pour-scroll'
  | 'pond-ripple'
  | 'photo-trail'
  | 'sunset-scroll'
  | 'follow-text'
  | 'book-flip'
  | 'liquid-glass'
  // 11–20: Advanced Page Transitions
  | 'curtain-reveal'
  | 'cube-3d-transition'
  | 'pixel-dissolve'
  | 'liquid-morph-transition'
  | 'masked-window-reveal'
  | 'circular-iris-transition'
  | 'paper-fold-transition'
  | 'perspective-zoom-transition'
  | 'shared-element-morph'
  | 'horizontal-panel-wipe'
  // 21–30: Cursor & Physics
  | 'magnetic-buttons'
  | 'elastic-cursor'
  | 'cursor-inertia'
  | 'gooey-cursor-trail'
  | 'particle-attraction'
  | 'repulsion-field'
  | 'spring-physics'
  | 'cursor-image-lens'
  | 'interactive-gravity-field'
  | 'cursor-momentum-tilt'
  // 31–40: Advanced Scroll
  | 'multi-layer-parallax'
  | 'card-stack-3d'
  | 'horizontal-scroll-gallery'
  | 'scroll-driven-camera'
  | 'scroll-controlled-video'
  | 'elastic-scroll-grid'
  | 'sticky-chapter-reveal'
  | 'scroll-driven-svg-drawing'
  | 'radial-scroll-carousel'
  | 'scroll-driven-zoom-tunnel'
  // 41–50: Kinetic Typography
  | 'masked-text-reveal'
  | 'character-stagger'
  | 'word-cascade'
  | 'text-scramble'
  | 'rolling-text'
  | 'wave-typography'
  | 'variable-font-morph'
  | 'text-outline-drawing'
  | 'radial-text-marquee'
  | 'perspective-text-rotation'
  // 51–60: Advanced WebGL & Visual Effects
  | 'orbit-system-3d'
  | 'fluid-shader-distortion'
  | 'interactive-particle-cloud'
  | 'procedural-fabric-waves'
  | 'optical-refraction-lens'
  | 'dynamic-caustic-lighting'
  | 'gpu-smoke-simulation'
  | 'interactive-voxel-field'
  | 'metaball-morphing'
  | 'procedural-ink-diffusion'
  // 61–70: Images & Galleries
  | 'infinite-draggable-gallery'
  | 'image-displacement-reveal'
  | 'cover-flow-3d'
  | 'layered-image-slider'
  | 'masonry-layout-morph'
  | 'image-accordion'
  | 'filmstrip-motion'
  | 'image-lens-zoom'
  | 'polaroid-scatter'
  | 'depth-tiles-carousel'
  // 71–80: Navigation & Control Motion
  | 'expanding-navigation'
  | 'morphing-menu-icon'
  | 'elastic-tab-indicator'
  | 'staggered-dropdown'
  | 'sidebar-accordion-motion'
  | 'command-palette-reveal'
  | 'contextual-popover-morph'
  | 'dock-magnification'
  | 'breadcrumb-slide-transition'
  | 'animated-segmented-control'
  // 81–90: AI & Workflow Animations
  | 'streaming-text-reveal'
  | 'agent-activity-pulse'
  | 'workflow-signal-propagation'
  | 'node-connection-drawing'
  | 'task-completion-morph'
  | 'approval-gate-transition'
  | 'model-selection-morph'
  | 'live-progress-ring'
  | 'message-layout-transition'
  | 'execution-timeline-animation'
  // 91–100: Advanced Application Interactions
  | 'animated-chart-morph'
  | 'data-flow-particles'
  | 'drag-and-drop-inertia'
  | 'expandable-detail-morph'
  | 'skeleton-to-content-transition'
  | 'spatial-notification-stack'
  | 'interactive-comparison-slider'
  | 'panel-resize-spring'
  | 'animated-number-interpolation'
  | 'success-checkmark-drawing'

export interface EffectMetadata {
  id: EffectId
  number: string
  name: string
  category: EffectCategory
  description: string
  component: string
  mountedRoutes: readonly string[]
  targetElement: string
  trigger: string
  lifecycle: string
  dependencies: readonly string[]
  performanceTier: PerformanceTier
  accessibility: string
  mobileFallback: string
  verifiedStatus: VerificationStatus
  browserTestRef: string
  recommendedSurfaces: readonly string[]
  defaultIntensity: number
  supportsTouch: boolean
  gpuAccelerated: boolean
}

export interface DeviceCapabilitySnapshot {
  prefersReducedMotion: boolean
  isTouchPrimary: boolean
  saveData: boolean
  hardwareConcurrency: number
  deviceMemoryGb: number | null
  viewportWidth: number
  devicePixelRatio: number
  webglSupported: boolean
  tier: DevicePerformanceTier
  recommendedQuality: MotionQuality
}

export interface FramePacingMetrics {
  currentFps: number
  avgFrameMs: number
  p95FrameMs: number
  droppedFrames: number
  sampleCount: number
}

export interface RouteMotionPolicy {
  routePrefix: string
  label: string
  allowedEffects: readonly EffectId[] | 'all'
  maxQuality: MotionQuality
}

export interface BaseEffectProps {
  enabled?: boolean
  intensity?: number
  qualityOverride?: MotionQuality
  className?: string
}
